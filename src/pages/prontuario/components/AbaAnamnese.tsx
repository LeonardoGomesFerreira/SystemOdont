import { CalendarClock, ClipboardList, ClipboardPlus, Gauge, MessageSquareText, NotebookPen } from "lucide-react";
import { useNavigate } from "react-router";
import { alertasDe, precisaRevisar, progressoDe } from "@/constants/anamnese";
import { ListaAlertas } from "@/pages/anamnese/components/AlertasAnamnese";
import type { Paciente } from "@/services/pacientes.service";
import { useAnamneses } from "@/stores/anamneses.store";
import { cn } from "@/utils/classes";
import { estilo } from "@/utils/estilo";
import { tempoDesde } from "@/utils/relativo";

/** Resumo da anamnese dentro do prontuário (a ficha completa fica na tela de Anamnese). */
export function AbaAnamnese({ paciente }: { paciente: Paciente }) {
  const anamnese = useAnamneses((estado) => estado.porPaciente.get(paciente.id));
  const navegar = useNavigate();
  const abrir = () => navegar(`/anamnese?paciente=${paciente.id}`);

  if (!anamnese) {
    return (
      <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-ciano/30 bg-ciano/4 px-6 py-14 text-center">
        <span className="grid size-14 place-items-center rounded-2xl border border-ciano/30 bg-ciano/10 text-ciano">
          <ClipboardPlus className="size-6" />
        </span>
        <p className="text-sm font-semibold">{paciente.nome.split(" ")[0]} ainda não tem anamnese</p>
        <p className="max-w-sm text-[12.5px] text-texto-suave">Preencha antes do primeiro atendimento: alergias, remédios e doenças aparecem como alertas em todo o prontuário.</p>
        <button type="button" onClick={abrir} className="mt-1 inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110">
          <ClipboardPlus className="size-4" /> Preencher anamnese
        </button>
      </div>
    );
  }

  const alertas = alertasDe(anamnese.respostas, anamnese.detalhes);
  const { respondidas, total } = progressoDe(anamnese.respostas, paciente.sexo);
  const revisar = precisaRevisar(anamnese.atualizadaEm);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="rounded-2xl border border-borda bg-superficie/80 p-4 sm:p-5">
        <p className="mb-3 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Alertas clínicos</p>
        <ListaAlertas alertas={alertas} />
      </section>

      <aside className="space-y-3">
        <div className={cn("rounded-2xl border p-4", revisar ? "border-aviso/35 bg-aviso/6" : "border-borda bg-superficie/80")}>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <ClipboardList className="size-4.5 text-ouro" /> Ficha de anamnese
          </p>
          <p className="mt-1 text-[12.5px] text-texto-suave">
            Atualizada {tempoDesde(anamnese.atualizadaEm)}
            {anamnese.revisoes > 0 && ` · revisada ${anamnese.revisoes}×`}
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/6">
            <span className={cn("block h-full rounded-full", respondidas === total ? "bg-sucesso" : "bg-aviso")} ref={estilo({ width: `${(respondidas / Math.max(total, 1)) * 100}%` })} />
          </div>
          <p className="mt-1.5 text-[11.5px] text-texto-apagado">
            {respondidas}/{total} perguntas respondidas
          </p>
          {revisar && (
            <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-aviso">
              <CalendarClock className="size-3.5" /> Mais de 6 meses: vale revisar
            </p>
          )}
          <button type="button" onClick={abrir} className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-ouro/35 bg-ouro/10 text-[13px] font-semibold text-ouro transition hover:bg-ouro/15">
            {revisar ? "Revisar anamnese" : "Abrir ficha completa"}
          </button>
        </div>

        <Info icone={MessageSquareText} rotulo="Queixa principal" valor={anamnese.queixaPrincipal} />
        <Info icone={Gauge} rotulo="Pressão arterial" valor={anamnese.pressaoArterial} />
        <Info icone={CalendarClock} rotulo="Última ida ao dentista" valor={anamnese.ultimaConsulta} />
        <Info icone={NotebookPen} rotulo="Observações" valor={anamnese.observacoes} />
      </aside>
    </div>
  );
}

function Info({ icone: Icone, rotulo, valor }: { icone: typeof Gauge; rotulo: string; valor: string }) {
  return (
    <div className="rounded-2xl border border-borda bg-superficie/80 px-4 py-3">
      <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
        <Icone className="size-3.5" /> {rotulo}
      </p>
      <p className={cn("mt-1 text-[13px] whitespace-pre-line", !valor && "text-texto-apagado")}>{valor || "Não informado"}</p>
    </div>
  );
}
