/**
 * Configurações › Ajuda: a central do assistente.
 *
 *   - busca ("Como posso te ajudar?") nos guias e nos passos
 *   - primeiros passos, com o progresso calculado dos dados de verdade
 *   - um guia para cada tela (com ✓ do que já viu)
 *   - rever o passeio de boas-vindas, dicas automáticas, atalhos
 */
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Building2, CalendarPlus, Check, Compass, Keyboard, ListChecks, RotateCcw, Search, Sparkles, Stethoscope, UserPlus, UserRound, X, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router";
import { OrbeAssistente } from "@/components/guia/Assistente";
import { GUIA_BOAS_VINDAS, GUIAS_DAS_TELAS } from "@/constants/guias";
import { ehAdministrador } from "@/services/consultorio.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useAuthStore } from "@/stores/auth.store";
import { definirDicas, pedirGuia, reiniciarGuias, useGuia } from "@/stores/guia.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { useServicos } from "@/stores/servicos.store";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";
import { CabecalhoAba, Secao } from "./Pecas";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

interface PassoInicial {
  id: string;
  titulo: string;
  texto: string;
  icone: LucideIcon;
  feito: boolean;
  acao: () => void;
}

export function AbaAjuda() {
  const navegar = useNavigate();
  const administrador = ehAdministrador(useAuthStore((estado) => estado.consultorio?.papel));
  const vistos = useGuia((estado) => estado.vistos);
  const dicas = useGuia((estado) => estado.dicas);
  const perfil = usePerfil();
  const totalServicos = useServicos((estado) => estado.servicos.length);
  const totalPacientes = usePacientes((estado) => estado.pacientes.length);
  const totalConsultas = useAgendamentos((estado) => estado.agendamentos.length);
  const [busca, setBusca] = useState("");

  /* ---------- Primeiros passos (dos dados de verdade) ---------- */
  const passos: PassoInicial[] = [
    ...(administrador
      ? [
          {
            id: "clinica",
            titulo: "Preencher os dados da clínica",
            texto: "Nome, logo e contato saem nos PDFs e no topo do sistema.",
            icone: Building2,
            feito: Boolean(perfil.clinica.trim()),
            acao: () => navegar("/configuracoes?aba=clinica"),
          },
        ]
      : []),
    { id: "perfil", titulo: "Completar o seu perfil", texto: "Seu nome e o CRO aparecem nas receitas e atestados.", icone: UserRound, feito: Boolean(perfil.nome.trim() && perfil.cro.trim()), acao: () => navegar("/configuracoes?aba=perfil") },
    { id: "servicos", titulo: "Cadastrar os serviços", texto: "A tabela de preços usada na agenda e nos orçamentos.", icone: Stethoscope, feito: totalServicos > 0, acao: () => pedirGuia("servicos") },
    { id: "pacientes", titulo: "Cadastrar o primeiro paciente", texto: "Só o nome já basta para começar.", icone: UserPlus, feito: totalPacientes > 0, acao: () => pedirGuia("pacientes") },
    { id: "agenda", titulo: "Marcar a primeira consulta", texto: "Escolha o paciente, o serviço e o horário.", icone: CalendarPlus, feito: totalConsultas > 0, acao: () => pedirGuia("agenda") },
  ];
  const feitos = passos.filter((passo) => passo.feito).length;
  const porcentagem = Math.round((feitos / passos.length) * 100);

  /* ---------- Guias (com busca nos passos também) ---------- */
  const guias = GUIAS_DAS_TELAS.filter((guia) => administrador || !guia.soAdministrador);
  const termo = semAcento(busca.trim());
  const achados = useMemo(
    () =>
      termo
        ? guias.filter((guia) => semAcento([guia.titulo, guia.resumo, ...guia.passos.flatMap((passo) => [passo.titulo, passo.texto, passo.dica ?? ""])].join(" ")).includes(termo))
        : guias,
    [termo, guias],
  );
  const vistosNaLista = guias.filter((guia) => vistos.includes(guia.id)).length;

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Ajuda" texto="O assistente te guia passo a passo por qualquer tela do sistema." />

      {/* ---------- Topo: assistente + busca ---------- */}
      <section className="relative overflow-hidden rounded-3xl border border-borda bg-superficie/60 p-5 sm:p-6">
        <span className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-ouro/10 blur-3xl" />
        <span className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-ciano/8 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <OrbeAssistente tamanho="size-16" falando />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold tracking-[0.16em] text-ouro uppercase">Assistente</p>
            <h4 className="mt-1 text-xl font-bold tracking-tight">Como posso te ajudar?</h4>
            <p className="mt-1 text-[13.5px] text-texto-suave">Escolha uma tela e eu te levo até ela mostrando cada parte. Em qualquer lugar, o botão ? do topo ou a tecla F1 também me chamam.</p>
          </div>
          <button
            type="button"
            onClick={() => pedirGuia(GUIA_BOAS_VINDAS.id)}
            className="group inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            <Compass className="size-4.5" /> Passeio pelo sistema
          </button>
        </div>
        <label className="relative mt-5 flex items-center">
          <Search className="pointer-events-none absolute left-3.5 size-4.5 text-texto-apagado" />
          <input
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="O que você quer fazer? Ex.: marcar consulta, gerar PDF, odontograma..."
            aria-label="Buscar nos guias"
            className="h-12 w-full rounded-2xl border border-borda-forte bg-white/3 pr-11 pl-11 text-[14px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
          />
          {busca && (
            <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca" className="absolute right-2.5 grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto">
              <X className="size-4" />
            </button>
          )}
        </label>
      </section>

      {/* ---------- Primeiros passos ---------- */}
      {!termo && (
        <Secao
          icone={ListChecks}
          titulo="Primeiros passos"
          texto={feitos === passos.length ? "Tudo pronto — a clínica está configurada." : `${feitos} de ${passos.length} feitos · o assistente te leva em cada um`}
          extra={
            <span className="relative grid size-11 place-items-center" title={`${porcentagem}%`}>
              <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
                <circle cx="18" cy="18" r="15.5" className="fill-none stroke-white/8" strokeWidth="3" />
                <motion.circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  className={cn("fill-none", porcentagem === 100 ? "stroke-sucesso" : "stroke-ouro")}
                  strokeWidth="3"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray="100"
                  initial={{ strokeDashoffset: 100 }}
                  animate={{ strokeDashoffset: 100 - porcentagem }}
                  transition={{ duration: 0.8, ease: SUAVE }}
                />
              </svg>
              {porcentagem === 100 ? <Check className="size-4 text-sucesso" strokeWidth={3} /> : <span className="text-[10.5px] font-bold tabular-nums">{porcentagem}%</span>}
            </span>
          }
        >
          <ol className="space-y-2">
            {passos.map((passo, indice) => {
              const Icone = passo.icone;
              return (
                <li key={passo.id}>
                  <button
                    type="button"
                    onClick={passo.acao}
                    className={cn(
                      "group flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition",
                      passo.feito ? "border-sucesso/20 bg-sucesso/5" : "border-borda bg-white/2 hover:border-ouro/35 hover:bg-ouro/5",
                    )}
                  >
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl border text-[13px] font-bold", passo.feito ? "border-sucesso/30 bg-sucesso/12 text-sucesso" : "border-borda-forte bg-white/4 text-texto-suave")}>
                      {passo.feito ? <Check className="size-4.5" strokeWidth={3} /> : indice + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("flex items-center gap-1.5 text-[13.5px] font-semibold", passo.feito && "text-texto-suave line-through decoration-sucesso/50")}>
                        <Icone className={cn("size-4 shrink-0", passo.feito ? "text-sucesso" : "text-ouro")} />
                        {passo.titulo}
                      </span>
                      <span className="block truncate text-[12px] text-texto-apagado">{passo.texto}</span>
                    </span>
                    {!passo.feito && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-ouro opacity-70 transition group-hover:opacity-100">
                        Fazer agora <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </Secao>
      )}

      {/* ---------- Guias das telas ---------- */}
      <Secao icone={Sparkles} titulo={termo ? `Guias para “${busca.trim()}”` : "Guia de cada tela"} texto={termo ? `${achados.length} encontrado${achados.length === 1 ? "" : "s"}` : `${vistosNaLista} de ${guias.length} vistos · clique e eu te levo até a tela`}>
        {achados.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-borda-forte px-4 py-8 text-center text-[13px] text-texto-suave">
            Não achei um guia para isso. Tente outra palavra ou fale com a gente em <b className="text-texto">Suporte</b>.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <AnimatePresence initial={false}>
              {achados.map((guia) => {
                const Icone = guia.icone;
                const visto = vistos.includes(guia.id);
                return (
                  <motion.button
                    key={guia.id}
                    layout="position"
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }}
                    type="button"
                    onClick={() => pedirGuia(guia.id)}
                    className="group flex items-start gap-3 rounded-2xl border border-borda bg-white/2 p-3.5 text-left transition hover:border-ouro/35 hover:bg-ouro/5"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-ouro/25 bg-ouro/10 text-ouro transition group-hover:scale-105">
                      <Icone className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold">{guia.titulo}</span>
                        {visto ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-sucesso/12 px-1.5 py-px text-[10.5px] font-bold text-sucesso">
                            <Check className="size-3" strokeWidth={3} /> Visto
                          </span>
                        ) : (
                          <span className="rounded-full bg-ouro/12 px-1.5 py-px text-[10.5px] font-bold text-ouro">Novo</span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-texto-suave">{guia.resumo}</span>
                      <span className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-ouro">
                        Me guie · {guia.passos.length} passos <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </Secao>

      {/* ---------- Preferências e atalhos ---------- */}
      {!termo && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Secao icone={Sparkles} titulo="Como o assistente aparece">
            <button
              type="button"
              role="switch"
              aria-checked={dicas}
              onClick={() => definirDicas(!dicas)}
              className="flex w-full items-center gap-3 rounded-2xl border border-borda bg-white/2 px-3.5 py-3 text-left transition hover:border-borda-forte"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold">Oferecer ajuda na primeira vez em cada tela</span>
                <span className="block text-[12px] text-texto-apagado">Um aviso discreto embaixo, uma vez só por tela</span>
              </span>
              <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", dicas ? "bg-ouro" : "bg-white/15")}>
                <motion.span layout transition={{ duration: 0.2, ease: SUAVE }} className={cn("absolute top-1 size-4 rounded-full bg-white shadow", dicas ? "right-1" : "left-1")} />
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                reiniciarGuias();
                notificar.sucesso("Guias reiniciados", { descricao: "Todos aparecem como novos de novo.", icone: RotateCcw });
              }}
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-3.5 text-[13px] font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto"
            >
              <RotateCcw className="size-4" /> Reiniciar todos os guias
            </button>
          </Secao>
          <Secao icone={Keyboard} titulo="Atalhos do assistente">
            <ul className="space-y-2 text-[13px] text-texto-suave">
              {(
                [
                  ["F1", "Guia da tela em que você está"],
                  ["→ ou Enter", "Próximo passo"],
                  ["←", "Passo anterior"],
                  ["Esc", "Fechar o guia"],
                ] as const
              ).map(([tecla, texto]) => (
                <li key={tecla} className="flex items-center gap-3">
                  <kbd className="min-w-20 rounded-lg border border-borda-forte bg-white/5 px-2 py-1 text-center font-sans text-[11.5px] font-bold text-texto">{tecla}</kbd>
                  {texto}
                </li>
              ))}
            </ul>
          </Secao>
        </div>
      )}
    </div>
  );
}
