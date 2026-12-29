import {createServer} from 'node:http'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join,relative,extname} from 'node:path'
import {validHandle,didSource} from '../../src/handle.mjs'
import {run} from '../reader.mjs'
import {discover,checkParent} from '../../src/reader.mjs'
import {identity,render} from '../../src/render.mjs'
import post from '../oauth/subject.json' with {type:'json'}
import {inject} from './integrate.mjs'

const root='.reader/site'
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.png':'image/png'}
const read=path=>readFileSync(path,'utf8')
function filters(name){
  return new Set(read('.reader/'+name+'.txt').split('\n').map(s=>s.trim()).filter(Boolean))
}

if(process.argv[2]==='discover'){
  process.stdout.write(JSON.stringify(discover(process.argv[3])))
}else if(process.argv[2]==='parent'){
  const parent=checkParent(process.argv[4],process.argv[3],filters('blocklist'),filters('hidden'))
  process.stdout.write(JSON.stringify(parent))
}else if(process.argv[2]==='refresh'){
  // Keep the blocking, bounded public reader outside the HTTP event loop.
  const subject=process.argv[3],receipt=process.argv[4]
  const {rows,incomplete}=run({subject,receipt})
  const html=render(rows,subject,filters('blocklist'),filters('hidden'))
  process.stdout.write(JSON.stringify({html,incomplete,found:rows.some(r=>r.uri===receipt&&!r.stale)}))
}else{
  const files=new Map()
  for(const entry of readdirSync(root,{recursive:true,withFileTypes:true})){
    if(!entry.isFile()||!types[extname(entry.name)])continue
    const path=join(entry.parentPath,entry.name)
    const url='/'+relative(root,path)
    files.set(url,path)
    if(url.endsWith('/index.html'))files.set(url.slice(0,-10),path)
  }
  const connections=new Map()
  let busy=false
  const server=createServer(async(req,res)=>{
    let extra=''
    const send=(status,body='',type='text/plain')=>{
      res.writeHead(status,{'content-type':type,'cache-control':'no-store','referrer-policy':'no-referrer',
        'x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' "+extra+"; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
      res.end(body)
    }
    try{
      if(req.headers.host!==host)return send(403)
      const path=req.url.split('?')[0]
      if(path==='/interactive.js'&&req.method==='GET')return send(200,read('.reader/interactive.js'),'application/javascript')
      const file=files.get(path)
      if(!file)return send(404)
      const slug=path.match(/^\/posts\/([\w-]+)\/(?:index\.html)?$/)?.[1]
      const subject=slug&&new URL('/posts/'+slug+'/',post.subject).href
      extra=connections.get(subject)||''
      if(req.method==='POST'&&subject){
        if(req.headers.origin!=='http://'+host||req.headers['x-comment-check']!=='1')return send(403)
        if(busy)return send(429)
        const receipt=req.headers['x-record-uri']||''
        if(receipt&&!identity(receipt))return send(400)
        busy=true
        try{
          const handle=req.headers['x-sign-in-handle']
          if(handle){
            if(!validHandle(handle))return send(400)
            const {stdout}=await promisify(execFile)(process.execPath,[process.argv[1],'discover',handle],{timeout:24000,maxBuffer:4096})
            const {did,pds,issuer}=JSON.parse(stdout)
            // Only the discovered HTTPS hosts for this post are enabled on reload.
            connections.set(subject,[...new Set([didSource(did)[0],pds,issuer])].map(h=>'https://'+h).join(' '))
            return send(200,stdout,'application/json')
          }
          const action=req.headers['x-check-parent']==='1'?'parent':'refresh'
          const {stdout}=await promisify(execFile)(process.execPath,[process.argv[1],action,subject,receipt],{timeout:65000,maxBuffer:4000000})
          return send(200,stdout,'application/json')
        }finally{busy=false}
      }
      if(req.method!=='GET')return send(405)
      const type=types[extname(file)]
      if(!file.endsWith('.html'))return send(200,readFileSync(file),type)
      // No third-party scripts share an origin with the browser's OAuth storage.
      let html=read(file).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
      if(subject){
        const dir=subject===post.subject?'.reader':'.reader/posts/'+encodeURIComponent(subject)
        const snapshot=dir+'/public/comments.json'
        html=inject(html,subject,existsSync(snapshot)?JSON.parse(read(snapshot)):null,filters('blocklist'),filters('hidden'))
        html=html.replace('</body>','<script defer src="/interactive.js"></script></body>')
      }
      send(200,html,type)
    }catch{send(503)}
  })
  let host
  server.listen(0,'127.0.0.1',()=>{
    host='127.0.0.1:'+server.address().port
    console.log('http://'+host+'/posts/comment-test/')
  })
}
