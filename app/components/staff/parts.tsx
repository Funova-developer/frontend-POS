"use client";

import type { CSSProperties, ReactNode } from "react";

/** A card with an icon tile, a title, one line of help and an optional action on the right. */
export function SpCard({ icon, title, description, action, tone, children, className = "" }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode; tone?: "good" | "warn" | "bad" | "info"; children: ReactNode; className?: string }) {
  return (
    <section className={`sp-card2 ${tone ? `is-${tone}` : ""} ${className}`}>
      <header className="sp-card2-head">
        {icon && <span className="sp-tile" aria-hidden="true">{icon}</span>}
        <div className="sp-card2-title">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action && <div className="sp-card2-action">{action}</div>}
      </header>
      {children}
    </section>
  );
}

/** A small number card. `color` is any CSS colour; the tile, border and number pick it up. */
export function SpStat({ icon, label, value, sub, color }: { icon: ReactNode; label: string; value: ReactNode; sub?: string; color?: string }) {
  return (
    <div className="sp-stat" style={color ? ({ "--k": color } as CSSProperties) : undefined}>
      <span className="sp-stat-ico" aria-hidden="true">{icon}</span>
      <div>
        <span className="sp-stat-n">{value}</span>
        <span className="sp-stat-l">{label}</span>
        {sub && <span className="sp-stat-s">{sub}</span>}
      </div>
    </div>
  );
}

/** One line of a settings card: icon, what it is, what state it is in, and the buttons. */
export function SpRow({ icon, title, text, state, tone, children }: { icon?: ReactNode; title: string; text: string; state?: ReactNode; tone?: "good" | "warn" | "bad" | "off"; children?: ReactNode }) {
  return (
    <div className={`sp-setrow ${tone ? `is-${tone}` : ""}`}>
      {icon && <span className="sp-setrow-ico" aria-hidden="true">{icon}</span>}
      <div className="sp-setrow-text">
        <div className="sp-setrow-title">{title}{state}</div>
        <div className="sp-setrow-sub">{text}</div>
      </div>
      {children && <div className="sp-setrow-act">{children}</div>}
    </div>
  );
}

export function SpEmpty({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="sp-empty">
      <span className="sp-empty-ico" aria-hidden="true">{icon}</span>
      <strong>{title}</strong>
      {text && <span>{text}</span>}
      {children}
    </div>
  );
}

export function SpLoading({ text = "Loading..." }: { text?: string }) {
  return <div className="sp-loading" role="status"><i /><i /><i /><span className="visually-hidden">{text}</span></div>;
}
