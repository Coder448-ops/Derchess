"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Home,
  Swords,
  Puzzle,
  BookOpen,
  Activity,
  Compass,
  Trophy,
  Eye,
  Users,
  User,
  Settings,
  Bell,
  Menu,
  X,
  LogOut,
  MessageCircle,
  Zap,
  Languages,
  Check,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useLang, LANGS, type TranslationKey } from "@/lib/i18n/provider";
import { realtime } from "@/lib/realtime/client";
import type { ServerMsg } from "@/realtime/protocol";
import { Handshake } from "lucide-react";

const NAV: Array<{ href: string; labelKey: TranslationKey; icon: typeof Home }> = [
  { href: "/", labelKey: "nav.home", icon: Home },
  { href: "/play", labelKey: "nav.play", icon: Swords },
  { href: "/puzzles", labelKey: "nav.puzzles", icon: Puzzle },
  { href: "/learn", labelKey: "nav.learn", icon: BookOpen },
  { href: "/analysis", labelKey: "nav.analysis", icon: Activity },
  { href: "/openings", labelKey: "nav.openings", icon: Compass },
  { href: "/tournaments", labelKey: "nav.tournaments", icon: Trophy },
  { href: "/watch", labelKey: "nav.watch", icon: Eye },
  { href: "/community", labelKey: "nav.community", icon: Users },
];

const BOTTOM_NAV: Array<{ href: string; labelKey: TranslationKey; icon: typeof Home }> = [
  { href: "/", labelKey: "nav.home", icon: Home },
  { href: "/play", labelKey: "nav.play", icon: Swords },
  { href: "/puzzles", labelKey: "nav.puzzles", icon: Puzzle },
  { href: "/learn", labelKey: "nav.learn", icon: BookOpen },
];

