// Anonymous CORS check. The page and widget assets are local, all remote writes are denied.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {makeWidget} from '../examples/browser/build.mjs'
import {inject} from '../examples/litedown/integrate.mjs'
import post from '../examples/oauth/subject.json' with {type:'json'}

const {origin,pathname}=new URL(post.subject)
const root=mkdtempSync('.reader/browser-check-')
const empty=new Set()
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{
  const path=join(root,pathname,'index.html')
  mkdirSync(join(root,pathname),{recursive:true})
  const template=readFileSync('.reader/site/posts/comment-test/index.html','utf8')
  writeFileSync(path,inject(template,post.subject,null,empty,empty))
  await makeWidget({root,state:'.reader',origin})
  const page=await browser.newPage({viewport:{width:375,height:812}})
  const requests=new Set()
  let writes=0
  page.on('pageerror',err=>console.log(err.name))
  await page.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url())
    if(req.method()!=='GET'){writes++;return route.abort()}
    if(u.origin===origin&&u.pathname==='/assets/style.css')return route.fulfill({path:'.reader/site/assets/style.css'})
    if(u.origin===origin)return route.fulfill({path:u.pathname===pathname?path:join(root,u.pathname)})
    requests.add(u.host)
    return route.continue()
  })
  await page.goto(post.subject)
  await page.waitForFunction(()=>document.querySelector('#check')?.disabled===false)
  console.log(await page.locator('#updates').textContent(),[...requests])
  assert.equal(await page.locator('#comment-list article').count(),1)
  assert.equal(await page.locator('#comment-list bdi').textContent().then(v=>v.startsWith('@')),true)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.equal(writes,0)
  assert(requests.has('constellation.microcosm.blue')&&requests.has('eurosky.social'))
  console.log('PASS anonymous live discovery and verified handle from an empty article, zero writes')
}finally{await browser.close();rmSync(root,{recursive:true,force:true})}
