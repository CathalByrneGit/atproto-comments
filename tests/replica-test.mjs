import {relative,join} from 'node:path'
import {chromium} from 'playwright-core'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {inject} from '../examples/litedown/integrate.mjs'
import {collection} from '../src/render.mjs'

const root='.reader/site/'
const files=readdirSync(root,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
  .map(f=>relative(root,join(f.parentPath,f.name)))
const posts=files.filter(path=>/^posts\/[^/]+\/index.html$/.test(path))
const read=path=>readFileSync(root+path,'utf8')
assert(posts.length>1)
for(const name of files){
  assert(/^(index|about|tools|posts\/index|tags\/[\w-]+)\.html$|^assets\/style\.css$|^posts\/[\w-]+\/(index\.html|index__files\/[\w.-]+\.png)$/.test(name),name)
  assert(!name.includes('2999-01-01-preview-hold'))
  if(name.endsWith('.html'))assert.equal(read(name).split('id="discussion"').length-1,Number(posts.includes(name)))
}
const base='https://cathalbyrnegit.github.io/'
const trial='posts/comment-test/index.html'
const real=posts.find(path=>path!==trial)
const subject=base+real.slice(0,-10)
const did='did:plc:abcdefghijklmnopqrstuvwx'
const uri='at://'+did+'/'+collection+'/3mukckkmwhu2u'
const text='<img src=x> € $& '+ 'W'.repeat(950)
const now=Date.now()
const row={uri,verifiedAt:now,value:{$type:collection,subject,text,createdAt:new Date(now).toISOString()}}
const snapshot={version:1,subject,rows:[row,row]}
const empty=new Set()
const apply=(html,blocked=empty,hidden=empty)=>inject(html,subject,snapshot,blocked,hidden,now)
const fixture=apply(read(real))
assert(apply(fixture)===fixture)
assert(!apply(fixture,new Set([did])).includes(did))
assert(!apply(fixture,empty,new Set([uri])).includes(did))
assert(!fixture.includes('<img src=x>'))
assert(!inject(fixture,subject,snapshot,empty,empty,now+7*86400000).includes(did))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:375,height:812}})
  const failures=new Set()
  const origin='http://127.0.0.1:8080/'
  let simulate=false,trialBody
  page.on('requestfailed',req=>failures.add(new URL(req.url()).hostname))
  page.on('response',res=>{if(!res.ok())failures.add(new URL(res.url()).hostname)})
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.href.startsWith(origin)){
      const path=url.pathname.slice(1)+(url.pathname.endsWith('/')?'index.html':'')
      if(!files.includes(path))return route.abort()
      if(simulate&&path===real)return route.fulfill({contentType:'text/html',body:fixture})
      return route.fulfill({path:root+path})
    }
    if(['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname)&&
       url.protocol==='https:'&&['stylesheet','font'].includes(route.request().resourceType()))
      return route.continue()
    return route.abort()
  })
  for(const path of [...posts,trial,real]){
    const slash=path.slice(0,-10)
    if(path===real&&simulate)assert(fixture.includes('&lt;img'))
    await page.goto(origin+(simulate?slash+'?view=preview#discussion':path))
    await page.evaluate(()=>document.fonts.ready)
    const section=page.locator('#discussion')
    assert.equal(await section.getAttribute('data-subject'),base+slash)
    assert.equal(await section.evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(30, 92, 86)')
    if(path!==trial&&!simulate)assert.equal(await section.locator('article').count(),0)
    if(path===trial){
      const body=await section.innerHTML()
      if(simulate)assert(body===trialBody)
      else trialBody=body
    }
    if(path===real&&simulate)assert.equal(await section.locator('article p').textContent(),text)
    for(const filter of ['none','invert(1) hue-rotate(180deg)']){
      await page.evaluate(f=>document.documentElement.style.filter=f,filter)
      const sizes=await section.evaluate(el=>[el.getBoundingClientRect().right,el.scrollWidth,el.clientWidth,document.documentElement.scrollWidth])
      assert(sizes[0]<=375&&sizes[1]<=sizes[2],path+' discussion overflow '+sizes)
      assert(sizes[3]<=375,path+' page overflow '+sizes[3])
    }
    if(path===posts.at(-1))simulate=true
  }
  assert.deepEqual([...failures],[])
  console.log('PASS',posts.length,'post pages, release filter, staging, moderation, aliases, no-JS theme and 375px comments')
}finally{await browser.close()}
