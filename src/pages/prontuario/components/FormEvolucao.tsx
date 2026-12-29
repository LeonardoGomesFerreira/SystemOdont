import { useMemo, useState, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { CalendarDays, Check, ListChecks, Plus, Save, Search, Stethoscope, X } from "lucide-react";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { IconeDente } from "@/components/ui/IconeDente";
import { CONDICAO_POR_ID, letraDaFace, nomeDoDente } from "@/constants/odontograma";
import { descreverMarcacao, definirEstado, lancarProcedimentos, ordenarMarcacoes } from "@/pages/odontograma/marcacoes";
import { atualizarEvolucao, criarEvolucao, type Evolucao } from "@/services/evolucoes.service";
import { salvarOdontograma, type Marcacao } from "@/services/odontogramas.service";
import type { Paciente } from "@/services/pacientes.service";
import { useOdontogramas } from "@/stores/odontogramas.store";
import { useServicos } from "@/stores/servicos.store";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";
import { notificar } from "@/utils/notificar";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** "16", "55"... é um dente que existe? (FDI) */
function denteValido(numero: number): boolean {
  const quadrante = Math.floor(numero / 10);
  const posicao = numero % 10;
  if (quadrante >= 1 && quadrante <= 4) return posicao >= 1 && posicao <= 8;
  if (quadrante >= 5 && quadrante <= 8) return posicao >= 1 && posicao <= 5;
  return false;
}

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

interface FormEvolucaoProps {
  paciente: Paciente;
  /** Editando uma evolução que já existe (ou null para nova). */
  evolucao: Evolucao | null;
  aoFechar: () => void;
  aoSalvo: (id: string) => void;
}

/** Registrar o que foi feito na consulta (pode concluir itens do odontograma junto). */
export function FormEvolucao({ paciente, evolucao, aoFechar, aoSalvo }: FormEvolucaoProps) {
  const { servicos } = useServicos();
  const odontograma = useOdontogramas((estado) => estado.porPaciente.get(paciente.id));

  const [data, setData] = useState(evolucao?.data ?? hojeIso());
  const [procedimentos, setProcedimentos] = useState<string[]>(evolucao?.procedimentos ?? []);
  const [dentes, setDentes] = useState<number[]>(evolucao?.dentes ?? []);
  const [descricao, setDescricao] = useState(evolucao?.descricao ?? "");
  const [busca, setBusca] = useState("");
  const [textoDentes, setTextoDentes] = useState("");
  const [concluir, setConcluir] = useState<Set<string>>(new Set());
  /** Os procedimentos desta evolução também vão para o odontograma (como feitos, na data). */
  const [lancar, setLancar] = useState(true);
  const [erro, setErro] = useState("");

  const aFazer = useMemo(
    () => (evolucao ? [] : ordenarMarcacoes((odontograma?.marcacoes ?? []).filter((marcacao) => marcacao.estado === "planejado" && !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado))),
    [odontograma, evolucao],
  );

  const sugestoes = useMemo(() => {
    const termo = semAcento(busca.trim());
    return servicos.filter((servico) => !procedimentos.includes(servico.nome) && (!termo || semAcento(servico.nome).includes(termo))).slice(0, termo ? 8 : 6);
  }, [busca, servicos, procedimentos]);

  const descrever = (marcacao: Marcacao) => descreverMarcacao(marcacao, (face) => letraDaFace(face, marcacao.dente));

  function adicionarProcedimento(nome: string) {
    const limpo = nome.trim();
    if (!limpo || procedimentos.includes(limpo)) return;
    setProcedimentos((atual) => [...atual, limpo]);
    setBusca("");
    setErro("");
  }

  function adicionarDentes(texto: string) {
    const numeros = (texto.match(/\d{2}/g) ?? []).map(Number).filter(denteValido);
    if (numeros.length === 0) return;
    setDentes((atual) => [...new Set([...atual, ...numeros])].sort((a, b) => a - b));
    setTextoDentes("");
  }

  function alternarItem(marcacao: Marcacao) {
    setErro("");
    setConcluir((atual) => {
      const novo = new Set(atual);
      if (novo.has(marcacao.id)) novo.delete(marcacao.id);
      else novo.add(marcacao.id);
      return novo;
    });
  }

  function teclaNaBusca(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key !== "Enter") return;
    evento.preventDefault();
    adicionarProcedimento(sugestoes[0] && busca.trim() && semAcento(sugestoes[0].nome).startsWith(semAcento(busca.trim())) ? sugestoes[0].nome : busca);
  }

  function salvar() {
    const itens = aFazer.filter((marcacao) => concluir.has(marcacao.id));
    const todosProcedimentos = [...procedimentos, ...itens.map(descrever)];
    const todosDentes = [...new Set([...dentes, ...itens.map((marcacao) => marcacao.dente).filter((dente) => dente > 0)])].sort((a, b) => a - b);
    if (todosProcedimentos.length === 0 && !descricao.trim()) {
      setErro("Escolha um procedimento ou escreva o que foi feito.");
      return;
    }

    const dados = { pacienteId: paciente.id, pacienteNome: paciente.nome, data, procedimentos: todosProcedimentos, dentes: todosDentes, descricao: descricao.trim() };

    if (evolucao) {
      atualizarEvolucao(evolucao.id, dados).catch((falha: unknown) => notificar.falha(falha, "Não consegui salvar a evolução"));
      notificar.sucesso("Evolução atualizada", { descricao: paciente.nome });
      aoSalvo(evolucao.id);
      aoFechar();
      return;
    }

    const { evolucao: criada, gravacao } = criarEvolucao({ ...dados, origem: "manual" });
    gravacao.catch((falha: unknown) => notificar.falha(falha, "Não consegui salvar a evolução"));

    // Itens do plano marcados aqui viram "feito" no odontograma, e os procedimentos
    // digitados/escolhidos são lançados como feitos (nos dentes ou na boca toda)
    const lancados = lancar ? procedimentos : [];
    if (itens.length > 0 || lancados.length > 0) {
      const base = odontograma ?? { pacienteId: paciente.id, pacienteNome: paciente.nome, denticao: null, notas: {}, observacoes: "", marcacoes: [] };
      const concluidas = definirEstado(base.marcacoes, new Set(itens.map((marcacao) => marcacao.id)), "realizado", data);
      const marcacoes = lancarProcedimentos(
        concluidas,
        lancados.map((nome) => ({ nome, servicoId: servicos.find((servico) => semAcento(servico.nome) === semAcento(nome))?.id ?? null })),
        dentes,
        data,
      );
      salvarOdontograma({ pacienteId: paciente.id, pacienteNome: paciente.nome, denticao: base.denticao, notas: base.notas, observacoes: base.observacoes, marcacoes }).catch((falha: unknown) =>
        notificar.falha(falha, "Não consegui atualizar o odontograma"),
      );
    }

    const partes = [
      itens.length > 0 && `${itens.length} ${itens.length === 1 ? "item concluído" : "itens concluídos"}`,
      lancados.length > 0 && `${lancados.length} ${lancados.length === 1 ? "procedimento lançado" : "procedimentos lançados"}`,
    ].filter(Boolean);
    notificar.sucesso("Evolução registrada", {
      descricao: partes.length ? `${partes.join(" e ")} no odontograma` : paciente.nome,
      icone: Stethoscope,
    });
    aoSalvo(criada.id);
    aoFechar();
  }

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.3, ease: SUAVE }}
      className="overflow-hidden"
    >
      <div className="space-y-4 rounded-2xl border border-ouro/30 bg-ouro/4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl border border-ouro/30 bg-ouro/10 text-ouro">
            <Stethoscope className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{evolucao ? "Editar evolução" : "Nova evolução"}</p>
            <p className="text-[12.5px] text-texto-apagado">O que foi feito no atendimento de {paciente.nome.split(" ")[0]}</p>
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar" className="grid size-9 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/8 hover:text-texto">
            <X className="size-4" />
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-[11rem_minmax(0,1fr)]">
          {/* Data */}
          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-texto-suave">
              <CalendarDays className="size-3.5" /> Data
            </span>
            <input
              type="date"
              value={data}
              max={hojeIso()}
              onChange={(evento) => setData(evento.target.value || hojeIso())}
              className="h-11 w-full rounded-xl border border-borda-forte bg-white/3 px-3 text-[14px] text-texto scheme-dark transition outline-none focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
            />
          </label>

          {/* Procedimentos */}
          <div>
            <span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-texto-suave">
              <Stethoscope className="size-3.5" /> Procedimentos
            </span>
            <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-borda-forte bg-white/3 px-2 py-1.5 transition focus-within:border-ciano/60 focus-within:ring-4 focus-within:ring-ciano/10">
              {procedimentos.map((nome) => (
                <span key={nome} className="inline-flex items-center gap-1 rounded-lg border border-ouro/30 bg-ouro/10 py-0.5 pr-1 pl-2 text-[12.5px] font-semibold text-ouro">
                  {nome}
                  <button type="button" aria-label={`Tirar ${nome}`} onClick={() => setProcedimentos((atual) => atual.filter((item) => item !== nome))} className="grid size-5 place-items-center rounded-md hover:bg-ouro/20">
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <span className="relative flex min-w-40 flex-1 items-center">
                <Search className="pointer-events-none absolute left-1.5 size-3.5 text-texto-apagado" />
                <input
                  value={busca}
                  onChange={(evento) => setBusca(evento.target.value)}
                  onKeyDown={teclaNaBusca}
                  placeholder={procedimentos.length ? "Mais um..." : "Buscar nos serviços ou digitar e Enter"}
                  className="h-8 w-full bg-transparent pr-2 pl-6.5 text-[13.5px] text-texto outline-none placeholder:text-texto-apagado"
                />
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sugestoes.map((servico) => (
                <button
                  key={servico.id}
                  type="button"
                  onClick={() => adicionarProcedimento(servico.nome)}
                  className="inline-flex items-center gap-1 rounded-lg border border-borda bg-white/3 px-2.5 py-1 text-[12px] font-medium text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
                >
                  <Plus className="size-3" /> {servico.nome}
                </button>
              ))}
              {busca.trim() && !sugestoes.some((servico) => semAcento(servico.nome) === semAcento(busca.trim())) && (
                <button
                  type="button"
                  onClick={() => adicionarProcedimento(busca)}
                  className="inline-flex items-center gap-1 rounded-lg border border-dashed border-ouro/40 px-2.5 py-1 text-[12px] font-semibold text-ouro transition hover:bg-ouro/10"
                >
                  <Plus className="size-3" /> Usar “{busca.trim()}”
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Itens do plano de tratamento */}
        {aFazer.length > 0 && (
          <div className="rounded-xl border border-borda bg-white/2 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-texto-suave">
              <ListChecks className="size-4 text-ouro" /> Concluir itens do odontograma
              <span className="font-normal text-texto-apagado">— marque o que foi feito hoje</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {aFazer.map((marcacao) => {
                const marcado = concluir.has(marcacao.id);
                const Icone = CONDICAO_POR_ID.get(marcacao.condicao)?.icone ?? IconeDente;
                return (
                  <button
                    key={marcacao.id}
                    type="button"
                    onClick={() => alternarItem(marcacao)}
                    aria-pressed={marcado}
                    title={nomeDoDente(marcacao.dente, marcacao.regiao ?? "boca")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-semibold transition",
                      marcado ? "border-estado-feito/40 bg-estado-feito/12 text-estado-feito" : "border-estado-fazer/30 bg-estado-fazer/6 text-texto-suave hover:border-estado-fazer/55 hover:text-texto",
                    )}
                  >
                    {marcado ? <Check className="size-3.5" strokeWidth={3} /> : <Icone className="size-3.5 text-estado-fazer" />}
                    {descrever(marcacao)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Dentes */}
        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-texto-suave">
            <IconeDente className="size-3.5" /> Dentes envolvidos <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10.5px] text-texto-apagado">Opcional</span>
          </span>
          <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-borda-forte bg-white/3 px-2 py-1.5 transition focus-within:border-ciano/60 focus-within:ring-4 focus-within:ring-ciano/10">
            {dentes.map((dente) => (
              <span key={dente} title={nomeDoDente(dente)} className="inline-flex items-center gap-1 rounded-lg border border-ciano/30 bg-ciano/10 py-0.5 pr-1 pl-2 text-[12.5px] font-bold text-ciano tabular-nums">
                {dente}
                <button type="button" aria-label={`Tirar dente ${dente}`} onClick={() => setDentes((atual) => atual.filter((item) => item !== dente))} className="grid size-5 place-items-center rounded-md hover:bg-ciano/20">
                  <X className="size-3" />
                </button>
              </span>
            ))}
            <input
              value={textoDentes}
              onChange={(evento) => {
                const valor = evento.target.value;
                if (/[\s,;]$/.test(valor)) adicionarDentes(valor);
                else setTextoDentes(valor.replace(/[^\d\s,;]/g, ""));
              }}
              onKeyDown={(evento) => {
                if (evento.key === "Enter") {
                  evento.preventDefault();
                  adicionarDentes(textoDentes);
                } else if (evento.key === "Backspace" && !textoDentes && dentes.length) setDentes((atual) => atual.slice(0, -1));
              }}
              onBlur={() => adicionarDentes(textoDentes)}
              inputMode="numeric"
              placeholder={dentes.length ? "" : "Ex.: 16 26 (espaço separa)"}
              className="h-8 min-w-32 flex-1 bg-transparent px-1.5 text-[13.5px] text-texto outline-none placeholder:text-texto-apagado"
            />
          </div>
        </div>

        {/* Lançar no odontograma */}
        {!evolucao && procedimentos.length > 0 && (
          <button
            type="button"
            role="switch"
            aria-checked={lancar}
            onClick={() => setLancar((atual) => !atual)}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition",
              lancar ? "border-estado-feito/35 bg-estado-feito/8" : "border-borda bg-white/2 hover:border-borda-forte",
            )}
          >
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", lancar ? "bg-estado-feito/15 text-estado-feito" : "bg-white/6 text-texto-apagado")}>
              <IconeDente className="size-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-[13px] font-semibold", lancar ? "text-texto" : "text-texto-suave")}>Lançar no odontograma como feito</span>
              <span className="block truncate text-[12px] text-texto-apagado">
                {procedimentos.length === 1 ? procedimentos[0] : `${procedimentos.length} procedimentos`} · {dentes.length ? `${dentes.length === 1 ? "dente" : "dentes"} ${dentes.join(", ")}` : "boca toda (informe os dentes, se for o caso)"}
              </span>
            </span>
            <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", lancar ? "bg-estado-feito" : "bg-white/15")}>
              <motion.span layout transition={{ duration: 0.2, ease: SUAVE }} className={cn("absolute top-0.5 size-4 rounded-full bg-white", lancar ? "right-0.5" : "left-0.5")} />
            </span>
          </button>
        )}

        <CampoTexto
          rotulo="Descrição do atendimento"
          rows={3}
          limite={2000}
          maxLength={2000}
          tamanho={descricao.length}
          value={descricao}
          onChange={(evento) => {
            setDescricao(evento.target.value);
            setErro("");
          }}
          placeholder="Ex.: anestesia infiltrativa, remoção de cárie, restauração em resina A2. Paciente sem queixas."
          erro={erro || undefined}
        />

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={aoFechar} className="h-11 rounded-xl border border-borda-forte bg-white/3 px-4 text-sm font-semibold transition hover:bg-white/6">
            Cancelar
          </button>
          <button
            type="button"
            onClick={salvar}
            className="group inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            <Save className="size-4 transition-transform group-hover:scale-110" />
            {evolucao ? "Salvar alterações" : "Registrar evolução"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
