import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0d0f11",
          900: "#121517",
          850: "#171b1e",
          800: "#1c2124",
          700: "#262c31",
          600: "#333b41",
          500: "#4a545c",
        },
        emerald: {
          brand: "#10b981",
          deep: "#047857",
          glow: "#34d399",
        },
        gold: {
          brand: "#d4af37",
          light: "#e8c766",
          deep: "#a8862a",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        panel: "0 1px 2px rgba(0,0,0,.4), 0 8px 24px rgba(0,0,0,.25)",
        lift: "0 12px 40px rgba(0,0,0,.45)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: ".55" },
        },
      },
      animation: {
        "fade-up": "fade-up .35s ease both",
        "pulse-soft": "pulse-soft 2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
