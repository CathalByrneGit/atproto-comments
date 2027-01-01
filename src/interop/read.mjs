import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {didSource,repository} from '../handle.mjs'

const helper=fileURLToPath(new URL('../public-read.mjs',import.meta.url))
export function createClient(limit=100,deadline=Infinity){
  const cache=new Map()
  let remaining=limit
  function read(host,path,params={},optional=false){
    if(remaining--<=0||Date.now()>=deadline)throw Error('Request limit reached')
    const args=[helper,'--research',host,path,new URLSearchParams(params).toString()]
    let result
    try{
      result=JSON.parse(execFileSync(process.execPath,args,{timeout:6500,maxBuffer:300000,stdio:['ignore','pipe','ignore']}))
    }catch{throw Error('Public read unavailable')}
    if(optional&&[400,404].includes(result[0])&&result[1]?.error==='RecordNotFound')return null
    if(result[0]!==200)throw Error('Public record unavailable')
    return result[1]
  }
  function pds(did){
    if(!cache.has(did)){
      const source=didSource(did)
      if(!source)throw Error('Unsupported identity')
      const host=repository(read(...source),did)
      if(!host)throw Error('Unsupported service')
      cache.set(did,host)
    }
    return cache.get(did)
  }
  return {read,pds}
}
export const {read,pds}=createClient()

export function schemas(domain){
  const txt=read('dns.google','/resolve',{name:'_lexicon.'+domain,type:'TXT'})
  const values=txt.Answer?.map(row=>row.data.replace(/^"|"$/g,'')).filter(v=>v.startsWith('did='))
  if(values?.length!==1)throw Error('No single lexicon publisher')
  const repo=values[0].slice(4)
  const prefix=domain.split('.').reverse().join('.')+'.'
  const out=[]
  let cursor
  for(let i=0;i<8;i++){
    const res=read(pds(repo),'/xrpc/com.atproto.repo.listRecords',{repo,collection:'com.atproto.lexicon.schema',limit:20,...(cursor?{cursor}:{})})
    for(const {uri,value} of res.records){
      if(value.id?.startsWith(prefix)&&uri==='at://'+repo+'/com.atproto.lexicon.schema/'+value.id)out.push(value)
    }
    cursor=res.cursor
    if(!cursor||!res.records.length)return out
  }
  throw Error('More schemas than the probe budget')
}
