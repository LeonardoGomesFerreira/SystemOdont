import { Navigate, useSearchParams } from "react-router";

/**
 * O odontograma agora fica DENTRO do Prontuário.
 * Quem abrir /odontograma (link antigo) vai direto para a aba certa.
 */
export function IrParaOdontograma() {
  const [parametros] = useSearchParams();
  const paciente = parametros.get("paciente");
  return <Navigate to={paciente ? `/prontuario?paciente=${paciente}&aba=odontograma` : "/prontuario"} replace />;
}
