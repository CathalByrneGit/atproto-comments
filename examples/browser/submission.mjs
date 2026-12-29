import {get} from './client.mjs'
import {collection,identity,validCid,clean} from '../../src/render.mjs'

// A TID uses a microsecond timestamp and a 10-bit clock identifier.
const alphabet='234567abcdefghijklmnopqrstuvwxyz'
const clock=crypto.getRandomValues(new Uint16Array(1))[0]&1023
let last=0
function nextKey(){
  last=Math.max(last+1,Date.now()*1000)
  let bits=(BigInt(last)<<10n)|BigInt(clock),key=''
  for(let i=0;i<13;i++){
    key=alphabet[Number(bits&31n)]+key
    bits>>=5n
  }
  return key
}

export function makeAttempt(did,record){
  const rkey=nextKey()
  return {uri:'at://'+did+'/'+collection+'/'+rkey,record}
}

export function validateAttempt(attempt,did,subject){
  const author=identity(attempt?.uri)
  const record=clean(attempt?.record,subject)
  if(author?.did!==did||!record)throw Error('Invalid saved submission')
  return {rkey:author.rkey,record}
}

export async function checkAttempt(attempt,did,subject,pds){
  const {rkey,record}=validateAttempt(attempt,did,subject)
  const url='https://'+pds+'/xrpc/com.atproto.repo.getRecord?'+new URLSearchParams({repo:did,collection,rkey})
  const data=await get(url,AbortSignal.timeout(7000))
  if(data===null)return 'absent'
  const value=clean(data?.value,subject)
  if(!value||data.uri!==attempt.uri||!validCid(data.cid))return 'conflict'
  if(Object.keys(data.value).length!==Object.keys(record).length||
    (record.parent&&Object.keys(data.value.parent??{}).length!==2))return 'conflict'
  return JSON.stringify(value)===JSON.stringify(record)?'confirmed':'conflict'
}

export async function sendAttempt(session,attempt,did,subject){
  const {rkey,record}=validateAttempt(attempt,did,subject)
  const response=await session.fetchHandler('/xrpc/com.atproto.repo.createRecord',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({repo:did,collection,rkey,record}),redirect:'error',signal:AbortSignal.timeout(12000)
  })
  if(response.status===401)return 'expired'
  if(!response.ok)throw Error('Write not confirmed')
  const data=await response.json()
  if(data.uri!==attempt.uri||!validCid(data.cid))throw Error('Unexpected receipt')
  return 'confirmed'
}
