"use client";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteEvents } from "../SiteEvents";
import { usePathname } from "next/navigation";
import type { NativeRouteProps } from "../native/registry";
type Props = Pick<NativeRouteProps, "config"> & { currentPath?: string };
export function SiteHeader({ config, currentPath }: Props) {
  const pathname = usePathname();
  const active = (pathname || currentPath || "/").replace(/\/$/, "");
  const links = config.nav.map((n) => (
    <a
      key={n.href}
      href={n.href}
      aria-current={n.href.replace(/\/$/, "") === active ? "page" : undefined}
    >
      {n.label}
    </a>
  ));
  return (
    <header className="mast">
      <SiteEvents />
      <a className="skip" href="#main">
        {uiStringsFor(config.language).skip}
      </a>
      <div className="rail ss-container">
        <a href="/" className="wordmark">
          <img src={config.brandLogo || "/brand/logo.svg"} alt="" />
          {uiStringsFor(config.language).brand}
        </a>
        <nav className="wideNav">{links}</nav>
        <details className="phoneNav">
          <summary>{uiStringsFor(config.language).menu}</summary>
          <nav>{links}</nav>
        </details>
      </div>
    </header>
  );
}
export function SiteFooter({ config }: Props) {
  return (
    <footer>
      <div className="rail ss-container">
        <strong>{uiStringsFor(config.language).brand}</strong>
        {(config.footerGroups ?? []).map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <b>{g.title}</b>
            {g.links.map((n) => (
              <a key={n.href} href={n.href}>
                {n.label}
              </a>
            ))}
          </nav>
        ))}
      </div>
      <p className="rail ss-container">{config.footerNote}</p>
    </footer>
  );
}
