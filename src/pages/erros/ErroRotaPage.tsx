import { isRouteErrorResponse, useRouteError } from "react-router";
import NaoEncontradaPage from "@/pages/erros/NaoEncontradaPage";
import TelaErro from "@/pages/erros/components/TelaErro";

/**
 * Aparece quando uma página quebra (errorElement do roteador).
 * Endereço inexistente vira a página 404; o resto, "Algo deu errado".
 */
export default function ErroRotaPage() {
  const erro = useRouteError();
  if (isRouteErrorResponse(erro) && erro.status === 404) return <NaoEncontradaPage />;
  return <TelaErro erro={erro} telaCheia />;
}
