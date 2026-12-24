"use client";

/** Small shared UI primitives. */
import Link from "next/link";
import { motion } from "framer-motion";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl text-white">{title}</h1>
        {subtitle && <p className="text-ink-500 mt-1.5 text-[15px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function Card({
  children,
  className = "",
  hover,
}: {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
}) {
  return (
    <div
      className={`panel p-5 ${hover ? "transition-all hover:border-ink-600 hover:shadow-lift" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="panel p-10 text-center">
      {icon && <div className="flex justify-center text-ink-500 mb-3">{icon}</div>}
      <h3 className="font-display text-xl text-white">{title}</h3>
      {body && <p className="text-ink-500 text-sm mt-2 max-w-md mx-auto">{body}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  accent?: "emerald" | "gold";
}) {
  return (
    <div className="panel p-4">
      <div className="text-xs font-semibold uppercase tracking-wider text-ink-500">{label}</div>
      <div
        className={`text-2xl font-semibold mt-1 ${
          accent === "emerald" ? "text-emerald-glow" : accent === "gold" ? "text-gold-light" : "text-white"
        }`}
      >
        {value}
      </div>
      {sub && <div className="text-xs text-ink-500 mt-0.5">{sub}</div>}
    </div>
  );
}

export function Badge({
  children,
  tone = "default",
}: {
  children: React.ReactNode;
  tone?: "default" | "emerald" | "gold" | "red" | "blue";
}) {
  const tones = {
    default: "bg-ink-700 text-ink-500 border-ink-600",
    emerald: "bg-emerald-brand/15 text-emerald-glow border-emerald-brand/40",
    gold: "bg-gold-brand/15 text-gold-light border-gold-brand/40",
    red: "bg-red-500/15 text-red-300 border-red-500/40",
    blue: "bg-sky-500/15 text-sky-300 border-sky-500/40",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 border rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
  className,
}: {
  tabs: Array<{ id: string; label: string }>;
  active: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={`flex gap-2 flex-wrap ${className ?? ""}`}>
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`btn btn-sm btn-ghost ${active === t.id ? "tab-active" : ""}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="panel w-full max-w-lg max-h-[90vh] overflow-y-auto scroll-thin p-6 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-xl">{title}</h2>
          <button
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 text-ink-500"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function FadeIn({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
    >
      {children}
    </motion.div>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <div className="text-red-300 text-sm bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">{children}</div>;
}

export function Avatar({
  name,
  size = 40,
}: {
  name: string;
  size?: number;
}) {
  const initials = (name || "?").slice(0, 2).toUpperCase();
  return (
    <span
      className="inline-flex items-center justify-center rounded-full font-bold text-ink-950 shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.36),
        background: "linear-gradient(135deg, #34d399, #d4af37)",
      }}
    >
      {initials}
    </span>
  );
}

export function RatingChip({ rating, change }: { rating: number; change?: number | null }) {
  return (
    <span className="text-sm">
      <span className="text-ink-500">{Math.round(rating)}</span>
      {change != null && change !== 0 && (
        <span className={`ml-1 text-xs ${change > 0 ? "rating-up" : "rating-down"}`}>
          {change > 0 ? "+" : ""}
          {change}
        </span>
      )}
    </span>
  );
}

export { Link };
