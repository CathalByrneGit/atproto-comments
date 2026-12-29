import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {buildComments,insertComments,canonicalSubject} from 'atproto-comments'
import {subject,collection,fixtureRead} from '../examples/basic/fixtures.mjs'

const stateDir=mkdtempSync(join(tmpdir(),'at-comments-'))
try{
  const args={subject,collection,stateDir,read:fixtureRead}
  const template=readFileSync('examples/basic/article.html','utf8')
  const result=buildComments({...args,subject:subject+'index.html?from=feed#comments'})
  assert.equal(result.snapshot.subject,subject)
  assert.equal(result.snapshot.collection,collection)
  assert.equal(result.snapshot.rows.length,3)
  assert.equal(result.snapshot.incomplete,false)
  assert.match(result.html,/Reply to @robin.example.org/)
  const page=insertComments(template,result.html)
  assert.equal(insertComments(page,result.html),page)
  assert(!page.includes('cathalbyrnegit'))
  assert.throws(()=>insertComments(template+template,result.html))
  assert.throws(()=>insertComments('unmarked',result.html))
  assert.equal(canonicalSubject('https://a.org/news.html'), 'https://a.org/news.html')
  for(const url of ['http://example.org','https://user@example.org/','https://a.org/<script>'])assert.throws(()=>canonicalSubject(url))
  assert.throws(()=>buildComments({...args,collection:'invalid'}))
  const offline=()=>{throw Error('Offline')}
  assert.equal(buildComments({...args,read:offline}).snapshot.rows.length,3)
  assert.equal(buildComments({...args,subject:subject+'other/',read:offline}).snapshot.rows.length,0)
  assert.equal(buildComments({...args,collection:'net.example.comment',read:offline}).snapshot.rows.length,0)
  const [parent,,last]=result.snapshot.rows
  writeFileSync(join(stateDir,'hidden.txt'),parent.uri)
  const moderated=buildComments(args)
  assert.deepEqual(moderated.snapshot.rows,[{...last,verifiedAt:moderated.snapshot.generatedAt}])
  assert(!insertComments(page,moderated.html).includes('robin.example.org'))
  writeFileSync(join(stateDir,'blocklist.txt'),last.uri.split('/')[2])
  assert.match(buildComments(args).html,/No comments yet/)
  console.log('PASS custom collection, insertion, aliases, moderation and isolated per-post state')
}finally{rmSync(stateDir,{recursive:true,force:true})}
