// Tema (claro, escuro ou o do Windows): aplicado antes da primeira tela aparecer
import "@/stores/tema.store";
import "@/estilos/tema.css";
import { PortaoConsultorio } from "@/components/layout/PortaoConsultorio";
import { TelaCarregando } from "@/components/layout/TelaCarregando";
import { Notificacoes } from "@/components/ui/Notificacoes";
import { LoginPage } from "@/pages/login/LoginPage";
import { Rotas } from "@/rotas/Rotas";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Porta de entrada:
 * - verificando o login salvo → tela de carregando
 * - ninguém logado            → tela de login
 * - logado, consultório pronto → sistema (menu lateral + telas)
 * - logado, preparando / sem acesso / sem internet → PortaoConsultorio
 */
export default function App() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const verificando = useAuthStore((estado) => estado.verificando);
  const situacao = useAuthStore((estado) => estado.situacao);

  return (
    <>
      {/* Notificações (toasts) do sistema inteiro */}
      <Notificacoes />

      {verificando ? <TelaCarregando /> : !usuario ? <LoginPage /> : situacao === "pronto" ? <Rotas /> : <PortaoConsultorio />}
    </>
  );
}
