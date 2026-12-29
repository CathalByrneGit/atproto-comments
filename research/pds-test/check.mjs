import {prepareCreate} from './node_modules/@atproto/pds/dist/repo/prepare.js'
import assert from 'node:assert/strict'
import schema from '../../src/comment.json' with {type:'json'}
const input={did:'did:plc:abcdefghijklmnopqrstuvwx',collection:schema.id,record:{
 $type:schema.id,subject:'https://cathalbyrnegit.github.io/posts/comment-test/',text:'Local only',createdAt:'2026-09-02T16:00:04.922Z'
}}
const w=await prepareCreate(input)
assert.equal(w.validationStatus,'unknown')
console.log(w.uri.toString(),w.cid.toString(),w.validationStatus)
await assert.rejects(prepareCreate({...input,validate:true}),/Unknown lexicon type/)
console.log('PASS strict validation rejected the unpublished type')
