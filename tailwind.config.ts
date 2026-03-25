import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          dark:    "#0d1117",
          surface: "#161b22",
          border:  "#30363d",
          accent:  "#58a6ff",
          muted:   "#8b949e",
          text:    "#e6edf3",
        },
      },
    },
  },
  plugins: [],
};

export default config;
