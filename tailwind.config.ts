import type { Config } from "tailwindcss"

// The design tokens live in globals.css as plain CSS variables (--text,
// --surface, --accent, ...). Mapping Tailwind's shadcn-style names straight to
// those variables keeps components/ui working; wrapping them in hsl() broke
// every bg-*/text-* utility because the tokens are hex values, not HSL triples.
const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "var(--border)",
        input: "var(--control)",
        ring: "var(--accent)",
        background: "var(--surface)",
        foreground: "var(--text)",
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-ink)",
        },
        secondary: {
          DEFAULT: "var(--raised)",
          foreground: "var(--text)",
        },
        destructive: {
          DEFAULT: "var(--negative)",
          foreground: "var(--primary-ink)",
        },
        muted: {
          DEFAULT: "var(--raised)",
          foreground: "var(--muted)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--primary-ink)",
        },
        popover: {
          DEFAULT: "var(--surface)",
          foreground: "var(--text)",
        },
        card: {
          DEFAULT: "var(--surface)",
          foreground: "var(--text)",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "0.2s ease-out",
        "accordion-up": "0.2s ease-out",
      },
    },
  },
  plugins: [],
}
export default config
