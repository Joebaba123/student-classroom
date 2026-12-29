"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** A link in the top bar that shows when you're on its page. */
export function NavLink({ href, also, children }: { href: string; also?: string; children: ReactNode }) {
  const path = usePathname();
  const here = path.startsWith(href) || (!!also && path.startsWith(also));
  return <Link href={href} aria-current={here ? "page" : undefined}>{children}</Link>;
}
