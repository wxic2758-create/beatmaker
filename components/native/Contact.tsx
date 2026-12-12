import {ContactForm} from './ContactForm';
import {uiStringsFor} from '@/lib/ui-strings';
import type {NativeRouteProps} from './registry';
import {Publication} from './Publication';
export default function Contact(p:NativeRouteProps){return <Publication kind="support" p={p}><ContactForm s={uiStringsFor(p.config.language)}/></Publication>}
