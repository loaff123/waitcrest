import assert from 'node:assert/strict';
import {cpus} from 'node:os';
import {analyze} from '../engine.mjs';
import {ferry,uneven,night} from '../examples.mjs';

// Uniform test harness. Every method gets every possible peak event.
// Exhaustive search and greedy both use a direct reverse boarding scan.
function baseline(c,greedy) {
  const {times:t,width:w,k}=c;
  const eligible=t.slice(1,-1).filter(x=>!c.locked.includes(x));
  const end=c.until-w;
  const starts=[...new Set([c.from,end,...t,...t.map(v=>v-w)])]
    .filter(x=>x>=c.from&&x<=end).sort((a,b)=>a-b);
  const lost=new Set();
  let best={area:0,start:c.from,loss:[]};
  function score(s) {
    let next=t.at(-1),sum=0;
    for(let i=t.length-1;i>0;i--) {
      if(!lost.has(t[i])) next=t[i];
      sum+=Math.max(0,Math.min(t[i],s+w)-Math.max(t[i-1],s))*(next-t[i]);
    }
    if(sum>best.area) best={area:sum,start:s,loss:[...lost]};
    return sum;
  }
  function all(i) {
    if(lost.size===k||i===eligible.length) {
      for(const s of starts) score(s);
      return;
    }
    all(i+1);
    lost.add(eligible[i]);
    all(i+1);
    lost.delete(eligible[i]);
  }
  if(!greedy) all(0);
  else for(const s of starts) {
    lost.clear();
    while(lost.size<Math.min(k,eligible.length)) {
      let winner,top=-1;
      for(const time of eligible) if(!lost.has(time)) {
        lost.add(time);
        const value=score(s);
        if(value>top) {winner=time;top=value;}
        lost.delete(time);
      }
      lost.add(winner);
    }
  }
  return best;
}

let seed=43801;
const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)%n;
function make(n,k) {
  const times=[0];
  while(times.length<n) times.push(times.at(-1)+1+rand(n===180?14:25));
  const until=times.at(-1)-2;
  return {times,k,from:1,until,width:Math.min(60,Math.floor(until/2)),locked:[]};
}
const cases=[ferry,uneven,night,...Array.from({length:60},(_,i)=>make(12,1+i%4))];
function run(c) {
  const {peak:exact,pair,guards}=analyze(c), brute=baseline(c,false), greedy=baseline(c,true);
  assert.equal(exact.area,brute.area);
  assert.ok(greedy.area<=exact.area);
  const single=gs=>[...gs].sort((a,b)=>a.area-b.area)[0];
  const first=single(guards).time;
  const second=single(analyze({...c,locked:[...c.locked,first]}).guards);
  const sequential={times:[first,second.time],area:second.area};
  assert.ok(pair.area<=sequential.area);
  return {config:c,exact,greedy,pair,sequential};
}
const rows=cases.map(run);
const missed=rows.filter(r=>r.exact.area>r.greedy.area);
const missedPair=rows.filter(r=>r.pair.area<r.sequential.area);
assert.ok(missed.length&&missedPair.length);
function time(fn) {
  const start=performance.now();
  fn();
  return +(performance.now()-start).toFixed(4);
}
const median=x=>[...x].sort((a,b)=>a-b)[Math.floor(x.length/2)];
const methods={full:c=>analyze(c),enumerate:c=>baseline(c,false),greedy:c=>baseline(c,true)};
const ms={full:[],enumerate:[],greedy:[]};
for(let j=0;j<7;j++) {
  const order=Object.keys(methods);
  if(j%2) order.reverse();
  for(const key of order) ms[key].push(time(()=>cases.forEach(methods[key])));
}
const stress=make(180,6);
const {peak,segments,guards}=analyze(stress);
const trials=Array.from({length:9},()=>time(()=>analyze(stress)));
assert.equal(guards.length,178);
assert.ok(median(trials)<3000);
const rss=process.resourceUsage().maxRSS;
if(process.platform==='linux') assert.ok(rss<512*1024);
console.log(JSON.stringify({node:process.version,os:process.platform,cpu:cpus()[0].model,seed:43801,
  schedules:rows.length,greedyMisses:missed.length,ms,medianMs:Object.fromEntries(Object.entries(ms).map(([k,v])=>[k,median(v)])),
  stress:{config:stress,segments:segments.length,guards:guards.length,peak,trials,medianMs:median(trials)},peakRssKiB:rss,
  sequentialMisses:missedPair.length,rows},null,2));
