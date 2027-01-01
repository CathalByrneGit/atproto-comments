// One anonymous HTTPS GET, run as a child process so the caller can bound wall time.
// Usage: node public-read.mjs [--research] host path [query]
// Prints [status, json] on success. Exits non-zero on any refusal or failure.
import {request} from 'node:https'
import {lookup} from 'node:dns/promises'
import {BlockList,isIP} from 'node:net'
import {pathToFileURL} from 'node:url'

const blocked=new BlockList()
for(const [net,bits] of [
  ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],
  ['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],
  ['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]
])blocked.addSubnet(net,bits,'ipv4')
for(const [net,bits] of [['2002::',16],['2001::',32],['2001:2::',48],['2001:10::',28],['2001:db8::',32],['3fff::',20]])blocked.addSubnet(net,bits,'ipv6')
const globalV6=new BlockList()
globalV6.addSubnet('2000::',3,'ipv6')

export function publicAddress(address){
  const family=isIP(address)
  if(family===4)return !blocked.check(address,'ipv4')
  // Only global unicast 2000::/3 is accepted. Mapped, loopback, NAT64 and unique-local fall outside it.
  if(family===6)return globalV6.check(address,'ipv6') && !blocked.check(address,'ipv6')
  return false
}

const hostPattern=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/
const wellKnown=['/.well-known/did.json','/.well-known/atproto-did','/.well-known/oauth-protected-resource',
  '/.well-known/oauth-authorization-server','/xrpc/com.atproto.repo.getRecord']

export function allowed(research,host,path){
  if(host.length>253||!hostPattern.test(host))return false
  return Boolean(
    (research&&(
      (host==='dns.google'&&path==='/resolve')
      ||(host==='bsky.network'&&path==='/xrpc/com.atproto.sync.listReposByCollection')
      ||(host==='public.api.bsky.app'&&path==='/xrpc/app.bsky.feed.getPostThread')
      ||path==='/xrpc/com.atproto.repo.listRecords'))
    ||(host==='constellation.microcosm.blue'&&path==='/xrpc/blue.microcosm.links.getBacklinks')
    ||(host==='plc.directory'&&/^\/did:plc:[a-z2-7]{24}$/.test(path))
    ||wellKnown.includes(path))
}

export function byteLimit(research,host){
  return research||host==='constellation.microcosm.blue'?262144:65536
}

function depth(value,level=0){
  if(level>64)throw Error('Too deep')
  if(value&&typeof value==='object')for(const v of Object.values(value))depth(v,level+1)
}

// options.resolve, options.tls and options.connectTo exist for tests only. Production uses the defaults.
export async function get({research=false,host,path,query=''},options={}){
  if(!allowed(research,host,path))throw Error('Refused')
  const resolve=options.resolve||(name=>lookup(name,{all:true,verbatim:true}))
  const addresses=await resolve(host)
  if(!addresses.length||!addresses.every(a=>publicAddress(a.address)))throw Error('Refused address')
  const chosen=[...addresses].sort((a,b)=>(a.family!==4)-(b.family!==4))[0]
  const limit=byteLimit(research,host)
  return new Promise((done,fail)=>{
    const timer=setTimeout(()=>req.destroy(Error('Timeout')),4000)
    const req=request({
      host:options.connectTo||chosen.address,servername:host,port:options.port||443,method:'GET',path:path+(query?'?'+query:''),
      // Connect to the checked numeric address. Certificate and SNI checks use the name.
      headers:{Host:host,'User-Agent':'atproto-comments (https://github.com/CathalByrneGit/atproto-comments)','Accept-Encoding':'identity'},
      agent:false,...(options.tls||{})
    },res=>{
      // Redirects are never followed. Only these statuses carry usable answers.
      const encoding=res.headers['content-encoding']||'identity'
      if(![200,400,404].includes(res.statusCode)||encoding!=='identity'){res.destroy();fail(Error('Refused response'));return}
      const chunks=[]
      let size=0
      res.on('data',chunk=>{
        size+=chunk.length
        if(size>limit){res.destroy();fail(Error('Too large'));return}
        chunks.push(chunk)
      })
      res.on('error',fail)
      res.on('end',()=>{
        clearTimeout(timer)
        try{
          const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))
          let value
          if(path==='/.well-known/atproto-did'){
            if(/[^\x00-\x7f]/.test(text))throw Error('Not ASCII')
            value={did:text.trim()}
          }else{
            value=JSON.parse(text)
            depth(value)
          }
          done([res.statusCode,value])
        }catch(error){fail(error)}
      })
    })
    req.on('error',error=>{clearTimeout(timer);fail(error)})
    req.end()
  })
}

if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
  const research=process.argv[2]==='--research'
  const [host,path,query='']=process.argv.slice(research?3:2)
  try{
    if(typeof host!=='string'||typeof path!=='string')process.exit(1)
    const result=await get({research,host,path,query})
    process.stdout.write(JSON.stringify(result))
    process.exit(0)
  }catch{process.exit(1)}
}
