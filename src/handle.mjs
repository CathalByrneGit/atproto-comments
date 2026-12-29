// Only display the first AT handle alias, after forward resolution.
export function validHandle(handle){
  return typeof handle==='string' && handle.length<=253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(handle) &&
    !/\.(invalid|local|localhost|test|example|onion|internal)$/.test(handle)
}
export function alias(doc){
  const uri=Array.isArray(doc.alsoKnownAs)&&doc.alsoKnownAs.find(s=>typeof s==='string'&&s.startsWith('at://'))
  const handle=uri&&uri.slice(5).toLowerCase()
  if(validHandle(handle))return handle
}

export function didSource(did){
  if(typeof did!=='string')return
  if(/^did:plc:[a-z2-7]{24}$/.test(did))return ['plc.directory','/'+did]
  if(did.startsWith('did:web:')&&validHandle(did.slice(8)))return [did.slice(8),'/.well-known/did.json']
}

export function httpsHost(endpoint){
  if(typeof endpoint!=='string'||!/^https:\/\/[a-z0-9.-]+(?::443)?\/?$/.test(endpoint))return
  const host=endpoint.slice(8).replace(/(?::443)?\/?$/,'')
  if(validHandle(host))return host
}

export function repository(doc,did){
  if(doc?.id!==did||!Array.isArray(doc.service))throw Error('Invalid DID document')
  const services=doc.service.filter(s=>(s?.id==='#atproto_pds'||s?.id===did+'#atproto_pds')&&s.type==='AtprotoPersonalDataServer')
  if(services.length!==1)throw Error('Ambiguous PDS')
  return httpsHost(services[0].serviceEndpoint)
}
