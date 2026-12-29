import {CID} from 'multiformats/cid'
import {read,pds} from './read.mjs'

export function fetchRecord(uri,type,lookup=lookupRecord){
  const [scheme,empty,repo,collection,rkey,...rest]=uri.split('/')
  if(scheme!=='at:'||empty||collection!==type||rest.length||!rkey||!/^[-a-zA-Z0-9._~:]{1,512}$/.test(rkey))throw Error('Invalid reference')
  if(rkey==='.'||rkey==='..')throw Error('Invalid key')
  const record=lookup({repo,collection,rkey})
  if(record.uri!==uri||record.value.$type!==type||!CID.parse(record.cid))throw Error('Unexpected record')
  return record
}

function lookupRecord(params){
  return read(pds(params.repo),'/xrpc/com.atproto.repo.getRecord',params)
}
