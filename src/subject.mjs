// Treat the canonical URL as a public identifier. Never fetch the article.
export function canonicalSubject(input){
  if(typeof input!=='string'||!input.startsWith('https://')||/[\s"<>\\]/.test(input))
    throw Error('Provide an absolute HTTPS article URL')
  const url=new URL(input)
  if(url.username||url.password)throw Error('Credentials are not allowed in article URLs')
  url.hash=''
  url.search=''
  url.pathname=url.pathname.replace(/\/index\.html$/,'/')
  if(url.href.length>512)throw Error('Article URL exceeds 512 bytes')
  return url.href
}
