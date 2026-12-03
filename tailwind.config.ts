import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // "Midnight Pager" Design System (Midnight Dark-First + Daytime Light Mode)
        parchment: {
          DEFAULT: "#F6F7FB",
          soft: "#EEF2F9",
          border: "#E2E8F0",
        },
        espresso: {
          DEFAULT: "#0F172A",
          muted: "#94A3B8",
          light: "#64748B",
        },
        caramel: {
          DEFAULT: "#2563EB",
          hover: "#1D4ED8",
          light: "#EFF6FF",
          dark: "#3B82F6",
        },
        matcha: {
          DEFAULT: "#10B981",
          light: "#ECFDF5",
        },
        charcoal: {
          DEFAULT: "#0B1020",
          card: "#131B2E",
          walnut: "#131B2E",
          well: "#080C18",
          elevated: "#1A243D",
          border: "#1E293B",
        },
        cream: {
          DEFAULT: "#F4F6FA",
        },
        amber: {
          warm: "#F5B800",
          glow: "#F59E0B",
        },
        pager: {
          navy: "#0B1020",
          slate: "#131B2E",
          well: "#080C18",
          cobalt: "#2563EB",
          cobaltDark: "#1D4ED8",
          marigold: "#F5B800",
          marigoldHover: "#E0A800",
          emerald: "#10B981",
          amber: "#F59E0B",
          rose: "#F43F5E",
          blue: "#2563EB",
          blueDark: "#1D4ED8",
          blueSoft: "#EFF6FF",
          gold: "#F5B800",
          goldDark: "#E0A800",
          goldSoft: "#FEF9C3",
          ink: "#0F172A",
          midnight: "#0B1020",
        },
      },
      fontFamily: {
        display: [
          "var(--font-display)",
          '"Titan One"',
          "cursive",
          "sans-serif",
        ],
        sans: [
          "var(--font-sans)",
          '"Plus Jakarta Sans"',
          "-apple-system",
          "BlinkMacSystemFont",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "var(--font-mono)",
          '"JetBrains Mono"',
          '"Fira Code"',
          "Consolas",
          '"Courier New"',
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
