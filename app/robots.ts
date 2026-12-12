import {absoluteSiteUrl,isPreviewDeployment} from '@/lib/site-config'
export const dynamic='force-static'
export default function robots(){
 return {rules:{userAgent:'*',disallow:isPreviewDeployment()?'/':'/api/'},sitemap:absoluteSiteUrl('/sitemap.xml')}
}
