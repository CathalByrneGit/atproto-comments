import {stage} from '../examples/staging/build-staging.mjs'
// Local TLS only. No changes to the machine's certificate store or DNS.
import {createServer,get} from 'node:https'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {once} from 'node:events'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import meta from '../examples/oauth/oauth-client-metadata.json' with {type:'json'}
import {exercise} from './oauth-check.mjs'

const origin='https://comments.test'
const source=new URL(meta.client_id).origin
const client=JSON.parse(JSON.stringify(meta).replaceAll(source,origin))
assert.equal(client.client_id,origin+'/oauth-client-metadata.json')
assert.deepEqual(client.redirect_uris,[origin+'/oauth/'])
const localTool=resolve('.reader/tools/usr/bin/certutil')
const certutil=existsSync(localTool)?localTool:'certutil'
const home=mkdtempSync(join(tmpdir(),'comments-tls-'))
const read=name=>readFileSync(join(home,name))
function run(tool,...args){
  execFileSync(tool,args,{cwd:home,env:{...process.env,HOME:home},stdio:['ignore','ignore','pipe']})
}
let server,browser
try{
  run('openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=Temporary comments test CA',
      '-addext','basicConstraints=critical,CA:TRUE','-keyout','ca.key','-out','ca.crt')
  run('openssl','req','-newkey','rsa:2048','-nodes','-subj','/CN=comments.test','-keyout','server.key','-out','server.csr')
  writeFileSync(join(home,'ext'),'subjectAltName=DNS:comments.test\nbasicConstraints=critical,CA:FALSE\nextendedKeyUsage=serverAuth\n')
  run('openssl','x509','-req','-in','server.csr','-CA','ca.crt','-CAkey','ca.key','-CAcreateserial','-days','1','-extfile','ext','-out','server.crt')
  for(const db of ['.pki/nssdb','.local/share/pki/nssdb']){
    mkdirSync(join(home,db),{recursive:true})
    run(certutil,'-N','-d','sql:'+db,'--empty-password')
    run(certutil,'-A','-d','sql:'+db,'-n','Temporary comments CA','-t','C,,','-i','ca.crt')
  }
  const output=await build({entryPoints:['examples/oauth/app.js'],bundle:true,write:false,plugins:[{
    name:'isolated-client',setup(b){
      b.onLoad({filter:/oauth-client-metadata\.json$/},()=>({contents:JSON.stringify(client),loader:'json'}))
    }
  }]})
  const html=readFileSync('examples/oauth/index.html','utf8').replace('src="./bundle.js"','src="/bundle.js"')
  const files=new Map([['/',['text/html',html]],['/oauth/',['text/html',html]],
    ['/oauth-client-metadata.json',['application/json',JSON.stringify(client)]],
    ['/bundle.js',['application/javascript',output.outputFiles[0].contents]]])
  const observed=new Set()
  server=createServer({key:read('server.key'),cert:read('server.crt')},(req,res)=>{
    const file=files.get(req.url)
    if(!file||req.headers.host!=='comments.test'||req.method!=='GET'){
      res.writeHead(404).end()
      return
    }
    observed.add(req.url)
    res.writeHead(200,{'content-type':file[0]+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'})
    res.end(file[1])
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  // Mirror the provider's independent, unauthenticated metadata retrieval.
  const response=await new Promise((resolve,reject)=>{
    get({hostname:'127.0.0.1',port:server.address().port,servername:'comments.test',
      ca:read('ca.crt'),headers:{Host:'comments.test'},path:new URL(client.client_id).pathname,
      agent:false,timeout:5000},resolve).on('error',reject)
  })
  assert.equal(response.statusCode,200)
  assert.match(response.headers['content-type'],/^application\/json/)
  let json=''
  for await(const chunk of response)json+=chunk
  assert.deepEqual(JSON.parse(json),client)
  observed.clear()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
    env:{...process.env,HOME:home,XDG_DATA_HOME:join(home,'.local/share'),XDG_CONFIG_HOME:join(home,'.config')},
    args:['--host-resolver-rules=MAP comments.test 127.0.0.1:'+server.address().port]})
  await exercise(browser,client,true)
  assert.deepEqual(observed,new Set(files.keys()))
  const staging=await stage(join(home,'site'),origin)
  files.clear()
  observed.clear()
  for(const [name,type] of [['index.html','text/html'],['oauth/index.html','text/html'],['staging.js','application/javascript'],['oauth-client-metadata.json','application/json']]){
    files.set('/atproto-comments/'+name.replace('index.html',''),[type,read('site/'+name)])
  }
  await exercise(browser,staging,true,true)
  assert.deepEqual(observed,new Set(files.keys()))
  console.log('PASS local HTTPS with certificate validation, client metadata and /oauth/ callback')
}finally{
  await browser?.close()
  server?.close()
  rmSync(home,{recursive:true,force:true})
}
