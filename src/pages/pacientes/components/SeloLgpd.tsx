import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useConsentimentos } from "@/stores/consentimentos.store";
import { cn } from "@/utils/classes";

/** Escudinho ao lado do nome: verde = termo LGPD assinado; âmbar = pendente. */
export function SeloLgpd({ pacienteId, className }: { pacienteId: string; className?: string }) {
  const carregando = useConsentimentos((estado) => estado.carregando);
  const assinado = useConsentimentos((estado) => Boolean(estado.porPaciente.get(pacienteId)?.aceitoEm));
  if (carregando) return null;
  return assinado ? (
    <span title="Termo LGPD assinado" className={cn("inline-grid shrink-0 place-items-center text-sucesso/80", className)}>
      <ShieldCheck className="size-3.5" aria-label="Termo LGPD assinado" />
    </span>
  ) : (
    <span title="Termo LGPD pendente (colete na ficha do paciente)" className={cn("inline-grid shrink-0 place-items-center text-aviso/70", className)}>
      <ShieldAlert className="size-3.5" aria-label="Termo LGPD pendente" />
    </span>
  );
}
