import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {subject,collection,fixtureRead} from '../examples/basic/fixtures.mjs'

const cwd=mkdtempSync(join(tmpdir(),'comments-consumer-'))
try{
  const [pack]=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',cwd]))
  assert.ok(pack.files.every(({path})=>path.startsWith('src/')||['LICENSE','README.md','package.json'].includes(path)))
  writeFileSync(join(cwd,'package.json'),'{"private":true,"type":"module"}')
  execFileSync('npm',['install','--ignore-scripts','--no-fund','--no-audit','--prefer-offline','./'+pack.filename],{cwd})
  const calls=[]
  const {buildComments}=await import('atproto-comments')
  const args={subject,collection,stateDir:join(cwd,'original')}
  const original=buildComments({...args,read:(host,path,params)=>{
    const response=fixtureRead(host,path,params)
    calls.push(response)
    return response
  }})
  assert.equal(original.snapshot.rows.length,3)
  writeFileSync(join(cwd,'calls.json'),JSON.stringify(calls))
  writeFileSync(join(cwd,'test.mjs'),`
    import {insertComments} from 'atproto-comments'
    import {buildDiscussion} from 'atproto-comments/interop'
    import {writeFileSync} from 'node:fs'
    import responses from './calls.json' with {type:'json'}
    const result=buildDiscussion({subject:${JSON.stringify(subject)},collection:${JSON.stringify(collection)},
      document:'invalid',read:()=>responses.shift()})
    if(result.snapshot.rows.length!==3||Object.values(result.status).some(s=>s!=='unavailable'))throw Error('Missing native thread or source failure')
    writeFileSync('article.html',insertComments('<!-- atproto-comments -->',result.html))
  `)
  execFileSync(process.execPath,['test.mjs'],{cwd})
  assert.match(readFileSync(join(cwd,'article.html'),'utf8'),/Reply to @robin.example.org/)
  console.log('PASS installed tarball, public imports, custom collection and native fallback')
}finally{rmSync(cwd,{recursive:true,force:true})}
