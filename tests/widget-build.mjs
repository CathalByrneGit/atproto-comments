import {makeWidget} from '../examples/browser/build.mjs'
import {readdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'widget-'))
try{
  const origin='https://example.org',root=join(dir,'site'),state=join(dir,'state')
  mkdirSync(root)
  mkdirSync(state)
  const file=join(root,'index.html'),read=()=>readFileSync(file,'utf8')
  const src='https://cdn.example.org/chart.js'
  const theme={[src]:['https://cdn.example.org/v1/chart.js','sha384-'+'a'.repeat(64)]}
  const options={root,state,origin,theme}
  writeFileSync(file,'<html><head></head><body><section id="discussion" data-subject="'+origin+'/" data-policy="open"></section><script src="'+src+'"></script><script>window.test=1</script></body></html>')
  await assert.rejects(makeWidget({...options,theme:{}}),/Review theme script/)
  await makeWidget(options)
  const html=read()
  const files=readdirSync(root).filter(name=>name.endsWith('.js'))
  assert(files.some(name=>name.startsWith('comments-oauth-')))
  const readerBytes=files.filter(name=>!name.startsWith('comments-oauth-'))
    .reduce((n,name)=>n+readFileSync(join(root,name)).length,0)
  assert(readerBytes<65000,'Unexpected anonymous JS size: '+readerBytes)
  console.log('Anonymous JS bytes',readerBytes)
  assert(html.includes('integrity="sha384-')&&html.includes('window.test=1')&&html.includes('/comments.js'))
  await makeWidget(options)
  assert.equal(read(),html)
  writeFileSync(join(state,'moderation.json'),'{"policy":"closed"}')
  writeFileSync(file,html.replace('data-policy="open"','data-policy="closed"'))
  await makeWidget(options)
  assert(!read().includes('/comments.js'))
  assert.equal(JSON.parse(readFileSync(join(root,'comment-policy.json'))).policy,'closed')
  console.log('PASS pinned script checks, repeated builds and closed mode')
}finally{rmSync(dir,{recursive:true,force:true})}
