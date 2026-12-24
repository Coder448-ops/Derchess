"use client";

/**
 * Client-side app state: authenticated user, notifications, presence,
 * and lightweight toasts.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { LangProvider } from "@/lib/i18n/provider";
import { setSoundEnabled } from "@/components/chess/sounds";
import { installStaticApi } from "@/lib/static-mode";

if (process.env.NEXT_PUBLIC_STATIC_MODE === "1") {
  installStaticApi();
}

export interface RatingsMap {
  [category: string]: {
    rating: number;
    rd: number;
    games: number;
    peak: number;
    w: number;
    d: number;
    l: number;
  };
}

export interface MeUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  isAdmin: boolean;
  emailVerified: boolean;
  avatarSeed: string;
  country: string | null;
  title: string | null;
  isCoach: boolean;
  profile?: Record<string, unknown>;
  ratings?: RatingsMap;
  achievements?: Array<{ id: string; name: string; unlockedAt: number }>;
  stats?: { games: number; wins: number };
  unreadMessages?: number;
  unreadNotifications?: number;
  notifications?: Array<Record<string, unknown>>;
  settings?: Record<string, unknown>;
}

interface Toast {
  id: number;
  message: string;
  kind: "info" | "error" | "success";
}

interface Ctx {
  user: MeUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (u: MeUser | null) => void;
  toast: (message: string, kind?: Toast["kind"]) => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
}

const AppCtx = createContext<Ctx>({
  user: null,
  loading: true,
  refresh: async () => {},
  setUser: () => {},
  toast: () => {},
  toasts: [],
  dismissToast: () => {},
});

export function useApp(): Ctx {
  return useContext(AppCtx);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      const json = await res.json();
      setUser(json?.data?.user ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const toast = useCallback((message: string, kind: Toast["kind"] = "info") => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const userLang = (user?.settings?.language as string | undefined) ?? null;
  const staticMode = process.env.NEXT_PUBLIC_STATIC_MODE === "1";

  // board sounds follow the persisted preference
  useEffect(() => {
    const s = user?.settings;
    setSoundEnabled(!(s && (s.sound_enabled === 0 || s.sound_enabled === false)));
  }, [user]);

  return (
    <LangProvider userLang={userLang}>
      <AppCtx.Provider value={{ user, loading, refresh, setUser, toast, toasts, dismissToast }}>
        {staticMode && (
          <div className="fixed bottom-16 lg:bottom-4 left-1/2 -translate-x-1/2 z-[70] panel px-4 py-2.5 text-xs text-ink-300 w-[92vw] max-w-xl text-center shadow-lift">
            <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-brand/15 text-emerald-glow mr-1.5">
              Offline edition
            </span>
            Puzzles, lessons, analysis and openings run in your browser. Online play and accounts
            need the full Derchess server.
          </div>
        )}
        {children}
      </AppCtx.Provider>
    </LangProvider>
  );
}
