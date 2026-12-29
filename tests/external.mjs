import {fixture} from '../research/interop/fixture.mjs'
import {install} from '../examples/litedown/external.mjs'
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'external-'))
try{
  const path='/posts/test/',origin='https://example.org'
  const {post,document,records,thread,handles}=fixture()
  thread.post.record.embed={external:{uri:origin+path}}
  const api={
    verify:did=>handles.get(did),
    hiddenFor:()=>[],
    fetchRecord:uri=>uri===document?{value:{site:origin,path}}:records.find(r=>r.uri===uri),
    backlinks:(target,source)=>target===document?source.startsWith('pub.')?[records[1].uri,records[2].uri]:[records[3].uri]:
      target===records[3].uri?[records[4].uri]:[],
    thread:()=>thread
  }
  mkdirSync(join(dir,path),{recursive:true})
  const file=join(dir,path,'index.html')
  writeFileSync(file,'<section data-subject="'+origin+path+'">Native</section><!-- discussion:end -->')
  function check(n,overrides={}){
    install(dir,dir,origin,{[path]:{document,post}},{...api,...overrides})
    const html=readFileSync(file,'utf8')
    assert.match(html,/Native/)
    assert.equal(html.match(/<article/g)?.length??0,n)
    assert.equal(html.match(/Discussion elsewhere/g)?.length??0,n?1:0)
  }
  check(5)
  check(5)
  check(3,{hiddenFor:()=>[records[1].uri]})
  check(3,{hiddenFor:()=>{throw Error('offline')}})
  check(0,{fetchRecord:()=>({value:{site:origin,path:'/wrong/'}})})
  writeFileSync(join(dir,'moderation.json'),JSON.stringify({blocked:[records[1].uri.split('/')[2]]}))
  check(0)
  console.log('PASS external section, repeated builds, moderation, outages and mismatched article')
}finally{rmSync(dir,{recursive:true})}
