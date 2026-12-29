import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {chromium} from 'playwright-core'
import {integrate} from '../examples/litedown/integrate.mjs'
import {overview,decide} from '../dashboard/decisions.mjs'
import {collection} from '../src/render.mjs'

const read=file=>readFileSync(file,'utf8')
const sample='.reader/field-notes'
const demo=sample+'/posts/low-tide/index.html'
assert.deepEqual(readdirSync(sample,{recursive:true}).sort(),['index.html','posts','posts/low-tide','posts/low-tide/index.html'])
assert(!read(sample+'/index.html').includes('id="discussion"'))
const tmp=mkdtempSync(join(tmpdir(),'litedown test '))
const output=join(tmp,'site'),state=join(tmp,'state')
const opts={site:'https://example.org/project/',posts:'notes',output,state,moderation:'manual',mode:'live'}
const pageFile=join(output,'notes','coast','index.html')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
let server
try{
  const staticPage=await browser.newPage({javaScriptEnabled:false})
  for(const [width,colorScheme] of [[375,'dark'],[1440,'light']]){
    await staticPage.setViewportSize({width,height:812})
    await staticPage.emulateMedia({colorScheme})
    await staticPage.goto(pathToFileURL(resolve(demo)).href)
    assert.equal(await staticPage.locator('#discussion article').count(),3)
    assert.equal(await staticPage.locator('#discussion .reply').count(),1)
    assert(await staticPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  mkdirSync(join(output,'notes/coast'),{recursive:true})
  writeFileSync(pageFile,read(demo))
  const subject=opts.site+'notes/coast/'
  const did='did:plc:'+'a'.repeat(24),rkey='3mukckkmwhu2a'
  const text='Held <script>example</script>'
  let requests=0
  function transport(host,path,params){
    requests++
    if(path.endsWith('getBacklinks')){
      assert.equal(params.subject,subject)
      return [200,{records:[{did,rkey,collection}]}]
    }
    if(host==='plc.directory')return [200,{id:did,service:[{id:'#atproto_pds',type:'AtprotoPersonalDataServer',serviceEndpoint:'https://data.example.org'}]}]
    if(path.endsWith('getRecord'))return [200,{uri:'at://'+did+'/'+collection+'/'+rkey,cid:'bafyreia'+'a'.repeat(51),
      value:{$type:collection,subject,text,createdAt:'2026-04-09T10:12:00Z'}}]
    throw Error('Unexpected request')
  }
  const future=join(output,'notes/2999-01-01-hold')
  mkdirSync(future)
  writeFileSync(join(future,'index.html'),read(demo))
  await assert.rejects(integrate(opts,transport),/future/)
  await assert.rejects(integrate({...opts,state:output},transport),/private state/)
  assert.equal(requests,0)
  rmSync(future,{recursive:true})
  await integrate(opts,transport)
  assert(!read(pageFile).includes('Held'))
  const [item]=overview(state).items
  assert.equal(item.status,'Pending')
  decide(state,{action:'approve',id:item.id})
  await integrate(opts,transport)
  const html=read(pageFile)
  assert(html.includes('Held &lt;script&gt;'))
  for(const id of ['discussion','atproto-style'])assert.equal(html.split('id="'+id+'"').length,2)
  assert(!html.includes('fieldnotes.example'))
  server=spawn(process.execPath,['examples/litedown/preview.mjs'],{env:{...process.env,LITEDOWN_STATE:state},stdio:['ignore','pipe','inherit']})
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(6000)})
  const url=line.toString().trim()
  assert.equal(new URL(url).pathname,'/project/notes/coast/')
  const page=await browser.newPage()
  page.setDefaultTimeout(6000)
  await page.route('https://**/*',route=>route.abort())
  await page.goto(url+'index.html')
  assert.equal(await page.locator('#discussion article p').innerText(),text)
  await page.getByText('Report',{exact:true}).click()
  await page.getByText('Reported to site owner').waitFor()
  assert(overview(state).items[0].reported)
  await page.getByText('Reply',{exact:true}).click()
  assert(await page.isVisible('#account'))
  decide(state,{action:'policy',id:'closed'})
  await page.goto(url)
  await page.getByText('This discussion is closed.').waitFor()
  assert.equal(await page.locator('#discussion article').count(),1)
  decide(state,{action:'hide',id:item.id})
  await page.reload()
  assert.equal(await page.locator('#discussion article').count(),0)
  assert.equal((await fetch(new URL('/project/moderation.json',url))).status,404)
  console.log('PASS litedown demo, private state, release checks, approvals, subpaths, aliases, reports and preview')
}finally{
  server?.kill()
  await browser.close()
  rmSync(tmp,{recursive:true,force:true})
}
