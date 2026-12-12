import { siteConfig } from '@/lib/site-config'
import Page, {pageMeta} from '@/components/Page'
export const dynamicParams = false
export function generateStaticParams() {
 return siteConfig.routes.filter(r=>r.path!=='/').map(r=>({path:r.path.split('/').filter(Boolean)}))
}
export default async function Inner({params}:{params:Promise<{path:string[]}>}) {
 return <Page slug={(await params).path.join('/')}/>
}
export async function generateMetadata({params}:{params:Promise<{path:string[]}>}) {
 return pageMeta((await params).path.join('/'))
}
