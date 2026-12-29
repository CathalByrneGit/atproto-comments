import assert from 'node:assert/strict'
import {fetchRecord} from '../../src/interop/records.mjs'

const type='pub.leaflet.comment'
const uri='at://did:plc:abcdefghijklmnopqrstuvwx/'+type+'/abc'
const value={$type:type}
const record={uri,value,cid:'bafyreia'+'a'.repeat(51)}
assert.equal(fetchRecord(uri,type,()=>record),record)
for(const suffix of ['/child','?query','#fragment','%00']){
  assert.throws(()=>fetchRecord(uri+suffix,type,()=>record),/Invalid reference/)
}
assert.throws(()=>fetchRecord(uri,'blog.pckt.mini.post',()=>record),/Invalid reference/)
for(const change of [{uri:uri+'x'},{value:{$type:'other'}},{cid:'invalid'}]){
  assert.throws(()=>fetchRecord(uri,type,()=>({...record,...change})))
}
console.log('PASS public record reference checks')
