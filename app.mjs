import {analyze, inspect, clock, parseTimes} from './engine.mjs';
import * as examples from './examples.mjs';

const $=id=>document.getElementById(id);
let zh=false, preset='ferry', config=examples.ferry, result=analyze(config), event;
const t=(en,cn)=>zh?cn:en;
const min=()=>t('min','分钟');
const round=n=>n.toFixed(2);
const interval=(a,b)=>clock(a)+'–'+clock(b);
const end=()=>config.until-config.width;
const ratio=([n,d])=>n/d;

function localize(){
  document.documentElement.lang=zh?'zh-Hans':'en';
  document.title=t('WaitCrest · Cancellation stress test','WaitCrest · 班次取消压力测试');
  document.querySelectorAll('[data-en]').forEach(el=>el.textContent=zh?el.dataset.zh:el.dataset.en);
  $('lang').textContent=t('简体中文','English');
  $('lang').lang=t('zh-Hans','en');
  if($('error').dataset.code) showError($('error').dataset.code);
}
function render(start=result.peak.start){
  const {from,until,k,width}=config;
  $('route').textContent=preset==='ferry'?t('Staten Island Ferry  /  Weekday AM','史泰登岛渡轮  /  工作日上午'):
    preset==='custom'?t('Custom timetable','自定义时刻表'):t('Synthetic timetable','模拟时刻表');
  $('title').textContent={
    ferry:t('St. George → Whitehall','圣乔治 → 白厅街'), uneven:t('Uneven intervals','不等间隔班次'),
    night:t('Overnight service','跨夜班次'), custom:t('Custom service','自定义班次')
  }[preset];
  $('description').textContent=t('Cancellation stress test · Simulated delays','班次取消压力测试 · 模拟延误');
  $('period').textContent=interval(from,until);
  $('window').textContent=width+' '+min();
  $('budget').textContent=t('Up to '+k,'最多 '+k+' 班');
  $('peakValue').innerHTML=round(result.peak.area/width)+' <span>'+min()+'</span>';
  $('peakNote').textContent=t('Peak average per rider · ','人均额外等待峰值 · ')+interval(result.peak.start,result.peak.start+width);
  $('start').min=from;
  $('start').max=end();
  protection();
  selectStart(start);
}

