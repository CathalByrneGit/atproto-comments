import {chromium} from 'playwright-core'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
for(const issuer of ['https://bsky.social','https://pds.mozzius.dev','https://eurosky.social']){
 const p=await browser.newPage({})
 await p.route('http://127.0.0.1:8080/**',route=>route.fulfill({path:route.request().url().endsWith('/')?'examples/oauth/index.html':'examples/oauth/bundle.js'}))
 p.on('response',r=>!r.url().includes('assets')&&console.log(r.status(),new URL(r.url()).pathname))
 p.on('requestfailed',r=>console.log(r.failure()))
 p.on('request',r=>{if(r.url().endsWith('/par'))console.log(new URLSearchParams(r.postData()).get('scope'),!!r.headers().dpop)})
 p.on('pageerror',e=>console.log(e.message))
 await p.goto('http://127.0.0.1:8080/')
 await p.getByText("Signed out.").waitFor()
 await p.fill('#account',issuer)
 await p.click('#login')
 await p.waitForTimeout(6500)
 console.log(issuer,await p.locator('body').innerText({timeout:3000}))
 await p.close()
}
await browser.close()
