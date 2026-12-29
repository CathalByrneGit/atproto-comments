import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright-core'
import {buildComments} from 'atproto-comments'
import {subject,collection,fixtureRead} from '../examples/basic/fixtures.mjs'
import {decide,overview,report} from '../dashboard/decisions.mjs'
import {dashboard,ownerClient} from '../dashboard/server.mjs'
import {version} from '../src/moderation.mjs'

const dir=mkdtempSync(join(tmpdir(),'comments-review-'))
const build=(read=fixtureRead)=>buildComments({subject,collection,stateDir:dir,read})
const change=(action,id)=>decide(dir,{action,id})
const policy=id=>change('policy',id)
const edited=(...args)=>{
  const [code,r]=fixtureRead(...args)
  if(!r.value||!r.uri.endsWith('a'))return [code,r]
  return [code,{...r,cid:'bafyreia'+'d'.repeat(50)+'a',value:{...r.value,text:'Edited text'}}]
}
const servers=[]
async function launch(options){
  const app=await dashboard({dir,...options})
  servers.push(app.server)
  return app
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{
  policy('manual')
  const pending=build()
  assert.deepEqual(pending.snapshot.rows,[])
  assert(!JSON.stringify(pending).includes('bubbles'))
  const [a,b,c]=overview(dir).items
  assert(a&&b&&c)
  change('approve',b.id)
  assert.equal(build().snapshot.rows.length,0)
  change('approve',a.id)
  assert.equal(build().snapshot.rows.length,2)
  assert.equal(build(edited).snapshot.rows.length,0)
  build()
  change('thread',b.id)
  assert.equal(build().snapshot.rows.length,0)
  change('restore',a.uri)
  change('revoke',a.id)
  assert.equal(build().snapshot.rows.length,0)
  policy('first')
  build()
  change('trust',a.id)
  assert.equal(build(edited).snapshot.rows[0].value.text,'Edited text')
  change('untrust',a.did)
  assert.equal(build().snapshot.rows.length,0)
  policy('open')
  build()
  change('hide',c.id)
  policy('closed')
  change('restore',c.uri)
  assert.equal(build().snapshot.rows.length,2)
  assert.equal(build(edited).snapshot.rows.length,0)
  policy('open')
  build()
  change('block',a.id)
  assert.equal(build().snapshot.rows.length,1)
  change('unblock',a.did)
  const rows=build().snapshot.rows
  assert.equal(rows.length,3)
  report(dir,rows[0])
  report(dir,rows[0])
  assert.equal(overview(dir).items.filter(r=>r.reported).length,1)
  assert.equal(build().snapshot.rows.length,3)
  const app=await launch({})
  const page=await browser.newPage({viewport:{width:375,height:812}})
  page.setDefaultTimeout(4000)
  await page.goto(app.url)
  await page.getByText('Reported · 1',{exact:true}).click()
  assert.equal(await page.locator('article').count(),1)
  await page.getByText('Dismiss report').click()
  await page.getByText('Reported · 0',{exact:true}).waitFor()
  await page.getByText('All · 3',{exact:true}).click()
  await page.selectOption('#policy','manual')
  await page.getByText('Approve each comment and each edit before it appears.').waitFor()
  await page.getByText('Approve version').first().click()
  await page.getByText('Visible · 2',{exact:true}).waitFor()
  assert.equal(build().snapshot.rows.length,2)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375)
  await page.click('#logout')
  await page.getByText(/Dashboard locked/).waitFor()
  assert.equal(await page.locator('article').count(),0)
  const post=(app,path,bearer,body={},origin=app.origin)=>fetch(app.origin+path,{method:'POST',
    headers:{origin,authorization:'Bearer '+bearer},body:JSON.stringify(body)})
  assert.equal((await post(app,'/login',app.url.split('#')[1])).status,403)
  assert.equal((await post(app,'/decision','wrong',{action:'policy',id:'open'})).status,403)
  assert.equal(overview(dir).rules.policy,'manual')
  assert.equal(ownerClient(app.origin).clientMetadata.scope,'atproto')
  for(const mode of ['wrong-owner','wrong-state','extra-scope','owner']){
    let expected
    const did=mode==='wrong-owner'?b.did:a.did
    const admin=await launch({owner:a.did,clientFactory:()=>({
      async authorize(input,{state,scope}){
        assert.equal(input,a.did)
        assert.equal(scope,'atproto')
        expected=state
        return new URL('https://auth.example.org/')
      },
      async callback(){
        return {state:mode==='wrong-state'?'wrong':expected,session:{did,getTokenInfo:async()=>({sub:did,scope:mode==='extra-scope'?'atproto extra':'atproto'})}}
      }
    })})
    const ticket=admin.url.split('#')[1]
    assert.equal((await post(admin,'/queue',ticket)).status,403)
    assert.equal((await post(admin,'/login',ticket,{},'https://elsewhere.example.org')).status,403)
    assert.equal((await post(admin,'/login',ticket)).status,200)
    const result=await post(admin,'/login',ticket,{callback:'?code=example'})
    assert.equal(result.status,mode==='owner'?200:403)
    if(mode==='owner'){
      const {session}=await result.json()
      assert.equal((await post(admin,'/queue',session)).status,200)
      await post(admin,'/logout',session)
      assert.equal((await post(admin,'/queue',session)).status,403)
    }
  }
  writeFileSync(join(dir,'moderation.json'),'{"policy":"typo"}')
  assert.throws(()=>build(),/Invalid moderation/)
  console.log('PASS private review queue, four policies, moderation, reports, owner checks, sign-out and mobile dashboard')
}finally{
  await browser.close()
  for(const server of servers)server.close()
  rmSync(dir,{recursive:true,force:true})
}
