import { useEffect, type ComponentType } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { LayoutSistema } from "@/components/layout/LayoutSistema";
import { SoAdministrador } from "@/components/layout/SoAdministrador";
import NaoEncontradaPage from "@/pages/erros/NaoEncontradaPage";
import ErroRotaPage from "@/pages/erros/ErroRotaPage";
import { baixarTela, preCarregarTodas, type RotaComTela } from "./paginas";

/**
 * Todas as telas do sistema (depois do login).
 *
 * Cada tela é um arquivo separado (o login abre bem mais rápido no site).
 * Logo depois de entrar, todas são baixadas em segundo plano, e passar o
 * mouse no menu já adianta a tela; então trocar de tela continua instantâneo.
 *
 * Tela nova: acrescente em src/rotas/paginas.ts e aqui, ex.:
 *   { path: "pacientes", lazy: tela("/pacientes", "PacientesPage") },
 */

/** Rota que usa a tela baixada sob demanda. */
function tela<R extends RotaComTela>(rota: R, nome: string, envolver?: (Componente: ComponentType) => ComponentType) {
  return async () => {
    const modulo = (await baixarTela(rota)) as unknown as Record<string, ComponentType>;
    const Componente = modulo[nome]!;
    return { Component: envolver ? envolver(Componente) : Componente };
  };
}

const soAdministrador = (Pagina: ComponentType) =>
  function PaginaDoAdministrador() {
    return (
      <SoAdministrador>
        <Pagina />
      </SoAdministrador>
    );
  };

const roteador = createBrowserRouter([
  {
    path: "/",
    errorElement: <ErroRotaPage />,
    element: <LayoutSistema />,
    children: [
      { index: true, lazy: tela("/", "PainelPage") },
      { path: "pacientes", lazy: tela("/pacientes", "PacientesPage") },
      { path: "agenda", lazy: tela("/agenda", "AgendaPage") },
      { path: "servicos", lazy: tela("/servicos", "ServicosPage") },
      { path: "anamnese", lazy: tela("/anamnese", "AnamnesePage") },
      { path: "prontuario", lazy: tela("/prontuario", "ProntuarioPage") },
      { path: "calendario", lazy: tela("/calendario", "CalendarioPage") },
      { path: "odontograma", lazy: tela("/odontograma", "IrParaOdontograma") },
      { path: "chat", lazy: tela("/chat", "ChatPage") },
      { path: "orcamentos", lazy: tela("/orcamentos", "OrcamentosPage") },
      { path: "documentos", lazy: tela("/documentos", "DocumentosPage") },
      // Só dono e administradores
      { path: "financeiro", lazy: tela("/financeiro", "FinanceiroPage", soAdministrador) },

      { path: "configuracoes", lazy: tela("/configuracoes", "ConfiguracoesPage") },
      // "Meu perfil" (menu da conta) abre direto a aba do perfil
      { path: "perfil", element: <Navigate to="/configuracoes?aba=perfil" replace /> },

      // Endereço que não existe: página 404
      { path: "*", element: <NaoEncontradaPage /> },
    ],
  },
]);

export function Rotas() {
  // Assim que o sistema abre, baixa as outras telas em segundo plano
  useEffect(() => {
    const espera = window.setTimeout(preCarregarTodas, 400);
    return () => window.clearTimeout(espera);
  }, []);
  return <RouterProvider router={roteador} />;
}
