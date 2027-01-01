// Safety checks for the anonymous HTTPS helper, using a throwaway local TLS server.
import assert from 'node:assert/strict'
import {createServer} from 'node:https'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {allowed,get,publicAddress} from '../src/public-read.mjs'

for(const a of ['127.0.0.1','10.1.2.3','169.254.169.254','192.168.0.1','172.16.0.1','100.64.0.1','0.0.0.0','224.0.0.1','::1','fe80::1','fc00::1','::ffff:8.8.8.8','64:ff9b::808:808','2002::1','2001::1','not-an-ip'])
  assert.equal(publicAddress(a),false,a)
for(const a of ['8.8.8.8','1.1.1.1','2606:4700:4700::1111'])assert.equal(publicAddress(a),true,a)

assert.equal(allowed(false,'plc.directory','/did:plc:'+'a'.repeat(24)),true)
assert.equal(allowed(false,'plc.directory','/did:plc:short'),false)
assert.equal(allowed(false,'example.com','/xrpc/com.atproto.repo.listRecords'),false)
assert.equal(allowed(true,'example.com','/xrpc/com.atproto.repo.listRecords'),true)
assert.equal(allowed(false,'example.com','/.well-known/atproto-did'),true)
assert.equal(allowed(false,'127.0.0.1','/.well-known/atproto-did'),false)
assert.equal(allowed(false,'localhost','/.well-known/atproto-did'),false)
assert.equal(allowed(false,'a.b'.repeat(90),'/.well-known/did.json'),false)

const dir=mkdtempSync(join(tmpdir(),'public-read-'))
try{
  const run=(...a)=>execFileSync('openssl',a,{cwd:dir,stdio:['ignore','ignore','pipe']})
  run('req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=reader.test','-addext','subjectAltName=DNS:reader.test','-keyout','k.pem','-out','c.pem')
  const cert=readFileSync(join(dir,'c.pem'))
  const big='x'.repeat(70000)
  const server=createServer({key:readFileSync(join(dir,'k.pem')),cert},(req,res)=>{
    const routes={
      '/.well-known/did.json':()=>{res.setHeader('content-type','application/json');res.end('{"id":"did:web:reader.test"}')},
      '/.well-known/atproto-did':()=>res.end('did:plc:abc\n'),
      '/.well-known/oauth-protected-resource':()=>{res.statusCode=302;res.setHeader('location','https://127.0.0.1/');res.end()},
      '/.well-known/oauth-authorization-server':()=>{res.setHeader('content-encoding','gzip');res.end('{}')},
      '/xrpc/com.atproto.repo.getRecord':()=>{res.end(JSON.stringify({big}))}
    }
    routes[req.url.split('?')[0]]()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const port=server.address().port
  // The server is on loopback, so the connection target is swapped after the public-address check.
  const local={port,connectTo:'127.0.0.1',resolve:async()=>[{address:'8.8.8.8',family:4}],tls:{ca:cert}}
  const ask=path=>get({host:'reader.test',path},local)
  assert.deepEqual(await ask('/.well-known/did.json'),[200,{id:'did:web:reader.test'}])
  assert.deepEqual(await ask('/.well-known/atproto-did'),[200,{did:'did:plc:abc'}])
  await assert.rejects(ask('/.well-known/oauth-protected-resource'),/Refused response/)
  await assert.rejects(ask('/.well-known/oauth-authorization-server'),/Refused response/)
  await assert.rejects(ask('/xrpc/com.atproto.repo.getRecord'),/Too large/)
  await assert.rejects(get({host:'reader.test',path:'/.well-known/did.json'},{resolve:async()=>[{address:'8.8.8.8',family:4},{address:'10.0.0.1',family:4}]}),/Refused address/)
  await assert.rejects(get({host:'reader.test',path:'/.well-known/did.json'},{resolve:async()=>[{address:'127.0.0.1',family:4}]}),/Refused address/)
  await assert.rejects(get({host:'reader.test',path:'/elsewhere'},local),/Refused/)
  server.close()
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('PASS address, path, redirect, encoding and size checks for the Node public read helper')
