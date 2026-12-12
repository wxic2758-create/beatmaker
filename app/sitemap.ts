import {siteConfig, absoluteSiteUrl} from '@/lib/site-config'
export const dynamic='force-static'
export default function sitemap(){
 return siteConfig.routes.filter(r=>r.index).map(r=>({url:absoluteSiteUrl(r.canonical || r.path)}))
}
