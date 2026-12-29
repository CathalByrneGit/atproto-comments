// Look past a burst of repeated authors without increasing the number of
// new records fetched from personal servers. Input must be validated AT URIs.
export const pageLimit=4
export const candidateLimit=200

export function byAuthor(uris,limit=candidateLimit){
  const groups=new Map()
  for(const uri of new Set(uris)){
    const did=uri.split('/')[2]
    if(!groups.has(did))groups.set(did,[])
    groups.get(did).push(uri)
  }
  const result=[]
  for(let round=0;groups.size;round++){
    for(const [did,group] of groups){
      result.push(group[round])
      if(result.length===limit)return result
      if(round+1===group.length)groups.delete(did)
    }
  }
  return result
}
