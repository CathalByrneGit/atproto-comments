// A file-only host. All comment discovery, sign-in and publication happen in Chrome.
import {createServer} from 'node:http'
import {existsSync,readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,mkdtempSync} from 'node:fs'
import {extname,join,resolve,sep} from 'node:path'
import {makeWidget} from './build.mjs'
import {inject} from '../litedown/integrate.mjs'
import post from '../oauth/subject.json' with {type:'json'}

const source=resolve(process.argv[2]||'../website/_site')
const state=resolve(process.argv[3]||'../website/.reader/blog')
if(!existsSync(join(state,'moderation.json')))throw Error('Build the staged blog and moderation state first')
const root=mkdtempSync('.reader/loopback-')
const {origin,pathname}=new URL(post.subject)
const publicFile=name=>/^(?:[\w-]+\.html|assets\/style\.css|tags\/[\w-]+\.html|posts\/(?:[\w-]+\/)?index\.html|posts\/[\w-]+\/index__files\/[\w.-]+\.png)$/.test(name)
for(const name of readdirSync(source,{recursive:true})){
  if(publicFile(name.split(sep).join('/')))cpSync(join(source,name),join(root,name))
}
// Begin with zero stored records. Seeing the trial comment proves the live read worked.
const article=readdirSync(join(root,'posts'),{withFileTypes:true}).find(entry=>entry.isDirectory())
const template=readFileSync(join(root,'posts',article.name,'index.html'),'utf8')
const header=template.slice(0,template.indexOf('<body>')).replace(/<title>.*?<\/title>/,'<title>Live comments test</title>')
const shell=header+'<body><main><h1>Live comments test</h1><p>This page starts empty. It fetches the existing trial comment in your browser. <a href="/">Browse the local blog</a></p></main><footer><a href="/privacy.html">Privacy</a></footer></body></html>'
mkdirSync(join(root,pathname),{recursive:true})
writeFileSync(join(root,pathname,'index.html'),inject(shell,post.subject,null,new Set(),new Set()))
await makeWidget({root,state,origin,loopback:true})
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png'}
const files=new Map()
for(const name of readdirSync(root,{recursive:true})){
  const url='/'+name.split(sep).join('/')
  if(!types[extname(name)])continue
  files.set(url,name)
  if(url.endsWith('/index.html'))files.set(url.slice(0,-10),name)
}
let host
const server=createServer((req,res)=>{
  const name=files.get(req.url.split('?')[0])
  if(req.method!=='GET'||req.headers.host!==host||!name)return res.writeHead(404).end()
  res.writeHead(200,{'content-type':types[extname(name)],'cache-control':'no-store','referrer-policy':'no-referrer',
    'x-frame-options':'DENY','x-content-type-options':'nosniff'})
  res.end(readFileSync(join(root,name)))
})
server.listen(0,'127.0.0.1',()=>{
  host='127.0.0.1:'+server.address().port
  console.log('http://'+host+pathname)
})
