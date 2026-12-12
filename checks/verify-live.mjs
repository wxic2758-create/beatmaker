import { chromium, webkit } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const baseURL=process.env.SHIPSITE_URL, origin=new URL(baseURL).origin
const browser=await (process.env.SHIPSITE_BROWSER==='webkit'?webkit:chromium).launch()
const controls=[],downloads=[],overflow=[],consoleErrors=[],failedRequests=[]
const result={controls,downloads,overflow,consoleErrors,failedRequests}
const pass=(name,detail)=>controls.push({name,ok:true,detail})
async function run(phone){
  const width=phone?390:1440
  const page=await browser.newPage({baseURL,viewport:{width,height:phone?844:900},isMobile:phone,hasTouch:phone,acceptDownloads:true})
  page.setDefaultTimeout(12000)
  page.on('console',msg=>{if(msg.type()==='error'&&!/\[Report Only\]|delivered in report-only mode/i.test(msg.text())) consoleErrors.push(msg.text())})
  page.on('pageerror',err=>consoleErrors.push(err.message))
  page.on('requestfailed',req=>{if(new URL(req.url()).origin===origin)failedRequests.push(req.url()+' '+req.failure()?.errorText)})
  page.on('response',res=>{if(new URL(res.url()).origin===origin&&res.status()>=400) failedRequests.push(res.status()+' '+res.url())})
  await page.addInitScript(mobile=>{
    if(mobile)delete Navigator.prototype.gpu
    const create=AudioContext.prototype.createBufferSource
    AudioContext.prototype.createBufferSource=function(){
      const source=create.call(this)
      source.addEventListener('ended',()=>{source.finished=true})
      window.lastSource=source
      return source
    }
  },phone)
  const checkWidth=async()=>{
    const w=await page.evaluate(()=>document.documentElement.scrollWidth)
    if(w>width)overflow.push(`${page.url()}: ${w} > ${width}`)
  }
  // Let the event kit's deferred reports finish before tearing down the page.
  const settle=async()=>{
    await page.waitForTimeout(1500)
    await page.waitForLoadState('networkidle')
  }
  const go=async route=>{
    if(page.url()!=='about:blank')await settle()
    await page.goto(route,{waitUntil:'load'})
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(300)
    await checkWidth()
  }
  await go('/')
  const primary=page.locator('[data-tool-primary]'), bpm=page.locator('[data-tool-input=bpm]'), dl=page.locator('[data-tool-download=wav]')
  const button=name=>page.getByRole('button',{name,exact:true})
  const pad=(row,step)=>page.locator(`[data-row=${row}] [data-step="${step}"]`)
  const hitCount=()=>page.locator('.pad[aria-pressed=true]').count()
  const press=async locator=>phone?locator.tap():locator.click()
  const choose=async b=>{
    if(!phone)return
    const tab=button('Beat '+b)
    await press(tab)
    assert.equal(await tab.getAttribute('aria-pressed'),'true')
    assert(await pad('kick',b*4).isVisible())
    pass('Beat '+b,`editing steps ${b*4-3}–${b*4}`)
  }
  assert.equal(await primary.getAttribute('aria-disabled'),'true')
  // A not-ready press is actionable: use real coordinates since Playwright's
  // locator.click waits for aria-disabled to clear before delivering input.
  const box=await primary.boundingBox()
  assert(box)
  const pointer=phone?page.touchscreen.tap.bind(page.touchscreen):page.mouse.click.bind(page.mouse)
  await pointer(box.x+box.width/2,box.y+box.height/2)
  assert(await pad('kick',1).evaluate(el=>document.activeElement===el))
  assert.equal(await dl.count(),0)
  await choose(1)
  await press(pad('kick',1))
  assert.equal(await hitCount(),1)
  await bpm.fill('241')
  assert.equal(await bpm.getAttribute('aria-invalid'),'true')
  assert.equal(await primary.getAttribute('aria-disabled'),'true')
  await bpm.fill('97.5')
  assert.equal(await primary.getAttribute('aria-disabled'),'false')
  pass('Tempo and empty pattern','Requires a hit and 40–240 BPM, accepts 97.5')
  await press(button('Clear pattern'))
  assert.equal(await hitCount(),0)
  await press(button('Undo'))
  assert.equal(await hitCount(),1)
  await press(button('Clear pattern'))
  await press(button('Load example'))
  assert.equal(await hitCount(),12)
  pass('Clear, Undo and Load example','Restored the kick and loaded twelve hits')
  for(const [row,steps] of Object.entries({kick:[1,9],snare:[5,13],hat:[1,3,5,7,9,11,13,15]})){
    for(let i=1;i<=16;i++)assert.equal(await pad(row,i).getAttribute('aria-pressed'),String(steps.includes(i)))
  }
  if(!phone){
    await pad('kick',1).focus()
    for(const key of ['ArrowDown','ArrowRight','End','Space','Home','ArrowLeft','ArrowUp'])await page.keyboard.press(key)
    assert.equal(await pad('snare',16).getAttribute('aria-pressed'),'true')
    assert(await pad('kick',1).evaluate(el=>document.activeElement===el))
    pass('Keyboard grid','Moved in both axes and added a snare on 16')
  }
  for(const b of [2,3,4,1]){
    await choose(b)
    const p=pad('hat',4*b)
    await press(p)
    assert.equal(await p.getAttribute('aria-pressed'),'true')
  }
  const play=async()=>{
    const y=await page.evaluate(()=>scrollY)
    assert.equal(y,0,'Starting loop requires scrolling')
    assert.equal((await primary.innerText()).trim(),'Play beat')
    await press(primary)
    await button('Pause').waitFor()
    await dl.waitFor()
    await page.waitForFunction(()=>window.lastSource?.context.state==='running'&&window.lastSource.loop&&!window.lastSource.finished)
    const t=await page.evaluate(()=>window.lastSource.context.currentTime)
    await page.waitForTimeout(300)
    assert(await page.evaluate(t=>window.lastSource.context.currentTime>t&&document.querySelectorAll('.pad[data-live=true]').length===3,t))
    pass('Play '+width,'Looping AudioBufferSource with moving clock and live column')
  }
  const pause=async()=>{
    await press(primary)
    await button('Play beat').waitFor()
    await page.waitForFunction(()=>window.lastSource.finished)
    pass('Pause '+width,'Source ended; Play beat available')
  }
  await play()
  const first=await dl.getAttribute('href')
  await press(pad('kick',4))
  assert.notEqual(await dl.getAttribute('href'),first)
  assert(await button('Pause').isVisible())
  await bpm.fill('113.5')
  assert(await button('Pause').isVisible())
  pass('Live edits','WAV updated without stopping the loop')
  await checkWidth()
  for(const el of [bpm,pad('kick',1),pad('hat',4),primary,dl]){
    assert(await el.evaluate(node=>{const r=node.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.width>0&&r.height>0}),await el.evaluate(n=>n.outerHTML))
  }
  await pause()
  const [download]=await Promise.all([page.waitForEvent('download'),press(dl)])
  const file=await readFile(await download.path())
  assert.equal(file.toString('ascii',0,4),'RIFF')
  assert.equal(file.toString('ascii',8,12),'WAVE')
  assert.equal(file.readUInt32LE(4),file.length-8)
  const rate=file.readUInt32LE(24),frames=(file.length-44)/file.readUInt16LE(32)
  assert.equal(frames,Math.round(rate*240/113.5))
  for(let step=0;step<16;step++){
    const start=44+2*Math.round(step*frames/16)
    assert(file.subarray(start,start+Math.floor(rate*.1)).some(v=>v>0))
  }
  downloads.push({name:`WAV ${width}`,ok:true,type:'RIFF/WAVE',bytes:file.length})
  await play();await pause()
  await go('/')
  assert.equal(await bpm.inputValue(),'113.5')
  assert.equal(await hitCount(),phone?17:18)
  assert.equal(await dl.count(),0)
  pass('Draft '+width,'Restored pattern and BPM without starting playback')
  await press(button('Clear pattern'))
  for(const route of ['/pricing/','/about/','/terms/','/privacy/','/contact/'])await go(route)
  if(!phone){
    const form=page.locator('[data-shipsite-contact]')
    await form.locator('[name=email]').fill('test@example.com')
    await form.locator('[name=message]').fill('Automated prelaunch check: testing the drum machine support form, no reply needed.')
    await form.locator('button').click()
    await form.getByText('Message received.',{exact:true}).waitFor()
    assert.equal(await form.locator('[name=message]').inputValue(),'')
    pass('Contact','Message accepted and form reset')
  }
  await settle()
  await page.close()
}
try{
  await run(false)
  await run(true)
}catch(err){
  console.error(err)
  controls.push({name:'Visitor flow',ok:false,detail:String(err).slice(0,190)})
}finally{
  await browser.close()
  console.log('VERIFY_LIVE '+JSON.stringify(result))
  if(controls.some(c=>!c.ok)||overflow.length||consoleErrors.length||failedRequests.length)process.exitCode=1
}
