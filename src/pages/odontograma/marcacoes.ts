/**
 * Regras de marcação do odontograma (funções puras: recebem a lista e
 * devolvem uma lista NOVA — fácil de desfazer).
 *
 * O "pincel" é o que está escolhido na barra: a condição (ou o procedimento),
 * a fazer / feito e, quando é feito, a data e se foi em outro consultório.
 */
import { CONDICAO_POR_ID, nomeDoDente, REGIOES, type CondicaoId, type Estado, type Face, type Regiao } from "@/constants/odontograma";
import type { Marcacao } from "@/services/odontogramas.service";
import { hojeIso } from "@/utils/datas";

const novoId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** "marcar" e "desmarcar" não alternam: servem para pintar arrastando. */
export type ModoPintura = "marcar" | "desmarcar";

/** Procedimento escolhido (do catálogo de Serviços ou digitado). */
export interface ProcedimentoEscolhido {
  nome: string;
  servicoId: string | null;
}

export interface Pincel {
  condicao: CondicaoId;
  estado: Estado;
  /** Quando condicao = "procedimento". */
  procedimento?: ProcedimentoEscolhido | null;
  /** Data do "feito" ("AAAA-MM-DD"). Vazio = hoje. Pode ser antiga (tratamento anterior). */
  data?: string;
  /** Feito em outro consultório. */
  externo?: boolean;
}

export const marcacoesDoDente = (lista: Marcacao[], dente: number) => lista.filter((marcacao) => marcacao.dente === dente);

/** Marcações gerais (boca toda / arcadas). */
export const marcacoesGerais = (lista: Marcacao[]) => lista.filter((marcacao) => marcacao.dente === 0);

/** Qual condição está pintada nesta face (ou null). */
export function marcacaoDaFace(lista: Marcacao[], dente: number, face: Face): Marcacao | null {
  return lista.find((marcacao) => marcacao.dente === dente && marcacao.faces.includes(face)) ?? null;
}

const estadoDa = (condicaoId: CondicaoId, estado: Estado): Estado => {
  const condicao = CONDICAO_POR_ID.get(condicaoId);
  return condicao?.semEstado ? condicao.estadoPadrao : estado;
};

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Mesma "coisa" marcada? (procedimentos se diferenciam pelo nome) */
const mesmoTipo = (marcacao: Marcacao, pincel: Pincel) =>
  marcacao.condicao === pincel.condicao && (pincel.condicao !== "procedimento" || semAcento(marcacao.procedimento) === semAcento(pincel.procedimento?.nome ?? ""));

const mesmoLugar = (marcacao: Marcacao, dente: number, regiao: Regiao | null) => marcacao.dente === dente && (dente !== 0 || marcacao.regiao === regiao);

const semFacesVazias = (lista: Marcacao[]) => lista.filter((marcacao) => CONDICAO_POR_ID.get(marcacao.condicao)?.alvo !== "face" || marcacao.faces.length > 0);

/** Cria a marcação a partir do pincel. */
export function novaMarcacao(pincel: Pincel, dente: number, faces: Face[] = [], regiao: Regiao | null = null): Marcacao {
  const estado = estadoDa(pincel.condicao, pincel.estado);
  const hoje = hojeIso();
  return {
    id: novoId(),
    dente,
    regiao: dente === 0 ? (regiao ?? "boca") : null,
    condicao: pincel.condicao,
    procedimento: pincel.condicao === "procedimento" ? (pincel.procedimento?.nome.trim() ?? "") : "",
    servicoId: pincel.condicao === "procedimento" ? (pincel.procedimento?.servicoId ?? null) : null,
    faces,
    estado,
    observacao: "",
    criadaEm: hoje,
    realizadaEm: estado === "realizado" ? pincel.data || hoje : "",
    externo: estado === "realizado" && Boolean(pincel.externo),
  };
}

