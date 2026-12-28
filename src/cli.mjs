#!/usr/bin/env node
import {parseArgs} from 'node:util'
import {readFileSync} from 'node:fs'
import {buildComments,insertComments} from './index.mjs'

const {values,positionals}=parseArgs({allowPositionals:true,options:{
  collection:{type:'string'},template:{type:'string'},state:{type:'string'},help:{type:'boolean',short:'h'}
}})
if(values.help||positionals.length!==1){
  console.log('Usage: atproto-comments https://example.org/article/ [--collection org.example.comment] [--template article.html] [--state private-dir]')
  process.exitCode=values.help?0:1
}else{
  const template=values.template?readFileSync(values.template,'utf8'):undefined
  if(template!==undefined)insertComments(template,'')
  const {html,snapshot}=buildComments({subject:positionals[0],collection:values.collection,stateDir:values.state})
  if(snapshot.incomplete)console.error('Incomplete discovery. Check the cached comments and network availability.')
  process.stdout.write(template===undefined?html+'\n':insertComments(template,html))
}
