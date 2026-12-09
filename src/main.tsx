import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "../shared/styles/tokens.css";
import "../shared/styles/global.css";
import "./auth/auth.css";
import "./settings/settings.css";
import "./business-settings/business-settings.css";
import "../shared/styles/search.css";
import "../shared/styles/menu.css";
import "./quest/quest.css";
import "./reports/reports.css";
import "../shared/styles/print.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
