import {chromium} from 'playwright'
const browser=await chromium.launch()
function measure(name,value,unit,min,max){
 const ok=value>=min && value<=max
 console.log('MEASURE '+JSON.stringify({name,ok,value:+value.toFixed(3),unit,detail:`bounds ${min} to ${max}`}))
 if (!ok) process.exitCode=1
}
try {
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 await page.goto(process.env.SHIPSITE_URL,{waitUntil:'networkidle'})
 const levels=[]
 for(const [row,bpm] of [['kick',40],['snare',111],['hat',149],['all',240]]){
  await page.locator('[data-tool-input=bpm]').fill(String(bpm))
  for (const pad of await page.locator(row==='all'?'.pad':`[data-row=${row}] [data-step="1"]`).all()) await pad.click()
  await page.locator('[data-tool-primary]').click()
  const stats=await page.locator('[data-tool-download=wav]').evaluate(async link=>{
   const raw=await(await fetch(link.href)).arrayBuffer(), data=new Int16Array(raw,44),rate=new DataView(raw).getUint32(24,true)
   let peak=0,energy=0,at=-1
   for(const [i,n] of data.entries()){
    const x=Math.abs(n)/32768
    if(x>.015 && at===-1) at=i
    peak=Math.max(peak,x);energy+=x*x
   }
   return {db:20*Math.log10(peak),level:10*Math.log10(energy/rate),start:1000*at/rate,frames:data.length,rate}
  })
  measure(row+' peak',stats.db,'dBFS',-8,-.3)
  measure(row+' bar length error',stats.frames-Math.round(240*stats.rate/bpm),'frames',0,0)
  if(row!=='all'){
   measure(row+' attack',stats.start,'ms',0,10)
   levels.push(stats.level)
  }
  await page.locator('[data-tool-primary]').click()
  await page.locator('.helpers button').first().click()
 }
 measure('Single-hit energy spread',Math.max(...levels)-Math.min(...levels),'dB',0,5)
}finally{await browser.close()}
