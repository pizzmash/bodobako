import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        poppins: ["Poppins", "Segoe UI", "Hiragino Sans", "Noto Sans JP", "sans-serif"],
        inter: ["Inter", "Open Sans", "Segoe UI", "Hiragino Sans", "Noto Sans JP", "sans-serif"],
        orbitron: ["Orbitron", "monospace"],
      },
      keyframes: {
        // === Shared / Common ===
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
      },
      animation: {
        // Shared
        "fade-in": "fade-in .25s ease",
      },
      zIndex: {
        header: "971",
        "header-popover": "975",
        modal: "990",
        overlay: "1090",
        sidebar: "1100",
        invite: "1200",
        "invite-modal": "1300",
        "room-error": "2000",
      },
    },
  },
  plugins: [],
};

export default config;
