import { PageRenderer } from "./PageRenderer";
import { siteConfig, findRoute } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";
import { notFound } from "next/navigation";
import home from "@/content/home.json";
import pricing from "@/content/pricing.json";
import about from "@/content/about.json";
import terms from "@/content/terms.json";
import privacy from "@/content/privacy.json";
import contact from "@/content/contact.json";
const pages = {
  home,
  pricing,
  about,
  terms,
  privacy,
  contact,
} as unknown as Record<string, PageContent>;
export default function Page({ slug }: { slug: string }) {
  const route = findRoute("/" + slug);
  if (!route || !pages[route.contentKey]) notFound();
  return (
    <PageRenderer
      route={route}
      content={pages[route.contentKey]}
      config={siteConfig}
    />
  );
}
export function pageMeta(slug:string) {
 const route=findRoute('/'+slug);
 if(!route) notFound();
 const {title,description}=pages[route.contentKey];
 return {title:title || route.title,description:description || route.description};
}
