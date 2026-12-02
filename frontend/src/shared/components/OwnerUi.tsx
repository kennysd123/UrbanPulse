import type { MouseEvent, ReactNode } from "react";

export type Navigate = (to: string, notice?: string) => void;

export function OwnerLink({ to, navigate, children, className, active }: {
  to: string; navigate: Navigate; children: ReactNode; className?: string; active?: boolean;
}) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    navigate(to);
  }
  return <a href={to} onClick={follow} className={className} aria-current={active ? "page" : undefined}>{children}</a>;
}

export function OwnerHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="owner-heading"><h1>{title}</h1>{children && <p>{children}</p>}</header>;
}
