/** @type {import('tailwindcss').Config} */
// Replaces the mockup's inline `tailwind.config = {...}` script (§2.2).
// Custom color names kept (ink/paper/surface/cyan/audit/warn/crit) so the
// component markup stays portable.
export default {
  content: ["./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0B1020",
        paper: "#F7F5EF",
        surface: "#EFECE4",
        cyan: "#33E0FF",
        audit: "#7CFFB2",
        warn: "#FFB86B",
        crit: "#FF5C7A",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        mono: [
          "JetBrains Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
    },
  },
};
