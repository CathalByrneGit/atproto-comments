import {build} from 'esbuild'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import base from '../oauth/oauth-client-metadata.json' with {type:'json'}
import schema from '../../src/comment.json' with {type:'json'}

export async function stage(dir,origin='https://cathalbyrnegit.github.io'){
  const url=origin+'/atproto-comments/'
  const metadata={...base,client_id:url+'oauth-client-metadata.json',client_uri:url,
    client_name:'AT Protocol comments · OAuth staging',redirect_uris:[url+'oauth/']}
  if(metadata.scope!=='atproto repo:'+schema.id+'?action=create')throw Error('Incorrect scope')
  const bundle=await build({entryPoints:['examples/staging/staging.js'],bundle:true,minify:true,write:false,
    define:{STAGING_METADATA:JSON.stringify(metadata)}})
  const html=readFileSync('examples/staging/staging.html','utf8')
  const files=new Map([['index.html',html],['oauth/index.html',html],
    ['oauth-client-metadata.json',JSON.stringify(metadata,null,2)+'\n'],
    ['staging.js',bundle.outputFiles[0].text],['.nojekyll','\n']])
  mkdirSync(join(dir,'oauth'),{recursive:true})
  for(const [name,body] of files)writeFileSync(join(dir,name),body)
  return metadata
}
if(import.meta.main)await stage('.reader/staging')
