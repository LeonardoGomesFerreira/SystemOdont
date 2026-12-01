import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter";
import "@/styles/global.css";
import App from "@/App";
import { avisarSistemaPronto } from "@/desktop/splash";
import { iniciarObservadorDeLogin } from "@/stores/auth.store";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Espera o Firebase dizer se já existe um login salvo
// e só então libera a splash (desktop) para completar os 100%.
void iniciarObservadorDeLogin().then(avisarSistemaPronto);