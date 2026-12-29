import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import {exercise} from '../../tests/oauth-check.mjs'
import assert from 'node:assert/strict'

const root='.reader/staging/'
const metadata=JSON.parse(readFileSync(root+'oauth-client-metadata.json','utf8'))
const base='https://cathalbyrnegit.github.io/atproto-comments/'
assert.equal(metadata.client_uri,base)
for(const [path,file,type] of [
  ['oauth-client-metadata.json','oauth-client-metadata.json','application/json'],
  ['','index.html','text/html'],['oauth/','oauth/index.html','text/html'],
  ['staging.js','staging.js','javascript']
]){
  const r=await fetch(base+path,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)})
  console.log(path||'root',r.status,r.headers.get('content-type'))
  if(!r.ok)process.exit(1)
  assert(r.headers.get('content-type').includes(type))
  assert(Buffer.from(await r.arrayBuffer()).equals(readFileSync(root+file)))
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{await exercise(browser,metadata,true,true)}finally{await browser.close()}
