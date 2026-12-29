// Service times and window sizes in minutes. Areas are minute².
// Keep switch times as reduced fractions until the display layer.
function check(ok,code) {
  if(!ok) throw Object.assign(new RangeError('Invalid or unsupported '+code),{code});
}
const integer=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
export function clock(t) {
  check(Number.isFinite(t)&&t>=0&&t<2880,'range');
  const s=Math.round(t*60);
  const pad=x=>String(x).padStart(2,'0');
  return pad(Math.floor(s/3600))+':'+pad(Math.floor(s/60)%60)+(s%60 ? ':'+pad(s%60):'');
}
export function parseTimes(text) {
  check(typeof text==='string'&&text.length<=4096,'times');
  const times=text.trim().split(/\s*,\s*|\s+/).map(x=>{
    check(/^(?:[0-3]?\d|4[0-7]):[0-5]\d$/.test(x),'times');
    return Number(x.split(':')[0])*60+Number(x.slice(-2));
  });
  check(times.length<=180,'times');
  return times;
}
function validate(c) {
  const t=c?.times;
  check(Array.isArray(t)&&integer(t.length,3,180),'times');
  for(let i=0;i<t.length;i++) check(integer(t[i],0,2879)&&(!i||t[i]>t[i-1]),'times');
  check(integer(c.from,t[0],t.at(-1))&&integer(c.until,c.from+1,t.at(-1)),'range');
  check(integer(c.width,1,c.until-c.from-1),'width');
  check(integer(c.k,0,6),'k');
  check(Array.isArray(c.locked)&&c.locked.length<=t.length&&new Set(c.locked).size===c.locked.length,'locked');
  for(const x of c.locked) check(t.includes(x),'locked');
  return new Set([t[0],...c.locked,t.at(-1)]);
}

export function inspect(c,start,loss) {
  const safe=validate(c), t=c.times;
  check(Number.isFinite(start)&&start>=c.from&&start<=c.until-c.width,'range');
  check(Array.isArray(loss)&&loss.length<=c.k&&new Set(loss).size===loss.length,'loss');
  for(const x of loss) check(t.includes(x)&&!safe.has(x),'loss');
  let a=0,b=0;
  const parts=[];
  for(let i=1;i<t.length;i++) {
    const lo=Math.max(t[i-1],start), hi=Math.min(t[i],start+c.width);
    if(hi<=lo) continue;
    let j=i;
    while(loss.includes(t[j])) j++;
    a+=(hi-lo)*(t[i]-(lo+hi)/2);
    b+=(hi-lo)*(t[j]-t[i]);
    parts.push({lo,hi,time:t[i],next:t[j]});
  }
  return {base:a/c.width,extra:b/c.width,total:(a+b)/c.width,parts};
}

function fraction(n,d) {
  if(d<0) { n=-n; d=-d; }
  let a=Math.abs(n),b=d;
  while(b) [a,b]=[b,a%b];
  return [n===0?0:n/a,d/a];
}
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);

// For each original boarding bin i, its whole overlap w[i] is delayed
// to the first retained departure j. DP[i,r] chooses j with j-i <= r.
// State j+1 then sees the remaining budget. All sums are scaled by den.
function optimizer(c,safe) {
  const {times:t,width,k}=c,n=t.length,stride=k+1;
  const dp=new Float64Array((n+1)*stride), choice=new Uint8Array(n*stride);
  const w=new Float64Array(n),fixed=t.map(x=>safe.has(x));
  let calls=0;
  return (num,den=1,protect=-1)=>{
    check(++calls<=20000,'work');
    for(let i=n-1;i>=1;i--) {
      w[i]=Math.max(0,Math.min(t[i]*den,num+width*den)-Math.max(t[i-1]*den,num));
      const offset=i*stride;
      for(let r=1;r<=k;r++) {
        let value=dp[offset+stride+r],take=0;
        let volume=0,delay=0;
        for(let j=i;j<i+r&&!fixed[j]&&t[j]!==protect;j++) {
          volume+=w[j];
          delay+=volume*(t[j+1]-t[j]);
          const cost=delay+dp[(j+2)*stride+r-(j+1-i)];
          if(cost>value) {value=cost;take=j+1-i;}
        }
        dp[offset+r]=value;
        choice[offset+r]=take;
      }
    }
    const loss=[];
    for(let i=1,r=k;i<n&&r>0;) {
      const take=choice[i*stride+r];
      for(let j=0;j<take;j++) loss.push(t[i+j]);
      i+=take+1;
      r-=take;
    }
    return {area:dp[stride+k],loss};
  };
}

