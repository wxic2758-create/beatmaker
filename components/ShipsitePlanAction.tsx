import type { ReactNode } from 'react';
// This release offers only a free action, with no checkout to return from.
export function ShipsitePlanAction({children}:{children:ReactNode}) {
  return <div className="ss-plan-action">{children}</div>;
}
