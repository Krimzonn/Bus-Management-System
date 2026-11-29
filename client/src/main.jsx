import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
// Must stay AFTER the App import: App pulls in theme.css and the feature
// stylesheets, and the shared design-system overrides must load after them.
import "./styles/design-system.css";
// Accessibility refinements load last so they apply on top of everything.
import "./styles/accessibility.css";
// Phase 5.7 motion polish loads after everything else (it only overrides
// animation and transition values).
import "./styles/motion.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