// Branch only on cancellations in a surviving worst case. Protecting
// anything else leaves that particular witness intact. A second worst
// case after the first protection gives at most k candidates for its mate.
function bestPair(c,safe,events,peak,guards) {
  if(guards.length<2) return null;
  let best=null;
  const first=peak.loss.length?peak.loss:[guards[0].time];
  for(const x of first) {
    const solve=optimizer(c,new Set([...safe,x]));
    const reduced=events.map(e=>e.loss.includes(x)?{start:e.start,...solve(e.start)}:e);
    const high=reduced.reduce((a,b)=>a.area>=b.area?a:b);
    const second=high.loss.length?high.loss:[guards.find(g=>g.time!==x).time];
    for(const y of second) {
      const area=protectedPeak(reduced,high,y,solve);
      if(!best||area<best.area) best={times:[x,y].sort((a,b)=>a-b),area};
    }
  }
  return best;
}

function protectedPeak(events,peak,time,solve) {
  if(!peak.loss.includes(time)) return peak.area;
  let area=0;
  for(const e of events) {
    if(e.area<=area) continue;
    area=Math.max(area,e.loss.includes(time)?solve(e.start,1,time).area:e.area);
    if(area===peak.area) break;
  }
  return area;
}

export function analyze(c) {
  const safe=validate(c),solve=optimizer(c,safe);
  const end=c.until-c.width;
  const cuts=[...new Set([c.from,end,...c.times,...c.times.map(t=>t-c.width)])]
    .filter(t=>t>=c.from&&t<=end).sort((x,y)=>x-y);
  const events=cuts.map(start=>({start,...solve(start)}));
  const peak=events.reduce((a,b)=>a.area>=b.area?a:b);
  const segments=[];
  function append(lo,hi,line) {
    if(equal(lo,hi)) return;
    const last=segments.at(-1);
    if(last&&last.m===line.m&&last.b===line.b&&equal(last.loss,line.loss)) last.hi=hi;
    else segments.push({lo,hi,...line});
  }
  for(let i=1;i<cuts.length;i++) {
    const a=cuts[i-1], b=cuts[i];
    // Every fixed cancellation pattern is affine on [a,b]. Endpoint
    // winners bound the convex envelope. Query their exact intersection
    // to discover a hidden winner, or certify that both pieces suffice.
    function line(loss) {
      let y=0,z=0;
      for(const x of loss) {
        const p=c.times.indexOf(x);
        let q=p+1;
        while(loss.includes(c.times[q])) q++;
        const delay=c.times[q]-x;
        const overlap=s=>Math.max(0,Math.min(x,s+c.width)-Math.max(s,c.times[p-1]));
        y+=delay*overlap(a);
        z+=delay*overlap(b);
      }
      const m=(z-y)/(b-a);
      return {m,b:y-m*a,loss};
    }
    const stack=[[[a,1],[b,1],line(events[i-1].loss),line(events[i].loss)]];
    while(stack.length) {
      const [lo,hi,left,right]=stack.pop();
      if(left.m===right.m) {append(lo,hi,left);continue;}
      const mid=fraction(left.b-right.b,right.m-left.m);
      const [u,v]=mid;
      const win=solve(u,v);
      if(win.area===left.m*u+left.b*v) {
        append(lo,mid,left);
        append(mid,hi,right);
      } else {
        const hidden=line(win.loss);
        stack.push([mid,hi,hidden,right],[lo,mid,left,hidden]);
      }
    }
  }
  // A protection outside one worst-case witness cannot improve the peak.
  const guards=c.times.filter(time=>!safe.has(time)).map(time=>({
    time,area:protectedPeak(events,peak,time,solve)
  }));
  const pair=bestPair(c,safe,events,peak,guards);
  return {peak,segments,guards,pair};
}
