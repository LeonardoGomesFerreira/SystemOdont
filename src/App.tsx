// Tema (claro, escuro ou o do Windows): aplicado antes da primeira tela aparecer
import "@/stores/tema.store";
import "@/estilos/tema.css";
import { lazy, Suspense } from "react";
import { AvisoCookies } from "@/components/layout/AvisoCookies";
import { PortaoConsultorio } from "@/components/layout/PortaoConsultorio";
import { TelaCarregando } from "@/components/layout/TelaCarregando";
import { Notificacoes } from "@/components/ui/Notificacoes";
import { paginaLegalDoEndereco } from "@/pages/legal/enderecos";
import { LoginPage } from "@/pages/login/LoginPage";
import { useAuthStore } from "@/stores/auth.store";

/** Se o site foi atualizado com a página aberta, os arquivos antigos somem: recarrega uma vez. */
function baixarOuRecarregar<T>(importar: () => Promise<T>): Promise<T> {
  const chave = "systemodont:recarregou-app";
  return importar()
    .then((modulo) => {
      try {
        sessionStorage.removeItem(chave);
      } catch {
        /* segue */
      }
      return modulo;
    })
    .catch((erro: unknown) => {
      let jaRecarregou = true;
      try {
        jaRecarregou = sessionStorage.getItem(chave) === "1";
        sessionStorage.setItem(chave, "1");
      } catch {
        /* segue */
      }
      if (!jaRecarregou) {
        window.location.reload();
        return new Promise<T>(() => {});
      }
      throw erro;
    });
}

// O sistema (depois do login) e as páginas legais só são baixados quando precisa:
// a tela de login abre bem mais rápido no site
const Rotas = lazy(() => baixarOuRecarregar(() => import("@/rotas/Rotas")).then((modulo) => ({ default: modulo.Rotas })));
const PaginaLegal = lazy(() => baixarOuRecarregar(() => import("@/pages/legal/PaginaLegal")).then((modulo) => ({ default: modulo.PaginaLegal })));

/**
 * Porta de entrada:
 * - verificando o login salvo → tela de carregando
 * - ninguém logado            → tela de login
 * - logado, consultório pronto → sistema (menu lateral + telas)
 * - logado, preparando / sem acesso / sem internet → PortaoConsultorio
 * - /privacidade e /termos abrem com ou sem login (LGPD)
 */
export default function App() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const verificando = useAuthStore((estado) => estado.verificando);
  const situacao = useAuthStore((estado) => estado.situacao);
  const paginaLegal = paginaLegalDoEndereco(window.location.pathname);

  return (
    <>
      {/* Notificações (toasts) do sistema inteiro */}
      <Notificacoes />

      <Suspense fallback={<TelaCarregando />}>
        {paginaLegal ? (
          <PaginaLegal tipo={paginaLegal} />
        ) : verificando ? (
          <TelaCarregando />
        ) : !usuario ? (
          <LoginPage />
        ) : situacao === "pronto" ? (
          <Rotas />
        ) : (
          <PortaoConsultorio />
        )}
      </Suspense>

      {/* Aviso de cookies (só no site) */}
      <AvisoCookies />
    </>
  );
}
