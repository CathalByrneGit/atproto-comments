import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,readdirSync,cpSync,existsSync,mkdtempSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {moderation} from '../../src/moderation.mjs'
import {validHandle} from '../../src/handle.mjs'
import {collection} from '../../src/render.mjs'
import metadata from '../oauth/oauth-client-metadata.json' with {type:'json'}

// Allow only reviewed external scripts and the trusted static generator's inline
// scripts. Comment bodies have already been escaped by the shared renderer.
function prepareScripts(source,theme,hashes){
  return source.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(tag,attrs,body)=>{
    if(!theme)return ''
    const src=attrs.match(/\bsrc="([^"]+)"/)?.[1]
    if(!src){
      if(/\bsrc\s*=/i.test(attrs))throw Error('Unexpected script tag')
      hashes.add('sha384-'+createHash('sha384').update(body.replace(/\r\n?/g,'\n')).digest('base64'))
      return tag
    }
    const pin=theme[src]??Object.values(theme).find(pin=>pin[0]===src)
    if(!pin||!/^https:\/\/[a-z0-9.-]+\/[\w@./-]+$/.test(pin[0])||!/^sha384-[a-zA-Z0-9+/]{64}$/.test(pin[1]))
      throw Error('Review theme script before enabling sign-in: '+src)
    hashes.add(pin[1])
    return '<script src="'+pin[0]+'" integrity="'+pin[1]+'" crossorigin="anonymous" defer></script>'
  })
}

export async function makeWidget({root,state,origin,providers=['eurosky.social','bsky.social'],loopback=false,theme=null}){
  if(!origin.startsWith('https://')||new URL(origin).origin!==origin||!providers.every(validHandle))throw Error('Invalid origin or provider')
  const hosts=[...new Set(['plc.directory',...providers])]
  const clientId=origin+'/oauth-client-metadata.json'
  const pages=[],redirects=[]
  const rules=moderation(state)
  // Never publish the raw private ledger, approval list, or moderation files.
  const excluded=[...rules.hidden,...rules.blocked].map(value=>createHash('sha256').update(value).digest('hex'))
  const policy={version:1,policy:rules.policy,collection,excluded}
  const connections=[...hosts,'constellation.microcosm.blue','public.api.bsky.app'].map(host=>'https://'+host)
  if(hosts.includes('bsky.social'))connections.push('https://*.host.bsky.network')
  const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' "+connections.join(' ')+"; base-uri 'none'; form-action 'none'"
  for(const name of readdirSync(root,{recursive:true})){
    if(!name.endsWith('.html'))continue
    const path=join(root,name)
    const hashes=new Set()
    const source=readFileSync(path,'utf8')
      .replace(/<!-- widget-policy -->[\s\S]*?<!-- widget-policy-end -->/g,'')
      .replaceAll('<script defer src="/comments.js"></script>','')
      .replaceAll('<script type="module" src="/comments.js"></script>','')
    let html=prepareScripts(source,theme,hashes)
    if(!html.includes('<head>'))throw Error('Missing document head')
    const scripts=[...hashes].map(hash=>"'"+hash+"'").join(' ')
    const pagePolicy=csp.replace("script-src 'self'", "script-src 'self' "+scripts)
    html=html.replace('<head>',()=>'<head><!-- widget-policy --><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+pagePolicy+'"><!-- widget-policy-end -->')
    if(html.includes('id="discussion"')){
      const url=origin+'/'+name.replaceAll('\\','/').replace(/index\.html$/,'')
      if(!html.includes('data-subject="'+url+'"')||!html.includes('data-policy="'+rules.policy+'"'))throw Error('Rebuild with matching policy and origin first')
      if(rules.policy==='open'){
        redirects.push(url)
        html=html.replace('</body>','<script type="module" src="/comments.js"></script></body>')
      }
    }
    pages.push({path,html})
  }
  if(!redirects.length&&rules.policy==='open')throw Error('No matching discussions')
  if(!redirects.length){
    if(theme)for(const {path,html} of pages)writeFileSync(path,html)
    writeFileSync(join(root,'comment-policy.json'),JSON.stringify({...policy,excluded:[]}))
    return null
  }
  const meta={...metadata,client_id:clientId,client_uri:origin+'/',client_name:'AT Protocol comments',redirect_uris:redirects}
  if(meta.scope!=='atproto repo:'+collection+'?action=create')throw Error('Scope mismatch')
  await build({entryPoints:[join(import.meta.dirname,'../litedown/interactive.js')],bundle:true,minify:true,
    format:'esm',splitting:true,outdir:root,entryNames:'comments',chunkNames:'comments-[name]-[hash]',define:{STATIC_WIDGET:JSON.stringify({hosts,clientId,loopback})}})
  for(const {path,html} of pages)writeFileSync(path,html)
  writeFileSync(join(root,'oauth-client-metadata.json'),JSON.stringify(meta))
  writeFileSync(join(root,'comment-policy.json'),JSON.stringify(policy))
  return meta
}
if(import.meta.main){
  const source=resolve(process.argv[2]||'../website/_site')
  const state=resolve(process.argv[3]||'../website/.reader/blog')
  if(!existsSync(join(state,'moderation.json')))throw Error('Missing local decisions')
  const root=mkdtempSync('.reader/widget-')
  cpSync(source,root,{recursive:true})
  const meta=await makeWidget({root,state,origin:new URL(metadata.client_uri).origin})
  console.log('Isolated browser build',root,meta?.redirect_uris.length??0,'posts')
}
