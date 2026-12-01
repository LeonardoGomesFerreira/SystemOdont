/**
 * Pacientes da clínica — ficam em usuarios/{id}/pacientes.
 *
 * Como nos serviços, as funções não esperam o servidor: a tela atualiza
 * na hora (até sem internet) e o Firestore sincroniza sozinho.
 */
import { doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { setDoc, updateDoc, writeBatch } from "@/services/firebase/gravacao";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";

export type Sexo = "feminino" | "masculino" | "outro";

export interface Endereco {
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export interface Paciente {
  id: string;
  nome: string;
  cpf: string;
  rg: string;
  /** "AAAA-MM-DD" ou "" */
  nascimento: string;
  sexo: Sexo;
  ativo: boolean;
  telefone: string;
  email: string;
  /** Para menores de idade (ou quem precisar de acompanhante). */
  responsavelNome: string;
  responsavelTelefone: string;
  endereco: Endereco;
  observacoes: string;
  /** Data de cadastro (null enquanto o servidor não confirmou). */
  criadoEm: Date | null;
}

export type DadosPaciente = Omit<Paciente, "id" | "criadoEm">;

export const ENDERECO_VAZIO: Endereco = { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" };

const COLECAO = "pacientes";

/** Converte o que veio do Firestore num Paciente completo (campos faltando viram vazio). */
export function lerPaciente(id: string, dados: Record<string, unknown>): Paciente {
  const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");
  const endereco = (dados.endereco ?? {}) as Record<string, unknown>;
  const sexo = dados.sexo === "feminino" || dados.sexo === "masculino" ? dados.sexo : "outro";
  const criado = dados.criadoEm as Timestamp | null | undefined;
  return {
    id,
    nome: texto(dados.nome) || "Sem nome",
    cpf: texto(dados.cpf),
    rg: texto(dados.rg),
    nascimento: texto(dados.nascimento),
    sexo,
    ativo: dados.ativo !== false,
    telefone: texto(dados.telefone),
    email: texto(dados.email),
    responsavelNome: texto(dados.responsavelNome),
    responsavelTelefone: texto(dados.responsavelTelefone),
    endereco: {
      cep: texto(endereco.cep),
      logradouro: texto(endereco.logradouro),
      numero: texto(endereco.numero),
      complemento: texto(endereco.complemento),
      bairro: texto(endereco.bairro),
      cidade: texto(endereco.cidade),
      uf: texto(endereco.uf),
    },
    observacoes: texto(dados.observacoes),
    criadoEm: criado && typeof criado.toDate === "function" ? criado.toDate() : null,
  };
}

export function criarPaciente(dados: DadosPaciente): { id: string; gravacao: Promise<void> } {
  const referencia = doc(minhaColecao(COLECAO));
  const gravacao = setDoc(referencia, { ...dados, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() });
  return { id: referencia.id, gravacao };
}

export function atualizarPaciente(id: string, dados: DadosPaciente): Promise<void> {
  return updateDoc(doc(minhaColecao(COLECAO), id), { ...dados, atualizadoEm: serverTimestamp() });
}

/** Marca vários como ativos ou inativos de uma vez. */
export function definirSituacao(ids: string[], ativo: boolean): Promise<void> {
  const lote = writeBatch(db);
  for (const id of ids) lote.update(doc(minhaColecao(COLECAO), id), { ativo, atualizadoEm: serverTimestamp() });
  return lote.commit();
}

/** Exclui vários de uma vez (tudo ou nada). */
export function excluirPacientes(pacientes: Paciente[]): Promise<void> {
  const lote = writeBatch(db);
  for (const paciente of pacientes) lote.delete(doc(minhaColecao(COLECAO), paciente.id));
  return lote.commit();
}

/** "Desfazer": devolve os pacientes excluídos com o MESMO id e a data de cadastro original. */
export function restaurarPacientes(pacientes: Paciente[]): Promise<void> {
  const lote = writeBatch(db);
  for (const { id, criadoEm, ...dados } of pacientes) {
    lote.set(doc(minhaColecao(COLECAO), id), {
      ...dados,
      criadoEm: criadoEm ?? serverTimestamp(),
      atualizadoEm: serverTimestamp(),
    });
  }
  return lote.commit();
}
