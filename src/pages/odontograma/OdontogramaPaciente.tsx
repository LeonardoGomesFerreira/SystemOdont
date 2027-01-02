import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Baby, CloudCheck, LoaderCircle, NotebookPen, Redo2, Undo2 } from "lucide-react";
import { IconeDente } from "@/components/ui/IconeDente";
import {
  CONDICAO_POR_ID,
  CONDICOES,
  faseDaDenticao,
  fileirasPara,
  idadeEmAnos,
  letraDaFace,
  nomeDoDente,
  REGIOES,
  textoDaIdade,
  type CondicaoId,
  type Estado,
  type Face,
  type Regiao,
} from "@/constants/odontograma";
import type { Paciente } from "@/services/pacientes.service";
import { salvarOdontograma, type DadosOdontograma, type Marcacao } from "@/services/odontogramas.service";
import { useOdontogramas } from "@/stores/odontogramas.store";
import { useServicos } from "@/stores/servicos.store";
import { servicoParaDente } from "@/pages/orcamentos/itens";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";
import { notificar } from "@/utils/notificar";
import { BarraFerramentas, TECLA_PROCEDIMENTO, TECLAS_FERRAMENTAS } from "./components/BarraFerramentas";
import { LegendaOdontograma } from "./components/LegendaOdontograma";
import { MapaDentes } from "./components/MapaDentes";
import { PainelDente, type EdicaoMarcacao } from "./components/PainelDente";
import { PlanoTratamento } from "./components/PlanoTratamento";
import { ProcedimentosGerais } from "./components/ProcedimentosGerais";
import { SinalEstado } from "./components/SinalEstado";
import { aplicar, definirEstado, descreverMarcacao, estaMarcado, nomeDaMarcacao, type ModoPintura, type Pincel, type ProcedimentoEscolhido } from "./marcacoes";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const LIMITE_HISTORICO = 80;

export const contarOdontograma = (dados: Pick<DadosOdontograma, "marcacoes">) => {
  const aFazer = dados.marcacoes.filter((marcacao) => marcacao.estado === "planejado" && !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado).length;
  return { aFazer, feitos: dados.marcacoes.length - aFazer };
};

interface OdontogramaPacienteProps {
  paciente: Paciente;
  /**
   * Chamado quando itens do plano viram "feito" (o Prontuário registra
   * na evolução). Deve devolver uma função que desfaz o registro.
   */
  aoConcluir?: (itens: Marcacao[]) => (() => void) | void;
}

