import {siteConfig,absoluteSiteUrl} from '@/lib/site-config'
import home from '@/content/home.json'
export const dynamic='force-static'
export function GET(){
 return new Response(['# '+home.h1,home.description,...siteConfig.routes.map(r=>`- [${r.title}](${absoluteSiteUrl(r.path)})`)].join('\n\n'))
}
