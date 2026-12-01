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

/* ---------- As mesmas funções do Firestore ---------- */

type Qualquer = (...argumentos: unknown[]) => Promise<void>;

export const setDoc: typeof setDocFirestore = ((...argumentos: unknown[]) =>
  semTravar((setDocFirestore as unknown as Qualquer)(...argumentos), undefined)) as typeof setDocFirestore;

export const updateDoc: typeof updateDocFirestore = ((...argumentos: unknown[]) =>
  semTravar((updateDocFirestore as unknown as Qualquer)(...argumentos), undefined)) as typeof updateDocFirestore;

export const deleteDoc: typeof deleteDocFirestore = ((...argumentos: unknown[]) =>
  semTravar((deleteDocFirestore as unknown as Qualquer)(...argumentos), undefined)) as typeof deleteDocFirestore;

/** Igual ao addDoc, mas o id é criado no computador (funciona sem internet). */
export function addDoc<AppModelType, DbModelType extends DocumentData>(
  referencia: CollectionReference<AppModelType, DbModelType>,
  dados: WithFieldValue<AppModelType>,
): Promise<DocumentReference<AppModelType, DbModelType>> {
  const novo = doc(referencia);
  return semTravar(setDocFirestore(novo, dados), undefined).then(() => novo);
}

/** Igual ao writeBatch: o commit() também não trava sem internet. */
export function writeBatch(firestore: Firestore): WriteBatch {
  const lote = writeBatchFirestore(firestore);
  const commitOriginal = lote.commit.bind(lote);
  lote.commit = () => semTravar(commitOriginal(), undefined);
  return lote;
}
