import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {moderation,version} from '../../src/moderation.mjs'
import {fixture} from './fixture.mjs'
import {discussion} from '../../src/interop/discussion.mjs'

const dir=mkdtempSync(join(tmpdir(),'discussion-'))
function check(expected,change=()=>{},rules={}){
  writeFileSync(join(dir,'moderation.json'),JSON.stringify(rules))
  const f=fixture(moderation(dir))
  change(f)
  const html=discussion(f)
  assert.equal(html.match(/<article/g)?.length??0,expected)
  assert.doesNotMatch(html,/did:|data-uri|<script|Article announcement/)
  return html
}
try{
  const html=check(6)
  for(const name of ['Native','Leaflet','Pckt','Bluesky'])assert.ok(html.includes(name))
  const {records,thread}=fixture()
  const author=records[0].uri.split('/')[2]
  check(0,undefined,{blocked:[author]})
  check(3,undefined,{blocked:[thread.replies[0].post.author.did]})
  check(4,undefined,{hidden:[records[1].uri]})
  check(1,undefined,{policy:'manual',approved:[version(records[0])]})
  check(3,undefined,{policy:'first',trusted:[author]})
  check(0,undefined,{policy:'closed'})
  check(1,undefined,{policy:'closed',frozen:[version(records[3])]})
  check(1,f=>f.visible.clear())
  check(2,f=>delete f.document)
  check(4,f=>f.records[1].value.onPage='subpage')
  check(4,f=>f.records[1].value.reply={parent:f.records[2].uri})
  check(4,f=>f.records.splice(3,1))
  check(5,f=>f.records[4].value.reply.parent.cid='invalid')
  check(5,f=>f.records[4].value.reply.root.uri=records[1].uri)
  check(5,f=>f.records[4].value.subject='unrelated')
  check(6,f=>f.records.push(f.records[1]))
  check(4,f=>f.records.push({...f.records[1],cid:'bafyreie'+'a'.repeat(51)}))
  check(5,f=>f.thread.post.author.labels=[{val:'!no-unauthenticated'}])
  check(5,f=>f.thread.post.threadgate={record:{hiddenReplies:[f.thread.replies[0].post.uri]}})
  check(5,f=>f.thread.replies[0].post.record.reply.parent.cid='changed')
  check(5,f=>f.thread.post.cid='changed')
  check(6,f=>f.thread.replies.push(f.thread.replies[0]))
  assert.match(check(6,f=>f.records[2].value.plaintext='<script>'),/&lt;script&gt;/)
  console.log('PASS four sources, moderation, threading, visibility, escaping and duplicates')
}finally{rmSync(dir,{recursive:true})}