/** O pincel já está aplicado aqui? (decide se o primeiro clique marca ou desmarca) */
export function estaMarcado(lista: Marcacao[], dente: number, pincel: Pincel, face: Face | null, regiao: Regiao | null = null): boolean {
  const condicao = CONDICAO_POR_ID.get(pincel.condicao);
  if (!condicao) return false;
  const estado = estadoDa(pincel.condicao, pincel.estado);
  if (condicao.alvo === "face") {
    return face !== null && lista.some((marcacao) => marcacao.dente === dente && mesmoTipo(marcacao, pincel) && marcacao.estado === estado && marcacao.faces.includes(face));
  }
  return lista.some((marcacao) => mesmoLugar(marcacao, dente, regiao) && mesmoTipo(marcacao, pincel) && marcacao.estado === estado);
}

/**
 * Aplica o pincel num dente/face (ou na boca toda / arcada, com dente 0).
 * - Condição de FACE: pinta a face (uma face tem uma condição só) ou despinta.
 * - Demais: marca (ou troca o estado/data) ou desmarca.
 */
export function aplicar(lista: Marcacao[], dente: number, pincel: Pincel, face: Face | null, modo: ModoPintura, regiao: Regiao | null = null): Marcacao[] {
  const condicao = CONDICAO_POR_ID.get(pincel.condicao);
  if (!condicao) return lista;
  if (pincel.condicao === "procedimento" && !pincel.procedimento?.nome.trim()) return lista;
  if (dente === 0 && condicao.alvo !== "regiao" && condicao.alvo !== "livre") return lista;
  if (dente !== 0 && condicao.alvo === "regiao") return lista;
  const estado = estadoDa(pincel.condicao, pincel.estado);

  if (condicao.alvo === "face") {
    if (!face) return lista;
    const mesma = lista.find((marcacao) => marcacao.dente === dente && mesmoTipo(marcacao, pincel) && marcacao.estado === estado);

    if (modo === "desmarcar") {
      if (!mesma?.faces.includes(face)) return lista;
      return semFacesVazias(lista.map((marcacao) => (marcacao === mesma ? { ...marcacao, faces: marcacao.faces.filter((item) => item !== face) } : marcacao)));
    }

    if (mesma?.faces.includes(face)) return lista;
    // Uma face = uma condição: tira a face de onde estava
    const semAFace = semFacesVazias(
      lista.map((marcacao) => (marcacao.dente === dente && marcacao !== mesma && marcacao.faces.includes(face) ? { ...marcacao, faces: marcacao.faces.filter((item) => item !== face) } : marcacao)),
    );
    if (mesma) return semAFace.map((marcacao) => (marcacao.id === mesma.id ? { ...marcacao, faces: [...marcacao.faces, face] } : marcacao));
    return [...semAFace, novaMarcacao(pincel, dente, [face])];
  }

  // Dente inteiro, boca toda ou arcada
  const existente = lista.find((marcacao) => mesmoLugar(marcacao, dente, regiao) && mesmoTipo(marcacao, pincel));
  if (modo === "desmarcar") return existente ? lista.filter((marcacao) => marcacao.id !== existente.id) : lista;
  if (existente) {
    if (existente.estado === estado) return lista;
    const nova = novaMarcacao(pincel, dente, [], regiao);
    return lista.map((marcacao) => (marcacao.id === existente.id ? { ...marcacao, estado, realizadaEm: nova.realizadaEm, externo: nova.externo } : marcacao));
  }
  return [...lista, novaMarcacao(pincel, dente, [], regiao)];
}

/** A fazer ↔ feito (guarda a data em que foi feito). */
export function definirEstado(lista: Marcacao[], ids: Set<string>, estado: Estado, data?: string): Marcacao[] {
  const hoje = hojeIso();
  return lista.map((marcacao) =>
    ids.has(marcacao.id) && !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado
      ? { ...marcacao, estado, realizadaEm: estado === "realizado" ? data || marcacao.realizadaEm || hoje : "", externo: estado === "realizado" ? marcacao.externo : false }
      : marcacao,
  );
}

/** Ordena para listas: gerais (boca toda) primeiro, depois por dente e pela condição. */
export function ordenarMarcacoes(lista: Marcacao[]): Marcacao[] {
  return [...lista].sort((a, b) => a.dente - b.dente || nomeDaMarcacao(a).localeCompare(nomeDaMarcacao(b)));
}

/** "O, M" na ordem certa. */
export const ORDEM_FACES: Face[] = ["O", "M", "D", "V", "L"];

