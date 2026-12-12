import { renderCopy } from './copy';
import type { NativeRouteProps } from './registry';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { Container, Faq, Plans, PlanCard } from '../Layout';
import type { ReactNode } from 'react';

export function Publication({p, children, kind}:{p:NativeRouteProps; children?:ReactNode; kind:'guide'|'credits'|'support'|'rates'}) {
 const c=p.content;
 const cta=c.ctas[0];
 return <><SiteHeader {...p}/><main id="main" className={`publication ${kind}`}><Container>
  <header className="mast"><h1>{c.h1}</h1><p>{renderCopy(c.heroText)}</p></header>
  <div className="pubLayout">
   {children}
   {kind==='guide' && <aside><ul>{c.sections.map(s=><li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}</ul></aside>}
   <div className="chapters">
    {c.sections.map(s=><section key={s.id} id={s.id} className="chapter">
     <h2>{s.title}</h2><p>{renderCopy(s.body)}</p>
     {s.id==='plans'?<Plans>{s.items?.map((item,i)=>{
       const [price,...rest]=item.body.split('. ');
       return <PlanCard key={item.title} name={item.title} price={price} featured={i===0} terms={rest.join('. ')} action={i===0&&cta?<a className="go" href={cta.href}>{cta.label}</a>:undefined}/>;
     })}</Plans>:s.items?.map(x=><div className="subtopic" key={x.title}><h3>{x.title}</h3><p>{renderCopy(x.body)}</p></div>)}
     {s.table&&<div className="ss-scroll"><table><thead><tr>{s.table.columns.map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead><tbody>{s.table.rows.map(r=><tr key={r.cells[0]}>{r.cells.map((x,i)=>i===0?<th scope="row" key={i}>{x}</th>:<td key={i}>{x}</td>)}</tr>)}</tbody></table></div>}
    </section>)}
    {c.faq?.length?<Faq items={c.faq.map(f=>({...f,answer:renderCopy(f.answer)}))}/>:null}
   </div>
  </div>
 </Container></main><SiteFooter {...p}/></>;
}
