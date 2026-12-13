import {
  deleteDoc as deleteDocFirestore,
  doc,
  setDoc as setDocFirestore,
  updateDoc as updateDocFirestore,
  writeBatch as writeBatchFirestore,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type WithFieldValue,
  type WriteBatch,
} from "firebase/firestore";
import { gravacaoComecou, gravacaoTerminou, useSincronizacao } from "@/stores/sincronizacao.store";
import { notificar } from "@/utils/notificar";

/*
 * Gravações que funcionam com e sem internet.
 *
 * São as mesmas funções do Firestore (setDoc, updateDoc, deleteDoc, addDoc,
 * writeBatch), com o mesmo jeito de usar. A diferença:
 *
 * - O Firestore original só "termina" o await quando a NUVEM confirma.
 *   Sem internet, o botão "Salvar" ficaria girando para sempre.
 * - Aqui, a gravação vai para o banco do computador na hora e o await
 *   termina logo. O envio para a nuvem continua por trás e acontece sozinho
 *   quando a internet voltar.
 * - Se a nuvem recusar algo depois (ex.: sem permissão), aparece um aviso.
 *
 * Os services importam daqui em vez de "firebase/firestore" para gravar.
 */

/** Com internet, quanto esperamos a confirmação da nuvem antes de seguir. */
const ESPERA_COM_INTERNET_MS = 2500;

function avisarFalhaTardia(erro: unknown) {
  notificar.falha(erro, "Uma alteração não foi aceita pela nuvem");
}

/**
 * Devolve uma promessa que termina:
 * - na hora, se estiver sem internet (já está salvo no computador);
 * - quando a nuvem confirmar, se estiver com internet;
 * - em 2,5 s no máximo, se a internet estiver lenta ou "conectada sem internet".
 */
function semTravar<T>(escrita: Promise<T>, padrao: T): Promise<T> {
  gravacaoComecou();
  const confirmada = escrita.then(
    (valor) => {
      gravacaoTerminou();
      return valor;
    },
    (erro: unknown) => {
      gravacaoTerminou();
      throw erro;
    },
  );

  if (!useSincronizacao.getState().online) {
    confirmada.catch(avisarFalhaTardia);
    return Promise.resolve(padrao);
  }

  return new Promise<T>((resolver, rejeitar) => {
    let seguiu = false;
    const espera = window.setTimeout(() => {
      seguiu = true;
      resolver(padrao);
    }, ESPERA_COM_INTERNET_MS);
    confirmada.then(
      (valor) => {
        if (seguiu) return;
        window.clearTimeout(espera);
        resolver(valor);
      },
      (erro: unknown) => {
        if (seguiu) return avisarFalhaTardia(erro);
        window.clearTimeout(espera);
        rejeitar(erro);
      },
    );
  });
}

/* ---------- Quem quer saber das gravações (ex.: registro de acessos da LGPD) ---------- */

export type TipoGravacao = "salvou" | "editou" | "apagou";
type Observador = (caminho: string, tipo: TipoGravacao, dados: unknown) => void;
const observadores = new Set<Observador>();

/** Avisa a cada gravação feita pelo sistema. Devolve a função para parar. */
export function aoGravar(observador: Observador): () => void {
  observadores.add(observador);
  return () => observadores.delete(observador);
}

function avisar(referencia: unknown, tipo: TipoGravacao, dados?: unknown) {
  const caminho = (referencia as { path?: unknown } | null)?.path;
  if (typeof caminho !== "string") return;
  for (const observador of observadores) {
    try {
      observador(caminho, tipo, dados);
    } catch {
      /* quem observa nunca atrapalha a gravação */
    }
  }
}

/* ---------- As mesmas funções do Firestore ---------- */

type Qualquer = (...argumentos: unknown[]) => Promise<void>;

export const setDoc: typeof setDocFirestore = ((...argumentos: unknown[]) => {
  avisar(argumentos[0], "salvou", argumentos[1]);
  return semTravar((setDocFirestore as unknown as Qualquer)(...argumentos), undefined);
}) as typeof setDocFirestore;

export const updateDoc: typeof updateDocFirestore = ((...argumentos: unknown[]) => {
  avisar(argumentos[0], "editou", argumentos[1]);
  return semTravar((updateDocFirestore as unknown as Qualquer)(...argumentos), undefined);
}) as typeof updateDocFirestore;

export const deleteDoc: typeof deleteDocFirestore = ((...argumentos: unknown[]) => {
  avisar(argumentos[0], "apagou");
  return semTravar((deleteDocFirestore as unknown as Qualquer)(...argumentos), undefined);
}) as typeof deleteDocFirestore;

/** Igual ao addDoc, mas o id é criado no computador (funciona sem internet). */
export function addDoc<AppModelType, DbModelType extends DocumentData>(
  referencia: CollectionReference<AppModelType, DbModelType>,
  dados: WithFieldValue<AppModelType>,
): Promise<DocumentReference<AppModelType, DbModelType>> {
  const novo = doc(referencia);
  avisar(novo, "salvou", dados);
  return semTravar(setDocFirestore(novo, dados), undefined).then(() => novo);
}

/** Igual ao writeBatch: o commit() também não trava sem internet. */
export function writeBatch(firestore: Firestore): WriteBatch {
  const lote = writeBatchFirestore(firestore);
  const commitOriginal = lote.commit.bind(lote);
  const setOriginal = lote.set.bind(lote) as unknown as (...argumentos: unknown[]) => WriteBatch;
  const updateOriginal = lote.update.bind(lote) as unknown as (...argumentos: unknown[]) => WriteBatch;
  const deleteOriginal = lote.delete.bind(lote) as unknown as (...argumentos: unknown[]) => WriteBatch;
  lote.set = ((...argumentos: unknown[]) => (avisar(argumentos[0], "salvou", argumentos[1]), setOriginal(...argumentos))) as WriteBatch["set"];
  lote.update = ((...argumentos: unknown[]) => (avisar(argumentos[0], "editou", argumentos[1]), updateOriginal(...argumentos))) as WriteBatch["update"];
  lote.delete = ((...argumentos: unknown[]) => (avisar(argumentos[0], "apagou"), deleteOriginal(...argumentos))) as WriteBatch["delete"];
  lote.commit = () => semTravar(commitOriginal(), undefined);
  return lote;
}
