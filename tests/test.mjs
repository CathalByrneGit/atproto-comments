import {chromium} from 'playwright-core'
import {exercise} from './oauth-check.mjs'
import assert from 'node:assert/strict'
import {RepoPermission} from '@atproto/oauth-scopes'
import schema from '../src/comment.json' with {type:'json'}
import meta from '../examples/oauth/oauth-client-metadata.json' with {type:'json'}
const collection=schema.id
const permission=RepoPermission.fromString(meta.scope.split(' ')[1])
for(const action of ['create','update','delete'])assert.equal(permission.matches({collection,action}),action==='create')
assert(!permission.matches({collection:'app.bsky.feed.post',action:'create'}))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{await exercise(browser,meta)}finally{await browser.close()}
const {render}=await import('../src/render.mjs')
const subject='https://example.org/post/'
const author='did:plc:abcdefghijklmnopqrstuvwx'
const row={uri:'at://'+author+'/'+collection+'/3mukckkmwhu2u',value:{$type:collection,subject,text:'<script>&',createdAt:'2026-01-01T00:00:00Z'}}
const empty=new Set()
const html=render([row,row],subject,empty,empty)
assert(html.includes('&lt;script&gt;&amp;')&&!html.includes('<script>'))
assert.equal(html.split('<article>').length,2)
assert.equal(render([row],subject,new Set([author]),empty),'')
assert.equal(render([row],subject,empty,new Set([row.uri])),'')
assert.equal(render([row],subject+'other',empty,empty),'')
console.log('PASS escaping, duplicate, block, hide and subject checks')
