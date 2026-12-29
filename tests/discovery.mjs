import assert from 'node:assert/strict'
import {build} from '../src/reader.mjs'
import {byAuthor} from '../src/discovery.mjs'
import {identity,collection} from '../src/render.mjs'

const subject='https://example.org/article/'
const flood='did:plc:'+'a'.repeat(24),reader='did:plc:'+'b'.repeat(24)
const alphabet='234567abcdefghijklmnopqrstuvwxyz'
const record=(did,n)=>({did,collection,rkey:'3mukckkmwhu'+alphabet[n>>5]+alphabet[n%32]})
const uri=item=>'at://'+item.did+'/'+collection+'/'+item.rkey
const rows=Array.from({length:300},(_,i)=>record(flood,i))
const other=record(reader,1)
rows.push(other)
assert(rows.every(item=>identity(uri(item))))
const scheduled=byAuthor(rows.map(uri))
assert.equal(scheduled.length,200)
assert.equal(scheduled[1],uri(other))
assert.equal(byAuthor([uri(other),...rows.map(uri)])[0],uri(other))
function simulate(repeat=false){
  let pages=0
  const calls=[]
  const result=build({subject,read(host,path,params){
    if(path.endsWith('getBacklinks')){
      const start=pages++*100
      return [200,{records:rows.slice(start,start+100),cursor:repeat?'repeat':String(pages)}]
    }
    if(host==='plc.directory')return [200,{id:path.slice(1),service:[{type:'AtprotoPersonalDataServer',id:'#atproto_pds',serviceEndpoint:'https://data.example.org'}]}]
    if(path.endsWith('getRecord')){
      calls.push(params.repo)
      if(params.repo===flood)return [404,{error:'RecordNotFound'}]
      return [200,{uri:uri(other),cid:'bafyreia'+'a'.repeat(51),value:{$type:collection,subject,text:'Found after 300 records',createdAt:'2026-01-01T00:00:00Z'}}]
    }
    throw Error('Unexpected request')
  }})
  return {pages,calls,result}
}
const {pages,calls,result}=simulate()
assert.equal(pages,4)
assert.equal(calls.length,200)
assert.equal(calls[1],reader)
assert(result.snapshot.incomplete)
assert.equal(result.snapshot.rows[0].uri,uri(other))
assert.equal(simulate(true).pages,2)
console.log('PASS discovered a second author on page four, verified second within 200 slots, stopped a repeated cursor')
