import {moderation} from '../../src/moderation.mjs'
import {discussion} from '../../src/interop/discussion.mjs'
import {fixture} from './fixture.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'

const dir='.reader/interop'
mkdirSync(dir,{recursive:true})
const html=discussion(fixture(moderation(dir)))
writeFileSync(dir+'/index.html',`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Discussion preview</title>
<style>body{color-scheme:light dark;background:Canvas;color:CanvasText;max-width:42rem;margin:auto;padding:1rem;font:1rem/1.5 system-ui;overflow-wrap:anywhere}header{font-weight:600;font-size:.9rem}article{border-top:1px solid #888;padding-top:1rem}p{white-space:pre-wrap}</style>
<h1>Discussion preview</h1><p>Fictional comments · Read only</p>${html}</html>`)
console.log(dir+'/index.html')
