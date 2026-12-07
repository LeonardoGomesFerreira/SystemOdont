import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { LayoutSistema } from "@/components/layout/LayoutSistema";
import { SoAdministrador } from "@/components/layout/SoAdministrador";
import { AgendaPage } from "@/pages/agenda/AgendaPage";
import { AnamnesePage } from "@/pages/anamnese/AnamnesePage";
import { CalendarioPage } from "@/pages/calendario/CalendarioPage";
import { ChatPage } from "@/pages/chat/ChatPage";
import { ConfiguracoesPage } from "@/pages/configuracoes/ConfiguracoesPage";
import { FinanceiroPage } from "@/pages/financeiro/FinanceiroPage";
import { OrcamentosPage } from "@/pages/orcamentos/OrcamentosPage";
import { DocumentosPage } from "@/pages/documentos/DocumentosPage";
import { PacientesPage } from "@/pages/pacientes/PacientesPage";
import { PainelPage } from "@/pages/painel/PainelPage";
import { IrParaOdontograma } from "@/pages/prontuario/components/IrParaOdontograma";
import { ProntuarioPage } from "@/pages/prontuario/ProntuarioPage";
import { ServicosPage } from "@/pages/servicos/ServicosPage";
import NaoEncontradaPage from "@/pages/erros/NaoEncontradaPage";
import ErroRotaPage from "@/pages/erros/ErroRotaPage";

/**
 * Todas as telas do sistema (depois do login).
 *
 * Cada tela nova entra aqui. Ex.: quando a de pacientes ficar pronta:
 *   { path: "pacientes", element: <PacientesPage /> },
 */
const roteador = createBrowserRouter([
  {
    path: "/",
    errorElement: <ErroRotaPage />,
    element: <LayoutSistema />,
    children: [
      { index: true, element: <PainelPage /> },
      { path: "pacientes", element: <PacientesPage /> },
      { path: "agenda", element: <AgendaPage /> },
      { path: "servicos", element: <ServicosPage /> },
      { path: "anamnese", element: <AnamnesePage /> },
      { path: "prontuario", element: <ProntuarioPage /> },
      { path: "calendario", element: <CalendarioPage /> },
      { path: "odontograma", element: <IrParaOdontograma /> },
      { path: "chat", element: <ChatPage /> },
      { path: "orcamentos", element: <OrcamentosPage /> },
      { path: "documentos", element: <DocumentosPage /> },
      // Só dono e administradores
      { path: "financeiro", element: <SoAdministrador><FinanceiroPage /></SoAdministrador> },

      { path: "configuracoes", element: <ConfiguracoesPage /> },
      // "Meu perfil" (menu da conta) abre direto a aba do perfil
      { path: "perfil", element: <Navigate to="/configuracoes?aba=perfil" replace /> },

      // Endereço que não existe: página 404
      { path: "*", element: <NaoEncontradaPage /> },
    ],
  },
]);

export function Rotas() {
  return <RouterProvider router={roteador} />;
}
