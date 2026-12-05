import Link from "next/link";
import type { ReactNode } from "react";

type Props = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  backLabel?: string;
};

export default function OperationsShell({ eyebrow, title, description, children, backLabel = "Marketplace" }: Props) {
  return (
    <main className="ops-page">
      <div className="ops-shell">
        <header className="ops-topbar">
          <div>
            <span className="ops-eyebrow">{eyebrow}</span>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
          <Link className="ops-back" href="/">← {backLabel}</Link>
        </header>
        {children}
      </div>
    </main>
  );
}
