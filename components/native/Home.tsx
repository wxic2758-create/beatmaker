import { Fragment } from "react";
import { renderCopy } from "./copy";
import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Sequencer } from "./Sequencer";
import { uiStringsFor } from "@/lib/ui-strings";
import { Container, Faq } from "../Layout";
export default function Home(p: NativeRouteProps) {
  const { content, config } = p;
  return (
    <>
      <SiteHeader {...p} />
      <main id="main" className="studio">
        <Container>
          <h1>{content.h1}</h1>
          {content.sections?.map((section) =>
            section.id === "tool" ? (
              <div key={section.id}>
                <Sequencer
                  title={section.title}
                  s={uiStringsFor(config.language)}
                />
                <p className="lead">{renderCopy(content.heroText)}</p>
              </div>
            ) : (
              <Fragment key={section.id}>
                {section.id === "close" && !!content.faq?.length && (
                  <Faq
                    className="section reading"
                    items={content.faq.map((item) => ({
                      ...item,
                      answer: renderCopy(item.answer),
                    }))}
                  />
                )}
                <section className="section reading" id={section.id}>
                  <h2>{section.title}</h2>
                  <p>{renderCopy(section.body)}</p>
                  {[...(section.steps ?? []), ...(section.items ?? [])].map(
                    (i) => (
                      <div key={i.title}>
                        <h3>{i.title}</h3>
                        <p>{renderCopy(i.body)}</p>
                      </div>
                    ),
                  )}
                  {section.id === "close" && (
                    <a href="#tool">{uiStringsFor(config.language).play}</a>
                  )}
                </section>
              </Fragment>
            ),
          )}
        </Container>
      </main>
      <SiteFooter {...p} />
    </>
  );
}
