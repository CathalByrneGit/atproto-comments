import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:850,height:720}})
  const external=[]
  page.on('request',req=>{if(!req.url().startsWith('file:'))external.push(req.url())})
  await page.goto(pathToFileURL('.reader/demo/index.html').href)
  assert.equal(await page.locator('.atproto-comments article').count(),3)
  assert.equal(await page.locator('.atproto-comments .reply').count(),1)
  if(process.argv.includes('--screenshot'))await page.screenshot({path:'examples/basic/preview.png',fullPage:true})
  await page.setViewportSize({width:375,height:812})
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375)
  }
  assert.deepEqual(external,[])
  console.log('PASS offline article example in light and dark themes')
}finally{await browser.close()}