let scale;
function draw(){
  const w=$('plot').clientWidth;
  if(!w) return;
  const {from,width}=config;
  const peak=result.peak.area/width;
  const step=Math.max(1,Math.ceil(peak/4));
  const x=s=>36+(s-from)/(end()-from)*(w-61);
  const y=a=>168-144*a/(4*step*width);
  scale={x,y};
  let grid='', points='';
  for(let i=0;i<=4;i++){
    const h=168-i*36;
    grid+='<path d="M36 '+h+'H'+(w-25)+'" stroke="#d2e2e5" stroke-dasharray="4 3"/><text x="28" y="'+(h+4)+'" text-anchor="end">'+i*step+'</text>';
  }
  const span=end()-from;
  let n=Math.min(Math.floor((w-61)/62),span);
  n=Math.max(n,1);
  for(let count=n;count>=3;count--){
    if(span%(count*15)===0){n=count;break;}
  }
  for(let i=0;i<=n;i++){
    const v=from+Math.round((end()-from)*i/n);
    grid+='<text x="'+x(v)+'" y="190" text-anchor="middle">'+clock(v)+'</text>';
  }
  for(const {lo,hi,m,b} of result.segments){
    for(const v of [ratio(lo),ratio(hi)]) points+=x(v)+','+y(m*v+b)+' ';
  }
  $('curve').innerHTML='<defs><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#49bcb2" stop-opacity=".43"/><stop offset="1" stop-color="#49bcb2" stop-opacity=".06"/></linearGradient></defs><g transform="translate(0 26)">'+grid+
    '<polygon points="36,168 '+points+(w-25)+',168" fill="url(#sea)"/>'+
    '<polyline points="'+points+'" fill="none" stroke="#007573" stroke-width="3" stroke-linejoin="round"/>'+
    '<circle cx="'+x(result.peak.start)+'" cy="'+y(result.peak.area)+'" r="5" fill="#007573"/><g id="marker"></g></g>';
  marker();
}
function marker(){
  const x=scale.x(event.start), y=scale.y(event.extra*config.width);
  const w=$('plot').clientWidth;
  const labelX=Math.max(34,Math.min(w-148,x-68));
  const labelY=-25;
  $('marker').innerHTML='<path d="M'+x+' 2V168" stroke="#ad4816" stroke-dasharray="4 3"/>'+
    '<circle cx="'+x+'" cy="'+y+'" r="11" fill="#fb8a35" opacity=".3"/>'+
    '<circle cx="'+x+'" cy="'+y+'" r="6" stroke="white" stroke-width="2" fill="#de580d"/>'+
    '<g transform="translate('+labelX+' '+labelY+')"><rect width="136" height="27" rx="6" fill="#12364a"/>'+
    '<text x="68" y="18" text-anchor="middle" fill="white">'+clock(event.start)+'  ·  +'+round(event.extra)+' '+min()+'</text></g>';
}
function selectStart(start){
  const {loss}=start===result.peak.start?result.peak:result.segments.find(seg=>ratio(seg.hi)>=start);
  event={start,loss,...inspect(config,start,loss)};
  const {base,total,extra,parts}=event;
  $('start').value=start;
  $('start').setAttribute('aria-valuetext',clock(start));
  const boxes=[t('Scheduled','原平均等待'),t('With losses','取消后等待'),t('Extra wait','额外等待')].map((label,i)=>
    '<div>'+label+'<b>'+round([base,total,extra][i])+' '+min()+'</b></div>').join('');
  $('groups').innerHTML=parts.map(({lo,hi,time,next})=>
    '<tr>'+[interval(lo,hi),clock(time),clock(next),next-time,(100*(hi-lo)/config.width).toFixed(1)+'%']
      .map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('');
  const terms=parts.filter(a=>a.time!==a.next).map(a=>(a.hi-a.lo)+' × '+(a.next-a.time));
  $('formula').textContent='('+(terms.join(' + ')||'0')+') ÷ '+config.width+' ≈ '+round(extra)+' '+min();
  const chips=config.times.map(time=>{
    const cancelled=loss.includes(time), fixed=config.locked.includes(time)||time===config.times[0]||time===config.times.at(-1);
    const boarded=parts.some(p=>p.next===time);
    const status=cancelled?t('Cancelled','取消'):fixed?t('Protected','保障'):t('Running','运行');
    return '<span class="trip '+(cancelled?'out':boarded?'board':'')+'" title="'+status+'">'+(cancelled?'× ':'')+clock(time)+'</span>';
  }).join('');
  $('event').innerHTML='<h3>'+t('Arrival window','到达窗口')+' · '+interval(start,start+config.width)+'</h3><div class="stats">'+boxes+'</div>'+
    '<p class="key">'+t('× Cancelled','× 取消')+'<span>'+t('Boarded','实际搭乘')+'</span><em>'+t('Other departures','其他班次')+'</em></p><div class="trips">'+chips+'</div>';
  draw();
}
function protection(){
  const {peak,guards,pair}=result;
  $('pair').hidden=!pair;
  if(pair){
    const when=pair.times.map(clock).join(' + ');
    $('pair').innerHTML='<span>'+t('Protect both','保障两班')+' · '+when+'</span><small>'+
      t('Best pair · New peak','最优组合 · 新峰值')+' '+round(pair.area/config.width)+' '+min()+'</small>';
  }
  const ranked=[...guards].sort((a,b)=>a.area-b.area);
  $('locked').innerHTML=config.locked.length?t('Protected','已保障')+config.locked.map(time=>
    '<button data-time="'+time+'" aria-label="'+t('Unprotect ','解除保障 ')+clock(time)+'">'+clock(time)+' ×</button>').join(''):'';
  $('guards').innerHTML=ranked.length?'<div class="line sub"><span>'+t('Departure','班次')+'</span><span>'+t('Peak','峰值')+'</span><span>'+t('Saved','降幅')+'</span></div><div class="scroll">'+ranked.map(({time,area})=>{
    const delta=peak.area-area;
    return '<div class="line '+(delta?'better':'')+'"><b>'+clock(time)+'</b><span>'+round(area/config.width)+'</span><strong>'+round(delta/config.width)+'</strong><button data-time="'+time+'" aria-label="'+t('Protect ','保障 ')+clock(time)+'">'+t('Protect','保障')+'</button></div>';
  }).join('')+'</div><small>'+t('All values in minutes · Ties sorted by departure','单位为分钟 · 并列时按班次时间排列')+'</small>':t('All departures protected','所有班次均已保障');
}
function showError(code){
  $('error').dataset.code=code;
  $('error').textContent=({
    times:t('Enter 3–180 increasing times in HH:MM format.','请输入 3–180 个递增的 HH:MM 时刻。'),
    range:t('Set an increasing arrival period within the timetable.','到达时段须在时刻表内，且开始早于结束。'),
    width:t('Use whole minutes from 1 to one less than the arrival period.','窗口长度须为正整数并小于到达时段。'),
    k:t('Use a whole number from 0 to 6.','取消上限须为 0 至 6 的整数。')
  })[code]||t('Could not analyze this scenario. Try fewer departures.','无法计算该情景，请减少班次。');
}
function resetEditor(){
  for(const key of ['from','until','k','width']) $(key).value=['from','until'].includes(key)?clock(config[key]):config[key];
  $('times').value=config.times.map(clock).join(' ');
  $('error').textContent=$('error').dataset.code='';
  $('editor').open=false;
  $('preset').value=preset;
}
function update(c,name){
  let next;
  try { next=analyze(c); }
  catch(e){showError(e.code||'work'); $('editor').open=true; return;}
  result=next; config=c; preset=name;
  resetEditor();
  render();
}
$('preset').onchange=()=>{
  const name=$('preset').value;
  if(name==='custom'){
    $('editor').open=true;
    $('times').focus();
  } else update(examples[name],name);
};
$('editor').ontoggle=()=>{if(!$('editor').open) $('preset').value=preset;};
$('cancel').onclick=resetEditor;
$('form').onsubmit=e=>{
  e.preventDefault();
  let times;
  try{times=parseTimes($('times').value);}
  catch{return showError('times');}
  const parse=id=>{
    try {const a=parseTimes($(id).value); if(a.length===1) return a[0];} catch{}
  };
  update({times,from:parse('from'),until:parse('until'),width:$('width').valueAsNumber,k:$('k').valueAsNumber,
    locked:config.locked.filter(v=>times.slice(1,-1).includes(v))},'custom');
};
for(const id of ['guards','locked']) $(id).onclick=e=>{
  const value=e.target.dataset.time;
  if(!value) return;
  const time=Number(value);
  const locked=id==='guards'?[...config.locked,time]:config.locked.filter(v=>v!==time);
  update({...config,locked},preset);
  document.querySelector('#'+(id==='guards'?'locked':'guards')+' button[data-time="'+time+'"]')?.focus({preventScroll:true});
};
$('pair').onclick=()=>{
  const {times}=result.pair;
  update({...config,locked:[...config.locked,...times]},preset);
  document.querySelector('#locked button[data-time="'+times[0]+'"]')?.focus({preventScroll:true});
};
$('lang').onclick=()=>{zh=!zh; localize(); render(event.start);};
$('peak').onclick=()=>selectStart(result.peak.start);
$('start').oninput=()=>selectStart(Number($('start').value));
$('curve').onclick=e=>{
  const px=e.clientX-$('curve').getBoundingClientRect().left;
  const p=Math.max(0,Math.min(1,(px-36)/($('plot').clientWidth-61)));
  selectStart(config.from+Math.round(p*(end()-config.from)));
};
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({config,result,event},null,2)],{type:'application/json'}));
  a.download='waitcrest.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
};
localize();
resetEditor();
render();
new ResizeObserver(draw).observe($('plot'));
