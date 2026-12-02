import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/inter";
import { createRoot } from "react-dom/client";
import { AuthProvider } from "../modules/usuarios";
import { App } from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <AuthProvider>
    <App />
  </AuthProvider>,
);
