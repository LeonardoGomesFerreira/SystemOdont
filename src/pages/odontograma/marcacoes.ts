/**
 * Regras de marcação do odontograma (funções puras: recebem a lista e
 * devolvem uma lista NOVA — fácil de desfazer).
 */
import { CONDICAO_POR_ID, type CondicaoId, type Estado, type Face } from "@/constants/odontograma";
import type { Marcacao } from "@/services/odontogramas.service";
import { hojeIso } from "@/utils/datas";

const novoId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** "marcar" e "desmarcar" não alternam: servem para pintar arrastando. */
export type ModoPintura = "marcar" | "desmarcar";

export const marcacoesDoDente = (lista: Marcacao[], dente: number) => lista.filter((marcacao) => marcacao.dente === dente);

/** Qual condição está pintada nesta face (ou null). */
export function marcacaoDaFace(lista: Marcacao[], dente: number, face: Face): Marcacao | null {
  return lista.find((marcacao) => marcacao.dente === dente && marcacao.faces.includes(face)) ?? null;
}

const estadoDa = (condicaoId: CondicaoId, estado: Estado): Estado => {
  const condicao = CONDICAO_POR_ID.get(condicaoId);
  return condicao?.semEstado ? condicao.estadoPadrao : estado;
};

const semFacesVazias = (lista: Marcacao[]) => lista.filter((marcacao) => CONDICAO_POR_ID.get(marcacao.condicao)?.alvo !== "face" || marcacao.faces.length > 0);

/** A ferramenta já está aplicada aqui? (decide se o primeiro clique marca ou desmarca) */
export function estaMarcado(lista: Marcacao[], dente: number, condicaoId: CondicaoId, estado: Estado, face: Face | null): boolean {
  const condicao = CONDICAO_POR_ID.get(condicaoId);
  if (!condicao) return false;
  const estadoFinal = estadoDa(condicaoId, estado);
  if (condicao.alvo === "face") {
    return face !== null && lista.some((marcacao) => marcacao.dente === dente && marcacao.condicao === condicaoId && marcacao.estado === estadoFinal && marcacao.faces.includes(face));
  }
  return lista.some((marcacao) => marcacao.dente === dente && marcacao.condicao === condicaoId && marcacao.estado === estadoFinal);
}

/**
 * Aplica a ferramenta num dente/face.
 * - Condição de FACE: pinta a face (uma face tem uma condição só) ou despinta.
 * - Condição de DENTE: marca (ou troca o estado) ou desmarca.
 */
export function aplicar(lista: Marcacao[], dente: number, condicaoId: CondicaoId, estado: Estado, face: Face | null, modo: ModoPintura): Marcacao[] {
  const condicao = CONDICAO_POR_ID.get(condicaoId);
  if (!condicao) return lista;
  const estadoFinal = estadoDa(condicaoId, estado);
  const hoje = hojeIso();
  const nova = (faces: Face[]): Marcacao => ({ id: novoId(), dente, condicao: condicaoId, faces, estado: estadoFinal, observacao: "", criadaEm: hoje, realizadaEm: estadoFinal === "realizado" ? hoje : "" });

  if (condicao.alvo === "face") {
    if (!face) return lista;
    const mesma = lista.find((marcacao) => marcacao.dente === dente && marcacao.condicao === condicaoId && marcacao.estado === estadoFinal);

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
    return [...semAFace, nova([face])];
  }

  // Condição do dente inteiro
  const existente = lista.find((marcacao) => marcacao.dente === dente && marcacao.condicao === condicaoId);
  if (modo === "desmarcar") return existente ? lista.filter((marcacao) => marcacao.id !== existente.id) : lista;
  if (existente) {
    if (existente.estado === estadoFinal) return lista;
    return lista.map((marcacao) => (marcacao.id === existente.id ? { ...marcacao, estado: estadoFinal, realizadaEm: estadoFinal === "realizado" ? hoje : "" } : marcacao));
  }
  return [...lista, nova([])];
}

/** A fazer ↔ feito (guarda a data em que foi feito). */
export function definirEstado(lista: Marcacao[], ids: Set<string>, estado: Estado): Marcacao[] {
  const hoje = hojeIso();
  return lista.map((marcacao) =>
    ids.has(marcacao.id) && !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado
      ? { ...marcacao, estado, realizadaEm: estado === "realizado" ? marcacao.realizadaEm || hoje : "" }
      : marcacao,
  );
}

/** Ordena para listas: por dente e depois pela condição. */
export function ordenarMarcacoes(lista: Marcacao[]): Marcacao[] {
  return [...lista].sort((a, b) => a.dente - b.dente || a.condicao.localeCompare(b.condicao));
}

/** "O, M" na ordem certa. */
export const ORDEM_FACES: Face[] = ["O", "M", "D", "V", "L"];

/** "Cárie O M no 16" — texto curto de uma marcação. */
export function descreverMarcacao(marcacao: Marcacao, letra: (face: Face) => string): string {
  const condicao = CONDICAO_POR_ID.get(marcacao.condicao)?.nome ?? "Marcação";
  const faces = ORDEM_FACES.filter((face) => marcacao.faces.includes(face)).map(letra);
  return `${condicao}${faces.length ? ` ${faces.join("")}` : ""} no ${marcacao.dente}`;
}
