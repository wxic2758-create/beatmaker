import {renderCopy} from './copy';
import type {NativeRouteProps} from './registry';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {Container} from '../Layout';
import type {ReactNode} from 'react';
export function Publication({p,children}:{p:NativeRouteProps;children?:ReactNode}){const c=p.content;return <><SiteHeader {...p}/><main id="main"><Container><h1>{c.h1}</h1><p className="lead">{renderCopy(c.heroText)}</p>{children}{c.sections.map(s=><section className="reading section" id={s.id} key={s.id}><h2>{s.title}</h2><p>{renderCopy(s.body)}</p>{[...(s.items??[]),...(s.steps??[])].map(x=><div key={x.title}><h3>{x.title}</h3><p>{renderCopy(x.body)}</p></div>)}{s.table&&<div className="tableScroll"><table><thead><tr>{s.table.columns.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{s.table.rows.map(r=><tr key={r.cells[0]}>{r.cells.map((x,i)=><td key={i}>{x}</td>)}</tr>)}</tbody></table></div>}</section>)}{c.faq?.map(f=><details className="reading" key={f.question}><summary>{f.question}</summary><p>{renderCopy(f.answer)}</p></details>)}<a href="/">{p.config.nav[0].label}</a></Container></main><SiteFooter {...p}/></>}
