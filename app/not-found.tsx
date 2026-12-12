import {uiStringsFor} from '@/lib/ui-strings'
import {recipeStyles} from '@/components/native/recipe-styles'
const s=uiStringsFor('en')
export const metadata={title:s.missing,robots:{index:false}}
export default function Missing(){return <html lang="en"><head><style>{recipeStyles}</style></head><body><main className="ss-container"><h1>{s.missing}</h1><a href="/">{s.back}</a></main></body></html>}
