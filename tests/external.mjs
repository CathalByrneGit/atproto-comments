import {fixture} from '../research/interop/fixture.mjs'
import {install} from '../examples/litedown/external.mjs'
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {readDiscussion} from '../src/interop/index.mjs'
import {moderation} from '../src/moderation.mjs'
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
    thread:()=>({thread})
  }
  const input={subject:origin+path,document,post,rules:moderation(dir),handles,
    native:[{...records[0],value:{...records[0].value,subject:origin+path}}]}
  assert.equal(readDiscussion(input,{...api,thread:()=>({thread:{post:{...thread.post,cid:'changed'}}})}).failures['app.bsky.feed.post'],'anchor')
  const all=readDiscussion(input,api)
  assert.equal(all.items.length,6)
  assert.equal(new Set(all.items.map(r=>r.source)).size,4)
  assert.equal(all.items.find(r=>r.uri===records[4].uri).parent,records[3].uri)
  assert.deepEqual(Object.values(all.status),['ok','ok','ok'])
  const offline=()=>{throw Error('offline')}
  const partial=readDiscussion(input,{...api,thread:offline,hiddenFor:offline})
  assert.deepEqual(partial.items.map(r=>r.source).sort(),['Native','Pckt','Pckt'])
  assert.equal(partial.status['app.bsky.feed.post'],'unavailable')
  assert.equal(partial.status['pub.leaflet.comment'],'unavailable')
  const missed=readDiscussion(input,{...api,fetchRecord:uri=>uri===records[2].uri?offline():api.fetchRecord(uri)})
  assert.equal(missed.status['pub.leaflet.comment'],'partial')
  assert.equal(missed.items.length,5)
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
  check(1,{fetchRecord:()=>({value:{site:origin,path:'/wrong/'}})})
  writeFileSync(join(dir,'moderation.json'),JSON.stringify({blocked:[records[1].uri.split('/')[2]]}))
  check(0)
  console.log('PASS external section, repeated builds, moderation, outages and mismatched article')
}finally{rmSync(dir,{recursive:true})}
