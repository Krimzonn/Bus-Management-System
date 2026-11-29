import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
// Must stay AFTER the App import: App pulls in theme.css and the feature
// stylesheets, and the shared design-system overrides must load after them.
import "./styles/design-system.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
