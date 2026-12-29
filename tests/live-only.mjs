import {integrate} from '../examples/litedown/integrate.mjs'
import {makeWidget} from '../examples/browser/build.mjs'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'live-only-'))
try{
  const root=join(dir,'site'),state=join(dir,'state'),origin='https://example.org'
  const folder=join(root,'posts','first'),path=join(folder,'index.html')
  mkdirSync(folder,{recursive:true})
  const read=()=>readFileSync(path,'utf8')
  writeFileSync(path,'<html><head></head><body><!-- discussion:start -->OLD BODY<!-- discussion:end --><!-- external:start -->OLD THREAD<!-- external:end --><footer></footer></body></html>')
  let requests=0
  for(const policy of ['open','open','closed']){
    mkdirSync(state,{recursive:true})
    writeFileSync(join(state,'moderation.json'),JSON.stringify({policy,hidden:['private-record']}))
    await integrate({site:origin+'/',posts:'posts',output:root,state,mode:'browser'},()=>{requests++;throw Error()})
    await makeWidget({root,state,origin,theme:{}})
    assert.equal(requests,0)
    assert.deepEqual(readdirSync(state),['moderation.json'])
    assert.doesNotMatch(read(),/OLD|No comments yet|private-record|data-uri=/)
    assert.equal(read().match(/id="discussion"/g).length,1)
    assert.equal(read().includes('/comments.js'),policy==='open')
    assert.match(read(),policy==='open'?/<noscript>Enable JavaScript/:/Comments are closed/)
  }
  console.log('PASS live-only build, no reads, no saved threads, closed policy')
}finally{rmSync(dir,{recursive:true,force:true})}