/** O odontograma de UM paciente (fica dentro do Prontuário). */
export function OdontogramaPaciente({ paciente, aoConcluir }: OdontogramaPacienteProps) {
  const { carregando, porPaciente } = useOdontogramas();
  const { servicos } = useServicos();

  const [rascunho, setRascunho] = useState<DadosOdontograma | null>(null);
  const [ferramenta, setFerramenta] = useState<CondicaoId | null>(null);
  const [estado, setEstado] = useState<Estado>("planejado");
  /** Procedimento dos Serviços escolhido na barra. */
  const [procedimento, setProcedimento] = useState<ProcedimentoEscolhido | null>(null);
  /** "Feito em" (para lançar tratamentos anteriores) e "outro consultório". */
  const [dataFeito, setDataFeito] = useState(hojeIso);
  const [externo, setExterno] = useState(false);
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [pendente, setPendente] = useState(false);
  const [, setVersaoHistorico] = useState(0);

  /* ---------- Gravação automática (espera 0,6 s sem mudanças) ---------- */
  const atual = useRef<DadosOdontograma | null>(null);
  const relogio = useRef<number | null>(null);
  const passado = useRef<DadosOdontograma[]>([]);
  const futuro = useRef<DadosOdontograma[]>([]);
  const modoPintura = useRef<ModoPintura>("marcar");

  function gravar() {
    if (relogio.current) window.clearTimeout(relogio.current);
    relogio.current = null;
    setPendente(false);
    if (atual.current) salvarOdontograma(atual.current).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o odontograma"));
  }

  function agendarGravacao() {
    setPendente(true);
    if (relogio.current) window.clearTimeout(relogio.current);
    relogio.current = window.setTimeout(gravar, 600);
  }

  /** Muda o odontograma. Com historico=false não entra no Ctrl+Z (digitação, passadas da pintura). */
  function mudar(transformar: (dados: DadosOdontograma) => DadosOdontograma, historico = true): DadosOdontograma | null {
    const anterior = atual.current;
    if (!anterior) return null;
    const novo = transformar(anterior);
    if (novo === anterior) return anterior;
    if (historico) {
      passado.current = [...passado.current.slice(-LIMITE_HISTORICO + 1), anterior];
      futuro.current = [];
      setVersaoHistorico((valor) => valor + 1);
    }
    atual.current = novo;
    setRascunho(novo);
    agendarGravacao();
    return anterior;
  }

  function trocarPara(versao: DadosOdontograma) {
    atual.current = versao;
    setRascunho(versao);
    agendarGravacao();
    setVersaoHistorico((valor) => valor + 1);
  }

  function desfazer() {
    const anterior = passado.current.at(-1);
    if (!anterior || !atual.current) return;
    passado.current = passado.current.slice(0, -1);
    futuro.current = [...futuro.current, atual.current];
    trocarPara(anterior);
  }

  function refazer() {
    const proximo = futuro.current.at(-1);
    if (!proximo || !atual.current) return;
    futuro.current = futuro.current.slice(0, -1);
    passado.current = [...passado.current, atual.current];
    trocarPara(proximo);
  }

  /** Volta para uma versão (usado pelo "Desfazer" das notificações). */
  function restaurar(versao: DadosOdontograma) {
    if (atual.current?.pacienteId === versao.pacienteId) {
      passado.current = [...passado.current, atual.current];
      atual.current = versao;
      setRascunho(versao);
    }
    return salvarOdontograma(versao);
  }

  // Abriu (ou trocou de paciente): carrega
  useEffect(() => {
    if (carregando) return;
    if (relogio.current) gravar();
    const salvo = porPaciente.get(paciente.id);
    const dados: DadosOdontograma = salvo
      ? { pacienteId: paciente.id, pacienteNome: paciente.nome, denticao: salvo.denticao, marcacoes: salvo.marcacoes, notas: salvo.notas, observacoes: salvo.observacoes }
      : { pacienteId: paciente.id, pacienteNome: paciente.nome, denticao: null, marcacoes: [], notas: {}, observacoes: "" };
    atual.current = dados;
    passado.current = [];
    futuro.current = [];
    setRascunho(dados);
    setSelecionado(null);
  }, [paciente.id, carregando]);

  // Saiu da tela: não perde nada
  useEffect(
    () => () => {
      if (relogio.current) gravar();
    },
    [],
  );

  /* ---------- Dentes que aparecem (pela idade) ---------- */
  const idade = idadeEmAnos(paciente.nascimento);
  const denticao = rascunho?.denticao ?? "idade";
  const dentesMarcados = useMemo(() => new Set((rascunho?.marcacoes ?? []).map((marcacao) => marcacao.dente)), [rascunho?.marcacoes]);
  const fileiras = useMemo(() => fileirasPara(denticao, idade, dentesMarcados), [denticao, idade, dentesMarcados]);
  const vagas = fileiras.flatMap((fileira) => fileira.vagas).filter((vaga) => vaga !== null);
  const ordemDentes = vagas.map((vaga) => vaga.dente);
  const foraDaBoca = new Set((rascunho?.marcacoes ?? []).filter((marcacao) => marcacao.condicao === "ausente" || (marcacao.condicao === "extracao" && marcacao.estado === "realizado")).map((marcacao) => marcacao.dente));
  const naBoca = vagas.filter((vaga) => !foraDaBoca.has(vaga.dente)).length;

  /** O "pincel" atual: condição + a fazer/feito (+ data e onde, se feito). */
  const pincelDe = (condicao: CondicaoId, escolhido: ProcedimentoEscolhido | null = procedimento): Pincel => ({ condicao, estado, procedimento: escolhido, data: dataFeito, externo });

  /* ---------- Pintar (clicar ou arrastar) ---------- */
  function pintar(dente: number, face: Face | null, inicio: boolean) {
    if (!ferramenta || !atual.current) return;
    const alvo = CONDICAO_POR_ID.get(ferramenta)?.alvo;
    if (alvo === "face" && !face) return;
    if (ferramenta === "procedimento" && !procedimento) {
      setSeletorAberto(true);
      return;
    }
    const pincel = noDente(pincelDe(ferramenta), dente);
    if (inicio) {
      // Saiu de um campo (ex.: data do "feito"): o teclado (Esc, 1–9) volta a valer
      const focado = document.activeElement;
      if (focado instanceof HTMLInputElement || focado instanceof HTMLTextAreaElement) focado.blur();
      modoPintura.current = estaMarcado(atual.current.marcacoes, dente, pincel, face) ? "desmarcar" : "marcar";
      setSelecionado(dente);
    }
    mudar((dados) => ({ ...dados, marcacoes: aplicar(dados.marcacoes, dente, pincel, face, modoPintura.current) }), inicio);
  }

  function aplicarNoDente(condicao: CondicaoId) {
    if (selecionado === null || !atual.current) return;
    const pincel = noDente(pincelDe(condicao), selecionado);
    const modo: ModoPintura = estaMarcado(atual.current.marcacoes, selecionado, pincel, null) ? "desmarcar" : "marcar";
    mudar((dados) => ({ ...dados, marcacoes: aplicar(dados.marcacoes, selecionado, pincel, null, modo) }));
  }

  function aplicarProcedimentoNoDente(escolhido: ProcedimentoEscolhido) {
    if (selecionado === null) return;
    const pincel = noDente(pincelDe("procedimento", escolhido), selecionado);
    mudar((dados) => ({ ...dados, marcacoes: aplicar(dados.marcacoes, selecionado, pincel, null, "marcar") }));
    notificar.sucesso(`${pincel.procedimento?.nome ?? escolhido.nome} no dente ${selecionado}`, { descricao: estado === "realizado" ? "Lançado como feito" : "Lançado como a fazer", icone: IconeDente, duracao: 3000 });
  }

  /**
   * Procedimento dos Serviços cadastrado só para anteriores (ou posteriores):
   * no dente do outro grupo, troca pelo serviço "irmão" (mesmo nome, outro grupo).
   */
  function noDente(pincel: Pincel, dente: number): Pincel {
    const servicoId = pincel.procedimento?.servicoId;
    if (pincel.condicao !== "procedimento" || !servicoId || dente <= 0) return pincel;
    const servico = servicos.find((item) => item.id === servicoId);
    if (!servico) return pincel;
    const certo = servicoParaDente(servico, dente, servicos);
    return certo.id === servico.id ? pincel : { ...pincel, procedimento: { nome: certo.nome, servicoId: certo.id } };
  }

  /** Boca toda / arcada: limpeza, clareamento ou procedimento dos Serviços. */
  function lancarGeral(condicao: CondicaoId, regiao: Regiao, escolhido?: ProcedimentoEscolhido) {
    const pincel = pincelDe(condicao, escolhido ?? null);
    const anterior = mudar((dados) => ({ ...dados, marcacoes: aplicar(dados.marcacoes, 0, pincel, null, "marcar", regiao) }));
    if (!anterior) return;
    const nome = escolhido?.nome ?? CONDICAO_POR_ID.get(condicao)?.nome ?? "Procedimento";
    notificar.sucesso(`${nome} · ${REGIOES[regiao].nome.toLowerCase()}`, { descricao: estado === "realizado" ? "Lançado como feito" : "Lançado como a fazer", icone: IconeDente, duracao: 3000 });
  }

  function editarMarcacao(marcacao: Marcacao, edicao: EdicaoMarcacao) {
    mudar((dados) => ({ ...dados, marcacoes: dados.marcacoes.map((item) => (item.id === marcacao.id ? { ...item, ...edicao } : item)) }), "observacao" in edicao ? false : true);
  }

  function navegar(passo: -1 | 1) {
    const indice = selecionado === null ? -1 : ordemDentes.indexOf(selecionado);
    const proximo = ordemDentes[(indice + passo + ordemDentes.length) % ordemDentes.length];
    if (proximo !== undefined) setSelecionado(proximo);
  }

  function limparDente(dente: number) {
    const anterior = mudar((dados) => ({ ...dados, marcacoes: dados.marcacoes.filter((marcacao) => marcacao.dente !== dente) }));
    if (!anterior) return;
    notificar.desfazer({ titulo: `Dente ${dente} limpo`, descricao: nomeDoDente(dente), icone: IconeDente, tom: "aviso", aoDesfazer: () => restaurar(anterior), textoDesfeito: `Marcações do dente ${dente} de volta!` });
  }

  function definirEstadoDe(ids: Set<string>, novo: Estado) {
    const antes = atual.current;
    const anterior = mudar((dados) => ({ ...dados, marcacoes: definirEstado(dados.marcacoes, ids, novo) }));
    if (!anterior || !antes) return;

    // Virou "feito": o Prontuário registra na evolução
    const concluidos = novo === "realizado" ? antes.marcacoes.filter((marcacao) => ids.has(marcacao.id) && marcacao.estado === "planejado" && !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado) : [];
    const desfazerRegistro = concluidos.length > 0 ? aoConcluir?.(concluidos) : undefined;

    if (ids.size < 2 && !desfazerRegistro) return;
    notificar.desfazer({
      titulo:
        novo === "realizado"
          ? ids.size === 1
            ? "Marcado como feito"
            : `${ids.size} itens marcados como feitos`
          : ids.size === 1
            ? "Voltou para a fazer"
            : `${ids.size} itens voltaram para a fazer`,
      descricao: desfazerRegistro
        ? `${concluidos.map((marcacao) => descreverMarcacao(marcacao, (face) => letraDaFace(face, marcacao.dente))).slice(0, 2).join(" · ")}${concluidos.length > 2 ? "…" : ""} — registrado na evolução`
        : paciente.nome,
      icone: IconeDente,
      tom: novo === "realizado" ? "ciano" : "aviso",
      duracao: 6000,
      aoDesfazer: () => {
        desfazerRegistro?.();
        return restaurar(anterior);
      },
      textoDesfeito: "Como estava antes!",
    });
  }

  function excluirMarcacoes(ids: Set<string>) {
    const anterior = mudar((dados) => ({ ...dados, marcacoes: dados.marcacoes.filter((marcacao) => !ids.has(marcacao.id)) }));
    if (!anterior) return;
    const excluidas = anterior.marcacoes.filter((marcacao) => ids.has(marcacao.id));
    notificar.desfazer({
      titulo: ids.size === 1 ? "Marcação excluída" : `${ids.size} marcações excluídas`,
      descricao: ids.size === 1 && excluidas[0] ? nomeDaMarcacao(excluidas[0]) : paciente.nome,
      aoDesfazer: () => restaurar(anterior),
      textoDesfeito: ids.size === 1 ? "Marcação de volta!" : "Marcações de volta!",
    });
  }

  /* ---------- Teclado ---------- */
  useEffect(() => {
    if (!rascunho) return;
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement;
      if (alvo.closest("input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog]")) return;

      // Ctrl+Z / Ctrl+Y (a notificação aberta tem prioridade: ela marca defaultPrevented)
      if ((evento.ctrlKey || evento.metaKey) && !evento.defaultPrevented) {
        const tecla = evento.key.toLowerCase();
        if (tecla === "z" && !evento.shiftKey) {
          evento.preventDefault();
          desfazer();
        } else if (tecla === "y" || (tecla === "z" && evento.shiftKey)) {
          evento.preventDefault();
          refazer();
        }
        return;
      }
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;

      const indice = TECLAS_FERRAMENTAS.indexOf(evento.key);
      if (indice >= 0 && CONDICOES[indice]) {
        evento.preventDefault();
        const escolhida = CONDICOES[indice]!.id;
        setFerramenta((anterior) => (anterior === escolhida ? null : escolhida));
      } else if (evento.key === TECLA_PROCEDIMENTO) {
        evento.preventDefault();
        if (procedimento && ferramenta !== "procedimento") setFerramenta("procedimento");
        else setSeletorAberto(true);
      } else if (evento.key === "Escape") {
        if (ferramenta) setFerramenta(null);
        else setSelecionado(null);
      } else if (evento.key.toLowerCase() === "f") {
        setEstado((anterior) => (anterior === "planejado" ? "realizado" : "planejado"));
      } else if (evento.key === "ArrowRight" || evento.key === "ArrowLeft") {
        evento.preventDefault();
        navegar(evento.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  if (!rascunho) return <div className="h-96 animate-pulse rounded-2xl border border-borda bg-superficie/60" />;

  const totais = contarOdontograma(rascunho);
  const crianca = idade !== null && idade < 12.5;

  return (
    <div className="space-y-4">
      {/* ---------- Faixa: idade, números, desfazer e salvo ---------- */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className={cn("inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px] font-semibold", crianca ? "border-sucesso/30 bg-sucesso/8 text-sucesso" : "border-borda bg-white/3 text-texto-suave")}>
          {crianca ? <Baby className="size-4" /> : <IconeDente className="size-4" />}
          {idade !== null ? `${textoDaIdade(idade)} · ` : ""}
          {denticao === "idade" ? faseDaDenticao(idade) : denticao === "permanente" ? "Mostrando a dentição permanente" : "Mostrando a dentição decídua"}
        </span>
        <span className="text-[12.5px] text-texto-suave">
          <b className="font-semibold text-texto tabular-nums">{naBoca}</b> na boca
          {" · "}
          <span className="inline-flex items-center gap-1.5"><SinalEstado estado="planejado" /><b className="font-semibold text-estado-fazer tabular-nums">{totais.aFazer}</b> a fazer</span>{" · "}<span className="inline-flex items-center gap-1.5"><SinalEstado estado="realizado" /><b className="font-semibold text-estado-feito tabular-nums">{totais.feitos}</b> feitos</span>
        </span>

        <div className="ml-auto flex items-center gap-1.5">
          <BotaoHistorico rotulo="Desfazer (Ctrl+Z)" desativado={passado.current.length === 0} aoClicar={desfazer}>
            <Undo2 className="size-4" />
          </BotaoHistorico>
          <BotaoHistorico rotulo="Refazer (Ctrl+Y)" desativado={futuro.current.length === 0} aoClicar={refazer}>
            <Redo2 className="size-4" />
          </BotaoHistorico>
          <span className={cn("ml-1 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors", pendente ? "border-aviso/30 bg-aviso/8 text-aviso" : "border-sucesso/25 bg-sucesso/8 text-sucesso")}>
            {pendente ? <LoaderCircle className="size-3.5 animate-spin" /> : <CloudCheck className="size-3.5" />}
            {pendente ? "Salvando..." : "Salvo"}
          </span>
        </div>
      </div>

      <BarraFerramentas
        ferramenta={ferramenta}
        estado={estado}
        denticao={denticao}
        procedimento={procedimento}
        dataFeito={dataFeito}
        externo={externo}
        seletorAberto={seletorAberto}
        aoFerramenta={setFerramenta}
        aoEstado={setEstado}
        aoProcedimento={setProcedimento}
        aoDataFeito={setDataFeito}
        aoExterno={setExterno}
        aoAbrirSeletor={setSeletorAberto}
        aoDenticao={(nova) => mudar((dados) => ({ ...dados, denticao: nova === "idade" ? null : nova }))}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        {/* ---------- Mapa ---------- */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05, ease: SUAVE }}
          className="min-w-0 space-y-3 rounded-2xl border border-borda bg-superficie/80 p-3 backdrop-blur-sm sm:p-4"
        >
          <ProcedimentosGerais
            marcacoes={rascunho.marcacoes}
            estado={estado}
            aoLancar={lancarGeral}
            aoAlternarEstado={(marcacao) => definirEstadoDe(new Set([marcacao.id]), marcacao.estado === "planejado" ? "realizado" : "planejado")}
            aoRemover={(marcacao) => excluirMarcacoes(new Set([marcacao.id]))}
          />

          <div className="overflow-x-auto">
            <div className="min-w-160">
              <MapaDentes
                fileiras={fileiras}
                marcacoes={rascunho.marcacoes}
                notas={rascunho.notas}
                selecionado={selecionado}
                ferramenta={ferramenta}
                estado={estado}
                aoSelecionar={setSelecionado}
                aoPintar={pintar}
              />
            </div>
          </div>

          <LegendaOdontograma />

          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
              <NotebookPen className="size-3.5" /> Observações gerais
            </span>
            <textarea
              value={rascunho.observacoes}
              onChange={(evento) => mudar((dados) => ({ ...dados, observacoes: evento.target.value }), false)}
              rows={2}
              maxLength={1000}
              placeholder="Ex.: higiene regular; indicar raspagem; usa placa à noite"
              className="w-full resize-none rounded-xl border border-borda-forte bg-white/3 px-3.5 py-2.5 text-[13.5px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
            />
          </label>
        </motion.section>

        {/* ---------- Lado: dente selecionado ou plano ---------- */}
        <motion.aside
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: SUAVE }}
          className="flex max-h-[calc(100dvh-9rem)] min-h-112 min-w-0 flex-col overflow-hidden rounded-2xl border border-borda bg-superficie/80 backdrop-blur-sm xl:sticky xl:top-4"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selecionado === null ? "plano" : "dente"}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2, ease: SUAVE }}
              className="flex min-h-0 flex-1 flex-col"
            >
              {selecionado === null ? (
                <PlanoTratamento pacienteId={paciente.id} marcacoes={rascunho.marcacoes} aoSelecionarDente={setSelecionado} aoDefinirEstado={definirEstadoDe} aoExcluir={excluirMarcacoes} />
              ) : (
                <PainelDente
                  dente={selecionado}
                  marcacoes={rascunho.marcacoes}
                  nota={rascunho.notas[String(selecionado)] ?? ""}
                  ferramenta={ferramenta}
                  estado={estado}
                  aoPintarFace={(face, inicio) => pintar(selecionado, face, inicio)}
                  aoEscolherFerramenta={setFerramenta}
                  aoAplicarNoDente={aplicarNoDente}
                  aoAplicarProcedimento={aplicarProcedimentoNoDente}
                  aoAlternarEstado={(marcacao) => definirEstadoDe(new Set([marcacao.id]), marcacao.estado === "planejado" ? "realizado" : "planejado")}
                  aoEditar={editarMarcacao}
                  aoRemover={(marcacao) => excluirMarcacoes(new Set([marcacao.id]))}
                  aoNota={(texto) =>
                    mudar((dados) => {
                      const notas = { ...dados.notas, [String(selecionado)]: texto };
                      if (!texto.trim()) delete notas[String(selecionado)];
                      return { ...dados, notas };
                    }, false)
                  }
                  aoLimpar={() => limparDente(selecionado)}
                  aoNavegar={navegar}
                  aoFechar={() => setSelecionado(null)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </motion.aside>
      </div>
    </div>
  );
}

function BotaoHistorico({ rotulo, desativado, aoClicar, children }: { rotulo: string; desativado: boolean; aoClicar: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      disabled={desativado}
      aria-label={rotulo}
      title={rotulo}
      className="grid size-9 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:border-borda-forte hover:text-texto disabled:pointer-events-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}
