import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {buildComments,insertComments} from 'atproto-comments'
import {subject,collection,fixtureRead} from './fixtures.mjs'

const template=readFileSync(new URL('./article.html',import.meta.url),'utf8')
const result=buildComments({subject,collection,stateDir:'.reader/demo',read:fixtureRead})
if(result.snapshot.incomplete)throw Error('Unexpected fixture lookup failure')
const output=resolve('.reader/demo/index.html')
writeFileSync(output,insertComments(template,result.html))
console.log('Offline example ·',result.snapshot.rows.length,'sample comments')
console.log(pathToFileURL(output).href)
