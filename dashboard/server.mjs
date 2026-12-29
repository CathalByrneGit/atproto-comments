import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {NodeOAuthClient,buildAtprotoLoopbackClientMetadata,requestLocalLock} from '@atproto/oauth-client-node'
import {didSource} from '../src/handle.mjs'
import {decide,overview,report} from './decisions.mjs'

const secret=()=>randomBytes(32).toString('base64url')
function store(){
  const data=new Map()
  return {set:async(key,value)=>{data.set(key,value)},get:async key=>data.get(key),del:async key=>{data.delete(key)}}
}
export function ownerClient(origin){
  return new NodeOAuthClient({
    clientMetadata:buildAtprotoLoopbackClientMetadata({redirect_uris:[origin+'/callback'],scope:'atproto'}),
    stateStore:store(),sessionStore:store(),requestLock:requestLocalLock
  })
}

export async function dashboard({dir,owner,clientFactory=ownerClient}){
  if(owner!==undefined&&!didSource(owner))throw Error('Set a valid owner DID')
  mkdirSync(dir,{recursive:true,mode:0o700})
  let ticket=secret(),session,challenge,client
  let expires=Date.now()+10*60000
  const files=new Map([['/','index.html'],['/callback','index.html'],['/dashboard.js','dashboard.js']])
  const server=createServer(async(req,res)=>{
    const send=(code,obj)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(obj))
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    try{
      if(req.headers.host!==host)return send(403,{})
      const path=req.url.split('?')[0]
      if(req.method==='GET'&&files.has(path)){
        const file=files.get(path)
        res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':'application/javascript')
        return res.end(readFileSync(new URL(file,import.meta.url)))
      }
      if(req.method!=='POST'||req.headers.origin!==origin||Date.now()>expires)return send(403,{})
      const auth=req.headers.authorization
      const launching=ticket&&auth==='Bearer '+ticket
      if(!launching&&(!session||auth!=='Bearer '+session))return send(403,{})
      let body=''
      req.setEncoding('utf8')
      for await(const chunk of req){
        body+=chunk
        if(body.length>8192)return send(413,{})
      }
      const payload=JSON.parse(body)
      if(launching){
        if(!ticket||auth!=='Bearer '+ticket||path!=='/login')return send(403,{})
        if(owner){
          if(!payload.callback){
            client=clientFactory(origin)
            challenge=secret()
            const url=await client.authorize(owner,{state:challenge,scope:'atproto'})
            return send(200,{redirect:url.href})
          }
          if(!client||!challenge)return send(403,{})
          const active=client,expected=challenge
          challenge=client=undefined
          const result=await active.callback(new URLSearchParams(payload.callback))
          const info=await result.session.getTokenInfo()
          if(result.state!==expected||result.session.did!==owner||info.sub!==owner||info.scope!=='atproto')return send(403,{})
          // Drop the short-lived SDK client and its in-memory stores after authentication.
        }
        ticket=undefined
        session=secret()
        expires=Date.now()+30*60000
        return send(200,{session})
      }
      if(!session||auth!=='Bearer '+session)return send(403,{})
      if(path==='/logout'){session=undefined;return send(200,{})}
      if(path==='/decision')decide(dir,payload)
      else if(path!=='/queue')return send(404,{})
      return send(200,overview(dir))
    }catch{return send(400,{})}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='127.0.0.1:'+server.address().port,origin='http://'+host
  return {server,origin,url:origin+'/#'+ticket}
}

if(import.meta.main){
  const {values}=parseArgs({options:{demo:{type:'boolean'},state:{type:'string',default:'.reader/cache'},owner:{type:'string'}}})
  if(values.demo){
    const {fixtureRead,subject,collection}=await import('../examples/basic/fixtures.mjs')
    const {buildComments}=await import('../src/index.mjs')
    values.state=mkdtempSync(join(tmpdir(),'at-comments-demo-'))
    const {snapshot}=buildComments({subject,collection,stateDir:values.state,read:fixtureRead})
    report(values.state,snapshot.rows.at(-1))
    console.log('Offline demo with synthetic comments. Restart to reset.')
  }
  const owner=values.demo?undefined:values.owner??process.env.ATPROTO_OWNER_DID
  const {url}=await dashboard({dir:values.state,owner})
  console.log(owner?'Owner sign-in required.':'Local file mode. Anyone with this link can moderate.')
  console.log('Private one-time link (10 minutes). Do not share or log it.\n'+url)
}
