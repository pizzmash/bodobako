import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { loadWebFonts } from "./lib/webFonts";

if (!import.meta.env.BODOBAKO_OFFLINE_FONTS) loadWebFonts();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
