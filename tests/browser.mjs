import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {verify} from '../cli.mjs'
import {ferry,uneven,night} from '../examples.mjs'

const root=resolve(process.env.STATIC_ROOT||'.')
const files={'index.html':'text/html','style.css':'text/css','app.mjs':'text/javascript',
  'examples.mjs':'text/javascript','engine.mjs':'text/javascript','LICENSE':'text/plain'}
const dir=resolve(process.env.CAPTURE||'dist/shots')
mkdirSync(dir,{recursive:true})
const disk=f=>readFileSync(resolve(root,f))
let server,url=process.argv[2]
if(!url) {
  server=createServer((req,res)=>{
    const file=req.url.slice('/waitcrest/'.length)||'index.html'
    if(!req.url.startsWith('/waitcrest/') || !Object.hasOwn(files,file))
      return res.writeHead(404).end()
    res.writeHead(200,{'content-type':files[file]+';charset=utf-8'})
    res.end(disk(file))
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  url='http://127.0.0.1:'+server.address().port+'/waitcrest/'
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
console.log('Chromium',browser.version(),process.argv[2]||'local /waitcrest/')
try {
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:width===1280?960:850},
    isMobile:width<500,hasTouch:width<500,acceptDownloads:true})
  page.setDefaultTimeout(8000)
  const errors=[],seen=new Set(),checks=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())) errors.push(m.text())})
  page.on('requestfailed',r=>{if(!r.url().endsWith('/LICENSE')) errors.push(r.url())})
  page.on('response',r=>{
    if(!r.url().startsWith(url)||!r.ok()) errors.push([r.url(),r.status()])
    const f=r.url().slice(url.length)||'index.html'
    seen.add(f)
    if(f!=='LICENSE') checks.push(r.body().then(b=>b.equals(disk(f))).catch(()=>false))
  })
  const el=s=>page.locator('#'+s)
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width))
  async function download(button){
    const next=page.waitForEvent('download')
    await button.click()
    return await next
  }
  async function scan(){
    const v=await page.evaluate(async()=>(await window.axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,4)]))
    assert.deepEqual(v,[])
    await fit()
  }
  await page.goto(url)
  assert.match(await el('peakValue').textContent(),/26\.67/)
  assert.ok((await Promise.all(checks)).every(Boolean))
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core')})
  async function save(label,config){
    const path=dir+'/'+width+'-'+label+'.json'
    await (await download(el('export'))).saveAs(path)
    const data=JSON.parse(readFileSync(path))
    assert.deepEqual(data.config,config)
    assert.ok(verify(data))
    return data
  }
  await scan()
  await page.screenshot({path:dir+'/'+width+'-demo.png',fullPage:true})
  await page.locator('#breakdown summary').press('Enter')
  assert.equal(await page.locator('#groups tr').count(),3)
  assert.match(await el('formula').textContent(),/20 × 40 . 20 × 20/)
  const slider=el('start')
  await slider.press('ArrowRight')
  assert.equal(await slider.inputValue(),'361')
  await el('curve').click()
  assert.ok(+await slider.inputValue()>361)
  const demo=await save('demo',ferry)
  assert.ok(demo.event.start>361)
  await el('peak').click()
  assert.equal(await slider.inputValue(),'360')
  const toggle=(id,time)=>page.locator('#'+id+' button[data-time="'+time+'"]')
  await toggle('guards',380).press('Enter')
  assert.match(await el('peakValue').textContent(),/25\.00/)
  await toggle('locked',380).click()
  await el('pair').click()
  assert.match(await el('peakValue').textContent(),/18\.33/)
  await save('pair',{...ferry,locked:[400,540]})
  await el('lang').click()
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-Hans')
  await scan()
  await page.screenshot({path:dir+'/'+width+'-zh.png',fullPage:true})
  await el('preset').selectOption('uneven')
  assert.match(await el('peakValue').textContent(),/20\.74/)
  await el('preset').selectOption('night')
  await save('night',night)
  await el('lang').click()
  await el('edit').click()
  await el('times').fill('00:00 00:30 00:20')
  await el('apply').click()
  assert.match(await el('error').textContent(),/increasing/)
  await el('times').fill('00:00 00:02 00:05 00:09')
  await el('from').fill('00:00')
  await el('until').fill('00:09')
  await el('width').fill('2')
  await el('k').fill('1')
  await scan()
  await el('apply').click()
  const small=await save('small',{times:[0,2,5,9],from:0,until:9,width:2,k:1,locked:[]})
  assert.deepEqual(small.result.segments[0].hi,[6,7])
  const license=page.locator('footer a')
  assert.equal(await license.getAttribute('href'),'./LICENSE')
  const bytes=await license.evaluate(async link=>{
    const response=await fetch(link.href)
    if(!response.ok) throw Error('License HTTP '+response.status)
    return Array.from(new Uint8Array(await response.arrayBuffer()))
  })
  assert.deepEqual(Buffer.from(bytes),disk('LICENSE'))
  assert.deepEqual(errors,[])
  assert.ok((await Promise.all(checks)).every(Boolean))
  for(const f of Object.keys(files)) if(f!=='LICENSE') assert.ok(seen.has(f))
  console.log(width,'reload, EN/ZH, three axe scans, keyboard, curve, single and paired protection, custom input, error recovery, 4 downloads, assets, clean console')
  await page.close()
 }
} finally {
 await browser.close()
 server?.close()
}
