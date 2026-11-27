/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#0b1326",
        surface: "#0b1326",
        "surface-container": "#171f33",
        "surface-container-high": "#222a3d",
        "surface-bright": "#31394d",
        "on-background": "#dae2fd",
        "on-surface": "#dae2fd",
        "on-surface-variant": "#bbcac6",
        outline: "#859490",
        primary: "#2563eb",
        "primary-container": "#1d4ed8",
        "on-primary": "#ffffff",
        secondary: "#b9c7df",
        "secondary-container": "#3c4a5e",
        "on-secondary-container": "#abb9d1",
        tertiary: "#adc6ff",
        "tertiary-container": "#0058be",
        error: "#ef4444",
        "error-container": "#93000a",
        "on-error": "#ffffff",
        "on-error-container": "#ffdad6",
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
}