function LanguageSwitcher({ drop = "down" }: { drop?: "up" | "down" }) {
  const { lang, setLang, t } = useLang();
  const [open, setOpen] = useState(false);
  const current = LANGS.find((l) => l.id === lang);
  return (
    <div className="relative">
      {open && (
        <button
          className="fixed inset-0 z-40 cursor-default"
          aria-hidden
          onClick={() => setOpen(false)}
          tabIndex={-1}
        />
      )}
      <button
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-ink-850 border border-ink-700 hover:border-ink-600 transition-colors text-ink-300 hover:text-white ${open ? "border-ink-600" : ""}`}
        aria-label={t("shell.language")}
        title={t("shell.language")}
      >
        <Languages size={16} />
        <span className="text-[11px] font-bold tracking-wide">{current?.flag ?? "EN"}</span>
      </button>
      {open && (
        <div
          className={`absolute right-0 z-50 panel p-1.5 w-[168px] animate-fade-up ${
            drop === "down" ? "top-full mt-2" : "bottom-full mb-2"
          }`}
        >
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-ink-500">
            {t("shell.language")}
          </div>
          {LANGS.map((l) => (
            <button
              key={l.id}
              onClick={() => {
                setLang(l.id);
                setOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors ${
                lang === l.id
                  ? "bg-emerald-brand/12 text-emerald-glow"
                  : "text-ink-300 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <span className="w-6 text-[10px] font-bold text-ink-500">{l.flag}</span>
              <span className="text-left">{l.label}</span>
              {lang === l.id && <Check size={14} className="ml-auto" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const initials = (name || "?").slice(0, 2).toUpperCase();
  return (
    <span
      className="inline-flex items-center justify-center rounded-full font-bold text-ink-950 shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: "linear-gradient(135deg, #34d399, #d4af37)",
      }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, refresh, toast } = useApp();
  const { t } = useLang();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [online, setOnline] = useState<number | null>(null);
  const [incoming, setIncoming] = useState<{
    id: string;
    from: string;
    timeControl: string;
  } | null>(null);

  // close overlays on navigation
  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
    setNotifOpen(false);
  }, [pathname]);

  // ---- live challenge: receive + respond; see our own challenge responses ----
  useEffect(() => {
    const off = realtime.subscribe((msg: ServerMsg) => {
      if (msg.t === "challenge") {
        setIncoming({ id: msg.id, from: msg.from, timeControl: msg.timeControl });
        toast(t("shell.challengeFrom", { name: msg.from, tc: msg.timeControl }), "info");
      }
      if (msg.t === "challengeResponse") {
        if (msg.accepted && msg.gameId) {
          setIncoming(null);
          toast(t("shell.challengeAccepted"), "success");
          router.push(`/game/${msg.gameId}`);
        } else {
          // we sent a challenge and the opponent declined (or it expired)
          toast(t("shell.challengeDeclined"), "info");
        }
      }
    });
    return off;
  }, [toast, t, router]);

  // auto-expire the prompt after the server's 120s challenge window
  useEffect(() => {
    if (!incoming) return;
    const timer = setTimeout(() => setIncoming(null), 120_000);
    return () => clearTimeout(timer);
  }, [incoming]);

  function respondToChallenge(accept: boolean) {
    if (!incoming) return;
    realtime.send({ t: "respondChallenge", challengeId: incoming.id, accept });
    setIncoming(null);
    if (!accept) toast(t("shell.challengeDeclined"), "info");
  }

  // opening the notification panel marks everything read (clears the badge)
  function toggleNotifs() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && user && (user.unreadNotifications ?? 0) > 0) {
      void fetch("/api/notifications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ markRead: true }),
      })
        .then(() => refresh())
        .catch(() => undefined);
    }
  }

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      try {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data));
            if (msg.t === "hello") setOnline(msg.online);
          } catch {
            /* ignore */
          }
        };
        ws.onclose = () => {
          retry = setTimeout(connect, 8000);
        };
      } catch {
        retry = setTimeout(connect, 8000);
      }
    };
    connect();
    return () => {
      clearTimeout(retry);
      ws?.close();
    };
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

  const authPages = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];
  const bare = authPages.some((p) => pathname === p) || pathname.startsWith("/game/");

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await refresh();
    toast(t("shell.signedOut"), "success");
    router.push("/");
  }

  const notifications = (user?.notifications ?? []) as Array<Record<string, unknown>>;

  const sidebar = (
    <nav className="flex flex-col h-full">
      <Link href="/" className="flex items-center gap-2.5 px-5 h-16 shrink-0 border-b border-ink-700">
        <span className="text-emerald-glow">
          <Zap size={22} strokeWidth={2.4} />
        </span>
        <span className="font-display text-xl tracking-wide">
          Der<span className="text-gold-brand">chess</span>
        </span>
      </Link>

      <div className="flex-1 py-3 overflow-y-auto scroll-thin">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 mx-2 px-3 py-2.5 rounded-lg text-[14.5px] transition-colors ${
                active
                  ? "bg-emerald-brand/12 text-emerald-glow font-medium"
                  : "text-ink-500 hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2.4 : 2} />
              {t(item.labelKey)}
            </Link>
          );
        })}
      </div>

      <div className="border-t border-ink-700 p-3">
        {user ? (
          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-white/[0.05] transition-colors text-left"
            >
              <Avatar name={user.displayName || user.username} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium truncate">{user.displayName}</span>
                <span className="block text-xs text-ink-500 truncate">
                  {user.title ? `${user.title} · ` : ""}
                  {user.ratings?.rapid ? `Rapid ${Math.round(user.ratings.rapid.rating)}` : "New player"}
                </span>
              </span>
            </button>
            {menuOpen && (
              <div className="absolute bottom-full left-0 right-0 mb-2 panel p-1.5 z-50 animate-fade-up">
                <Link
                  href={`/profile/${user.username}`}
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-white/[0.06]"
                >
                  <User size={15} /> {t("shell.profile")}
                </Link>
                <Link
                  href="/settings"
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-white/[0.06]"
                >
                  <Settings size={15} /> {t("shell.settings")}
                </Link>
                <div className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-ink-500">
                  <Languages size={15} /> {t("shell.language")}
                  <span className="ml-auto">
                    <LanguageSwitcher drop="up" />
                  </span>
                </div>
                <button
                  onClick={logout}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-red-300 hover:bg-red-500/10"
                >
                  <LogOut size={15} /> {t("shell.logout")}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Link href="/login" className="btn btn-ghost w-full">
              {t("shell.signIn")}
            </Link>
            <Link href="/register" className="btn btn-primary w-full">
              {t("shell.signUp")}
            </Link>
          </div>
        )}
        {online != null && (
          <div className="mt-2 px-2 text-[11px] text-ink-500 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-glow animate-pulse-soft" />
            {t("shell.online", { n: online })}
          </div>
        )}
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[228px] bg-ink-900 border-r border-ink-700 z-40">
        {sidebar}
      </aside>

      {/* Mobile header */}
      <header className="lg:hidden sticky top-0 z-40 bg-ink-900/95 backdrop-blur border-b border-ink-700 h-14 flex items-center px-3 gap-3">
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 -ml-1 rounded-md hover:bg-white/[0.06]"
          aria-label="Open menu"
        >
          <Menu size={22} />
        </button>
        <Link href="/" className="flex items-center gap-2 font-display text-lg">
          Der<span className="text-gold-brand">chess</span>
        </Link>
        <div className="flex-1" />
        <LanguageSwitcher />
        {user && (
          <Link href="/community?tab=messages" className="p-2 relative" aria-label={t("shell.messages")}>
            <MessageCircle size={20} />
            {(user.unreadMessages ?? 0) > 0 && (
              <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-emerald-brand text-[10px] font-bold text-black flex items-center justify-center">
                {user.unreadMessages}
              </span>
            )}
          </Link>
        )}
        <button
          onClick={toggleNotifs}
          className="p-2 relative"
          aria-label={t("shell.notifications")}
        >
          <Bell size={20} />
          {user && (user.unreadNotifications ?? 0) > 0 && (
            <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-gold-brand text-[10px] font-bold text-black flex items-center justify-center">
              {user.unreadNotifications}
            </span>
          )}
        </button>
        {user ? (
          <Link href={`/profile/${user.username}`}>
            <Avatar name={user.username} size={28} />
          </Link>
        ) : (
          <Link href="/login" className="btn btn-sm btn-primary">
            {t("shell.signIn")}
          </Link>
        )}
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[264px] bg-ink-900 border-r border-ink-700 animate-fade-up">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 p-2 rounded-md hover:bg-white/10"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
            {sidebar}
          </div>
        </div>
      )}

      {/* Notifications dropdown (desktop) */}
      {notifOpen && user && (
        <div className="fixed right-4 top-16 z-50 panel w-[320px] max-h-[70vh] overflow-y-auto scroll-thin p-2 animate-fade-up">
          <div className="px-2 py-1.5 text-xs font-semibold text-ink-500 uppercase tracking-wide">
            {t("shell.notifications")}
          </div>
          {notifications.length === 0 && (
            <div className="px-3 py-6 text-sm text-ink-500 text-center">{t("shell.notifEmpty")}</div>
          )}
          {notifications.map((n, i) => (
            <Link
              key={i}
              href={(n.link as string) ?? "#"}
              className="block px-3 py-2.5 rounded-lg hover:bg-white/[0.05] text-sm"
            >
              <div className="font-medium">{n.title as string}</div>
              {n.body ? <div className="text-ink-500 text-xs mt-0.5">{n.body as string}</div> : null}
            </Link>
          ))}
        </div>
      )}

      {/* Incoming challenge prompt */}
      {incoming && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="panel p-5 w-full max-w-sm animate-fade-up text-center">
            <div className="w-11 h-11 mx-auto rounded-full bg-emerald-brand/15 flex items-center justify-center mb-3">
              <Handshake size={22} className="text-emerald-glow" />
            </div>
            <h3 className="font-display text-lg mb-1">{incoming.from}</h3>
            <p className="text-sm text-ink-500 mb-5">
              {t("shell.challengeFrom", { name: incoming.from, tc: incoming.timeControl })}
            </p>
            <div className="flex gap-2">
              <button
                className="btn btn-primary flex-1"
                onClick={() => respondToChallenge(true)}
              >
                {t("shell.challengeAccept")}
              </button>
              <button
                className="btn btn-ghost flex-1"
                onClick={() => respondToChallenge(false)}
              >
                {t("shell.challengeDecline")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop top-right controls */}
      <div className="hidden lg:flex fixed top-4 right-5 z-40 items-center gap-2">
        <LanguageSwitcher />
        <button
          onClick={toggleNotifs}
          className="relative p-2.5 rounded-lg bg-ink-850 border border-ink-700 hover:border-ink-600 transition-colors"
          aria-label={t("shell.notifications")}
        >
          <Bell size={17} />
          {user && (user.unreadNotifications ?? 0) > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-gold-brand text-[10px] font-bold text-black flex items-center justify-center">
              {user.unreadNotifications}
            </span>
          )}
        </button>
        {user && (
          <Link
            href="/community?tab=messages"
            className="relative p-2.5 rounded-lg bg-ink-850 border border-ink-700 hover:border-ink-600 transition-colors"
            aria-label={t("shell.messages")}
          >
            <MessageCircle size={17} />
            {(user.unreadMessages ?? 0) > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-emerald-brand text-[10px] font-bold text-black flex items-center justify-center">
                {user.unreadMessages}
              </span>
            )}
          </Link>
        )}
      </div>

      {/* Main */}
      <main className={`lg:pl-[228px] ${bare ? "" : "pb-20 lg:pb-0"}`}>
        <div className={bare ? "" : "px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] mx-auto"}>
          {loading ? (
            <div className="flex items-center justify-center min-h-[50vh] text-ink-500 text-sm">
              {t("common.loading")}
            </div>
          ) : (
            children
          )}
        </div>
      </main>

      {/* Mobile bottom nav */}
      {!bare && (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-ink-900/95 backdrop-blur border-t border-ink-700 grid grid-cols-5">
          {BOTTOM_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10.5px] ${
                  active ? "text-emerald-glow" : "text-ink-500"
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.4 : 2} />
                {t(item.labelKey)}
              </Link>
            );
          })}
          <button
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10.5px] text-ink-500"
          >
            <Menu size={19} />
            {t("shell.menu")}
          </button>
        </nav>
      )}
    </div>
  );
}
