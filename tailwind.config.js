/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./*.html", "./js/**/*.js"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Plus Jakarta Sans", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      // Plus Jakarta Sans jest szerszy od Intera – przy domyślnym -0.025em
      // litery w grubych nagłówkach się sklejają, a przed , i . robi się dziura.
      letterSpacing: {
        tight: "-0.012em",
      },
      colors: {
        bg: "var(--bg)",
        alt: "var(--alt)",
        card: "var(--card)",
        ink: "var(--ink)",
        mute: "var(--mute)",
        line: "var(--line)",
        brand: "var(--brand)",
        brandInk: "var(--brand-ink)",
        soft: "var(--soft)",
      },
    },
  },
  plugins: [],
};