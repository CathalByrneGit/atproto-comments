import assert from 'node:assert/strict'
import {plan} from '../examples/standard/preview.mjs'
import {makeRenderer} from '../src/render.mjs'

const input={origin:'https://example.org',path:'/posts/2026-01-01-one/',
  home:'---\ntitle: "Blog"\n---',article:'---\ntitle: "Post"\ndate: 2026-01-01\n---',
  staged:'data-subject="https://example.org/posts/2026-01-01-one/"',now:Date.UTC(2026,1,1)}
const {publication,document}=plan(input)
for(const record of [publication,document])assert.ok(makeRenderer(record.value.$type).identity(record.uri))
assert.equal(document.value.site,publication.uri)
assert.equal(publication.value.url+document.value.path,input.origin+input.path)
for(const change of [{now:0},{staged:''},{path:'/posts/../'},{origin:'http://example.org'},
  {article:input.article.replace('01-01','02-01')},{home:'---\ntitle: " "\n---'}]){
  assert.throws(()=>plan({...input,...change}))
}
console.log('PASS local publication, document, release and URL checks')
