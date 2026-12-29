// Install directly into a clean, released site. Never fetch comments during the build.
import {integrate} from '../litedown/integrate.mjs'
import {readFileSync} from 'node:fs'
import {makeWidget} from './build.mjs'

const [root,state,origin,pins]=process.argv.slice(2)
if(!root||!state||!origin)throw Error('Expected output directory, private state and HTTPS origin')
const theme=pins?JSON.parse(readFileSync(pins,'utf8')):null
await integrate({site:origin+'/',posts:'posts',output:root,state,mode:'browser'})
const client=await makeWidget({root,state,origin,theme})
console.log(client?'Live comments enabled on '+client.redirect_uris.length+' posts':'Live comments disabled by moderation policy')
