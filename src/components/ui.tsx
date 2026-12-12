import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-medium transition-opacity disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const variants = {
  primary: "bg-accent text-on-accent hover:opacity-90",
  secondary: "border border-line bg-surface text-ink hover:bg-bg",
  ghost: "text-ink underline-offset-4 hover:underline",
};
type Variant = keyof typeof variants;

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[14px] border border-line bg-surface p-5 ${className}`}>{children}</section>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[15px] font-medium">{label}</span>
      {children}
      {hint && <span className="block text-[13px] text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "block w-full min-h-11 rounded-lg border border-line bg-surface px-3 text-[17px] text-ink placeholder:text-muted focus:outline-2 focus:outline-accent";

export function PageTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mt-6 mb-6 space-y-2">
      {eyebrow && <p className="text-[13px] uppercase tracking-[0.12em] text-muted">{eyebrow}</p>}
      <h1 className="font-display text-[34px] leading-tight tracking-tight">{title}</h1>
      {children && <div className="text-[17px] text-muted">{children}</div>}
    </div>
  );
}

export function ErrorNote({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-signal/40 px-3 py-2 text-[15px] text-signal">
      {message}
    </p>
  );
}

/** Four seats: filled ones show initials, empty ones are outlined. */
export function Seats({ names, spots }: { names: string[]; spots: number }) {
  return (
    <ul className="flex gap-2" aria-label={`${names.length} of ${spots} confirmed`}>
      {Array.from({ length: spots }).map((_, i) => {
        const name = names[i];
        return (
          <li
            key={i}
            className={`flex h-11 w-11 items-center justify-center rounded-full text-[13px] font-semibold ${
              name ? "seat-fill bg-accent text-on-accent" : "border-2 border-dashed border-line text-muted"
            }`}
            title={name ?? "Open spot"}
          >
            {name ? initials(name) : ""}
          </li>
        );
      })}
    </ul>
  );
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}
