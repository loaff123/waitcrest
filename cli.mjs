import {openSync,closeSync,readSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {analyze,inspect} from './engine.mjs';
import {ferry,uneven,night} from './examples.mjs';

const presets=new Map(Object.entries({ferry,uneven,night}));
function read(name) {
  const fd=name==='-'?0:openSync(name,'r');
  try {
    const buf=Buffer.alloc(8_000_001);
    let used=0;
    while(used<buf.length) {
      const n=readSync(fd,buf,used,buf.length-used,null);
      if(!n) return JSON.parse(buf.toString('utf8',0,used));
      used+=n;
    }
    throw Error('Report too large');
  } finally {
    if(name!=='-') closeSync(fd);
  }
}
export function report(config,start) {
  const result=analyze(config);
  start??=result.peak.start;
  const piece=result.segments.find(s=>s.lo[0]/s.lo[1]<=start&&start<=s.hi[0]/s.hi[1]);
  if(!piece) throw Error('Outside the start range');
  const loss=start===result.peak.start?result.peak.loss:piece.loss;
  return {config,result,event:{start,loss,...inspect(config,start,loss)}};
}
export function verify(obj) {
  const {config,result,event}=obj;
  const replay=report(config,event.start);
  if(!isDeepStrictEqual(result,replay.result)) throw Error('Analysis mismatch');
  if(!isDeepStrictEqual(event,replay.event)) throw Error('Event mismatch');
  return true;
}
if(import.meta.main) {
  try {
    const [arg='ferry',second,...rest]=process.argv.slice(2);
    if(rest.length||second==='') throw Error('See --help');
    if(arg==='--help') console.log('node cli.mjs [ferry|uneven|night|input.json|-] [start_minutes]\nnode cli.mjs --verify report.json');
    else if(arg==='--verify') {
      if(!second) throw Error('Missing report');
      verify(read(second));
      console.log('Verified analysis and inspected event.');
    } else {
      const data=presets.get(arg)??read(arg);
      const c=data.config??data;
      console.log(JSON.stringify(report(c,second===undefined?data.event?.start:Number(second)),null,2));
    }
  } catch(e) {
    console.error(e.message);
    process.exitCode=2;
  }
}
