import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {analyze,inspect,clock,parseTimes} from '../engine.mjs';
import {report,verify} from '../cli.mjs';
import {ferry,night,uneven} from '../examples.mjs';

const r=report(ferry);
assert.deepEqual(r.result.peak,{area:1200,loss:[380,400],start:360});
assert.equal(r.event.total,37.5);
assert.equal(r.event.base,10+5/6);
assert.deepEqual(r.result.guards.filter(g=>g.area<1200),[{time:380,area:1125},{time:400,area:1125}]);
assert.deepEqual(r.result.pair,{times:[400,540],area:825});
assert.equal(analyze({...ferry,locked:[380,525]}).peak.area,1000);
assert.equal(analyze({...ferry,locked:[400,540]}).peak.area,825);
assert.deepEqual(r.result.segments[0].hi,[4045,11]);
for(const c of [night,ferry,uneven]) {
  assert.deepEqual(parseTimes(c.times.map(clock).join(', ')),c.times);
  const a=analyze(c);
  for(const piece of a.segments) {
    for(const x of [piece.lo[0]/piece.lo[1],piece.hi[0]/piece.hi[1]]) {
      const t=inspect(c,x,piece.loss);
      assert.ok(Math.abs(t.extra*c.width-(piece.m*x+piece.b))<1e-7);
      assert.ok(Math.abs(t.extra+t.base-t.total)<1e-9);
      assert.ok(verify(JSON.parse(JSON.stringify(report(c,x)))));
    }
  }
}
assert.equal(clock(1439.999),'24:00');
assert.equal(clock(4045/11),'06:07:44');
assert.deepEqual(parseTimes(' 0:05, 00:12\n24:30 '),[5,12,1470]);
for(const t of ['','6:6','48:00','24:60','06:00,','06:00,,06:11','10:00 PM','-1:00']) {
  assert.throws(()=>parseTimes(t),{code:'times'});
}
for(const [key,value,code=key] of [['times',[1,2]],['times',[1,1,3]],['times',[0,2,1]],['times',Array(4)],
 ['times',Array.from({length:181},(_,i)=>i)],['times',[0,1,2880]],['from',-1,'range'],['until',631,'range'],
 ['width',180],['width',0],['width',1.5],['k',7],['k',-1],['k',NaN],['locked',[2]],['locked',[400,400]]]) {
  assert.throws(()=>analyze({...ferry,[key]:value}),{code});
}
for(const loss of [[630],[360],[365],[400,400],[380,400,420]]) {
  assert.throws(()=>inspect(ferry,360,loss),{code:'loss'});
}
assert.throws(()=>inspect(ferry,496,[]),{code:'range'});
const tail={times:[0,4,10,22,29],width:3,k:2,from:5,until:9,locked:[]};
assert.equal(report(tail).event.extra,19);
assert.deepEqual(report(tail).event.loss,[10,22]);
assert.equal(analyze({...ferry,k:0}).peak.area,0);
assert.equal(analyze({...ferry,locked:ferry.times}).pair,null);

const damage=[
  a=>a.result.peak.area++,a=>a.result.segments[0].hi[0]++,
  a=>a.result.guards[0].area=0,a=>a.result.pair.times.reverse(),
  a=>a.event.loss=[400],a=>a.event.total++,a=>a.event.parts[0].time++,
  a=>a.event={start:360,loss:[],...inspect(ferry,360,[])}
];
for(const breakIt of damage) {
  const copy=structuredClone(r);
  breakIt(copy);
  assert.throws(()=>verify(copy));
}
const cli=input=>spawnSync(process.execPath,['cli.mjs','--verify','-'],{input,encoding:'utf8'});
assert.equal(cli(JSON.stringify(r)).status,0);
assert.equal(cli('{"bad":').status,2);
const trap={times:[0,1,3,4,6],from:0,until:6,width:1,k:2,locked:[]};
assert.deepEqual(analyze(trap).pair,{times:[1,4],area:1});
assert.equal(analyze({...trap,locked:[3]}).pair.area,0);
assert.deepEqual(analyze({...trap,locked:[3]}).guards.map(g=>g.area),[2,2]);
const boundary={times:[0,2,5,9],from:0,until:9,width:2,k:1,locked:[]};
const x=6/7+1e-8;
const suboptimal=report(boundary,x);
suboptimal.event={start:x,loss:[2],...inspect(boundary,x,[2])};
assert.throws(()=>verify(suboptimal),/Event mismatch/);
const saved=report(ferry,381);
assert.deepEqual(JSON.parse(spawnSync(process.execPath,['cli.mjs','-'],
  {input:JSON.stringify(saved),encoding:'utf8'}).stdout),saved);
assert.match(cli(' '.repeat(8000001)).stderr,/too large/);
console.log('Passed time format, guards, switch, tail, overnight, limits and CLI. Rejected',damage.length,'tampered reports.');
