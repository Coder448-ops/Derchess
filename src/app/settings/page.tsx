"use client";

/**
 * Settings: profile fields, board/piece/sound preferences (persisted server-side).
 */
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers";
import { useLang, LANGS } from "@/lib/i18n/provider";
import { PageHeader, Card, Badge, ErrorText } from "@/components/ui";
import { Save, Shield, User, Palette, Volume2, MapPin, Languages } from "lucide-react";

const BOARD_THEMES = [
  { id: "emerald", name: "Emerald", light: "#e6edea", dark: "#3f7c66" },
  { id: "midnight", name: "Midnight", light: "#c9d2de", dark: "#4a5a72" },
  { id: "tournament", name: "Tournament", light: "#f0e6d2", dark: "#b58863" },
  { id: "ice", name: "Ice", light: "#e3eef7", dark: "#6a93b8" },
];

const PIECE_SETS = [
  { id: "classic", name: "Classic" },
  { id: "neo", name: "Neo" },
  { id: "modern", name: "Modern" },
];

export default function SettingsPage() {
  const { user, refresh, toast } = useApp();
  const { lang, setLang, t } = useLang();
  const [displayName, setDisplayName] = useState("");
  const [country, setCountry] = useState("");
  const [boardTheme, setBoardTheme] = useState("emerald");
  const [pieceSet, setPieceSet] = useState("classic");
  const [sound, setSound] = useState(true);
  const [coordinates, setCoordinates] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName ?? "");
    setCountry(user.country ?? "");
    const s = user.settings ?? {};
    setBoardTheme((s.board_theme as string) ?? "emerald");
    setPieceSet((s.piece_set as string) ?? "classic");
    setSound(s.sound_enabled !== false && s.sound_enabled !== 0);
    setCoordinates(s.coordinates !== false && s.coordinates !== 0);
  }, [user]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          country: country.trim() || null,
          settings: {
            ...(user?.settings ?? {}),
            board_theme: boardTheme,
            piece_set: pieceSet,
            sound_enabled: sound,
            coordinates,
          },
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Could not save settings.");
        return;
      }
      await refresh();
      toast(t("settings.saved"), "success");
    } catch {
      setError("Could not save settings.");
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <Card className="text-center py-12 max-w-md mx-auto mt-10">
        <h1 className="font-display text-2xl mb-2">{t("settings.title")}</h1>
        <p className="text-ink-500 text-sm mb-5">{t("settings.notSignedIn")}</p>
        <a href="/login?next=/settings" className="btn btn-primary">
          {t("settings.signIn")}
        </a>
        <div className="mt-5 flex justify-center">
          <div className="flex gap-2">
            {LANGS.map((l) => (
              <button
                key={l.id}
                onClick={() => setLang(l.id)}
                className={`btn btn-sm ${lang === l.id ? "btn-primary" : "btn-ghost"}`}
              >
                {l.flag} · {l.label}
              </button>
            ))}
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />

      <form onSubmit={save} className="flex flex-col gap-5">
        <Card>
          <h2 className="font-display text-lg flex items-center gap-2 mb-4">
            <User size={16} className="text-emerald-glow" /> {t("settings.profile")}
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">{t("settings.username")}</label>
              <input className="input opacity-70" value={user.username} disabled />
            </div>
            <div>
              <label className="label">{t("settings.email")}</label>
              <input
                className="input opacity-70"
                value={(user as { email?: string }).email ?? "—"}
                disabled
              />
            </div>
            <div>
              <label className="label">{t("settings.displayName")}</label>
              <input
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                placeholder={t("settings.displayNameHint")}
              />
            </div>
            <div>
              <label className="label">
                <MapPin size={11} className="inline mr-1" />
                {t("settings.country")}
              </label>
              <input
                className="input"
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase())}
                maxLength={2}
                placeholder={t("settings.countryPlaceholder")}
              />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-ink-500">
            <Shield size={13} className="text-emerald-glow shrink-0" />
            {t("settings.ratingNote")}
            {user.isCoach && <Badge tone="gold">Coach account</Badge>}
          </div>
        </Card>

        <Card>
          <h2 className="font-display text-lg flex items-center gap-2 mb-4">
            <Palette size={16} className="text-gold-light" /> {t("settings.board")}
          </h2>

          <div className="label mb-2">{t("settings.boardTheme")}</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
            {BOARD_THEMES.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => setBoardTheme(t.id)}
                className={`rounded-xl border overflow-hidden transition-colors ${
                  boardTheme === t.id ? "border-emerald-brand" : "border-ink-700 hover:border-ink-600"
                }`}
              >
                <div className="grid grid-cols-4 h-12">
                  {Array.from({ length: 16 }).map((_, i) => {
                    const row = Math.floor(i / 4);
                    const col = i % 4;
                    const isLight = (row + col) % 2 === 0;
                    return (
                      <div
                        key={i}
                        style={{ background: isLight ? t.light : t.dark }}
                        className="h-full"
                      />
                    );
                  })}
                </div>
                <div className="text-xs py-1.5 text-center bg-ink-850 text-ink-300">{t.name}</div>
              </button>
            ))}
          </div>

          <div className="label mb-2">{t("settings.pieceSet")}</div>
          <div className="flex gap-2 mb-5">
            {PIECE_SETS.map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => setPieceSet(s.id)}
                className={`btn btn-sm ${pieceSet === s.id ? "btn-primary" : "btn-ghost"}`}
              >
                {s.name}
              </button>
            ))}
          </div>

          <div className="label mb-2 flex items-center gap-1.5">
            <Volume2 size={12} /> {t("settings.sounds")}
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm text-ink-300 cursor-pointer">
              <input
                type="checkbox"
                checked={sound}
                onChange={(e) => setSound(e.target.checked)}
                className="accent-emerald-brand w-4 h-4"
              />
              {t("settings.moveSounds")}
            </label>
            <label className="flex items-center gap-2 text-sm text-ink-300 cursor-pointer">
              <input
                type="checkbox"
                checked={coordinates}
                onChange={(e) => setCoordinates(e.target.checked)}
                className="accent-emerald-brand w-4 h-4"
              />
              {t("settings.coordinates")}
            </label>
          </div>

          <div className="label mb-2 mt-5 flex items-center gap-1.5">
            <Languages size={12} /> {t("settings.language")}
          </div>
          <div className="flex flex-wrap gap-2">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLang(l.id)}
                className={`btn btn-sm ${lang === l.id ? "btn-primary" : "btn-ghost"}`}
              >
                {l.flag} · {l.label}
              </button>
            ))}
          </div>
        </Card>

        <ErrorText>{error}</ErrorText>

        <div className="flex justify-end">
          <button className="btn btn-primary px-8" disabled={busy}>
            <Save size={16} /> {busy ? t("common.saving") : t("common.save")}
          </button>
        </div>
      </form>
    </div>
  );
}