/** Nome do que foi marcado: "Cárie", "Limpeza", "Gengivectomia"... */
export function nomeDaMarcacao(marcacao: Marcacao): string {
  if (marcacao.condicao === "procedimento") return marcacao.procedimento || "Procedimento";
  return CONDICAO_POR_ID.get(marcacao.condicao)?.nome ?? "Marcação";
}

/** "Boca toda", "Arcada superior" ou "Dente 16". */
export function lugarDaMarcacao(marcacao: Marcacao): string {
  return marcacao.dente === 0 ? REGIOES[marcacao.regiao ?? "boca"].nome : `Dente ${marcacao.dente}`;
}

/** Nome completo do lugar ("1º molar superior direito" ou "Boca toda"). */
export const nomeDoLugar = (marcacao: Marcacao) => nomeDoDente(marcacao.dente, marcacao.regiao ?? "boca");

/** "Cárie OM no 16" · "Limpeza (boca toda)" — texto curto de uma marcação. */
export function descreverMarcacao(marcacao: Marcacao, letra: (face: Face) => string): string {
  const nome = nomeDaMarcacao(marcacao);
  if (marcacao.dente === 0) return `${nome} (${REGIOES[marcacao.regiao ?? "boca"].nome.toLowerCase()})`;
  const faces = ORDEM_FACES.filter((face) => marcacao.faces.includes(face)).map(letra);
  return `${nome}${faces.length ? ` ${faces.join("")}` : ""} no ${marcacao.dente}`;
}

/** "Feito em 12/03/2024 · outro consultório" / "Marcado em ..." */
export function quandoDaMarcacao(marcacao: Marcacao, dataBr: (iso: string) => string): string {
  if (marcacao.estado === "realizado" && marcacao.realizadaEm) return `Feito em ${dataBr(marcacao.realizadaEm)}${marcacao.externo ? " · outro consultório" : ""}`;
  if (marcacao.estado === "realizado" && marcacao.externo) return "Feito em outro consultório";
  return marcacao.criadaEm ? `Marcado em ${dataBr(marcacao.criadaEm)}` : "";
}

/* ------------------------------------------------------------------ */
/* Lançar procedimentos (Evolução → odontograma)                       */
/* ------------------------------------------------------------------ */

/** Nome do procedimento → condição do odontograma (quando combina). */
const PALAVRAS: [CondicaoId, string[]][] = [
  ["canal", ["canal", "endodon"]],
  ["extracao", ["extracao", "exodon", "extrair"]],
  ["implante", ["implante"]],
  ["protese", ["protese", "coroa", "ponte"]],
  ["limpeza", ["limpeza", "profilax"]],
  ["clareamento", ["clarea"]],
];

export function condicaoPeloNome(nome: string): CondicaoId | null {
  const limpo = semAcento(nome);
  return PALAVRAS.find(([, palavras]) => palavras.some((palavra) => limpo.includes(palavra)))?.[0] ?? null;
}

/**
 * Lança procedimentos como FEITOS na data informada:
 *   - nos dentes informados (ou na boca toda, se não tiver dente)
 *   - "Extração", "Implante", "Limpeza"... viram a condição certa; o resto vira procedimento com o nome
 */
export function lancarProcedimentos(lista: Marcacao[], itens: ProcedimentoEscolhido[], dentes: number[], data: string): Marcacao[] {
  let resultado = lista;
  for (const item of itens) {
    const condicao = condicaoPeloNome(item.nome);
    const alvo = condicao ? CONDICAO_POR_ID.get(condicao)?.alvo : null;
    const pincel: Pincel =
      condicao && ((alvo === "dente" && dentes.length > 0) || alvo === "regiao")
        ? { condicao, estado: "realizado", data }
        : { condicao: "procedimento", estado: "realizado", data, procedimento: item };
    const lugares = CONDICAO_POR_ID.get(pincel.condicao)?.alvo === "regiao" || dentes.length === 0 ? [0] : dentes;
    for (const dente of lugares) resultado = aplicar(resultado, dente, pincel, null, "marcar", dente === 0 ? "boca" : null);
  }
  return resultado;
}
