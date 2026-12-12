import { siteConfig } from '@/lib/site-config'
import Page from '@/components/Page'
export const dynamicParams = false
export function generateStaticParams() {
 return siteConfig.routes.filter(r=>r.path!=='/').map(r=>({path:r.path.split('/').filter(Boolean)}))
}
export default async function Inner({params}:{params:Promise<{path:string[]}>}) {
 return <Page slug={(await params).path.join('/')}/>
}
