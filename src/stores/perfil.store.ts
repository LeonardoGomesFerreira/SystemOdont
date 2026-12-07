import { doc, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { db } from "@/services/firebase/conexao";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Perfil de quem está logado (usuarios/{id}: nome, foto, CRO...) e os dados
 * da clínica, que agora são do CONSULTÓRIO (consultorios/{id}: nome, logo,
 * endereço) e iguais para toda a equipe.
 * Fica "escutando" o Firestore: se algo mudar (nome, logo da clínica...),
 * o menu, o painel e a impressão dos documentos se atualizam sozinhos.
 */
export interface DadosClinica {
  cnpj: string;
  telefone: string;
  whatsapp: string;
  email: string;
  site: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  /** Logo em imagem pequena (data URL), usada na impressão. */
  logo: string | null;
}

/** Como o nome aparece nos documentos: "Dra. Ana Souza". */
export type Tratamento = "" | "Dr." | "Dra.";

/** "Dra." + "Ana Souza" → "Dra. Ana Souza" (sem repetir se o nome já tiver o título). */
export function nomeComTratamento(tratamento: Tratamento, nome: string): string {
  const limpo = nome.trim().replace(/^(dra|dr)\.?\s+/i, "");
  return tratamento && limpo ? `${tratamento} ${limpo}` : nome.trim();
}

/** "Cirurgiã-Dentista" / "Cirurgião-Dentista" (pelo título ou pelo começo do nome). */
export function profissaoDe(tratamento: Tratamento, nome = ""): string {
  const feminino = tratamento === "Dra." || (!tratamento && /^dra\.?\s/i.test(nome.trim()));
  const masculino = tratamento === "Dr." || (!tratamento && /^dr\.?\s/i.test(nome.trim()));
  return feminino ? "Cirurgiã-Dentista" : masculino ? "Cirurgião-Dentista" : "Cirurgião(ã)-Dentista";
}

export interface EstadoPerfil {
  carregando: boolean;
  nome: string;
  /** Dr. / Dra. / sem título (aparece nos documentos e no cabeçalho). */
  tratamento: Tratamento;
  email: string;
  foto: string | null;
  especialidade: string;
  cro: string;
  telefone: string;
  /** Nome da clínica (aparece no menu e nos documentos). */
  clinica: string;
  dadosClinica: DadosClinica;
  /**
   * Dentista responsável pelo consultório (o dono). Receitas e atestados
   * gerados por quem não tem CRO (ex.: recepção) saem no nome dele.
   */
  responsavel: ResponsavelClinica;
}

export interface ResponsavelClinica {
  nome: string;
  tratamento: Tratamento;
  cro: string;
  especialidade: string;
}

export const CLINICA_VAZIA: DadosClinica = {
  cnpj: "",
  telefone: "",
  whatsapp: "",
  email: "",
  site: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
  logo: null,
};

const VAZIO: EstadoPerfil = {
  carregando: true,
  nome: "",
  tratamento: "",
  email: "",
  foto: null,
  especialidade: "",
  cro: "",
  telefone: "",
  clinica: "",
  dadosClinica: CLINICA_VAZIA,
  responsavel: { nome: "", tratamento: "", cro: "", especialidade: "" },
};

export const usePerfil = create<EstadoPerfil>(() => VAZIO);

let pararDeOuvir: Unsubscribe | null = null;
let pararDeOuvirConsultorio: Unsubscribe | null = null;

const lerTratamento = (valor: unknown): Tratamento => (valor === "Dr." || valor === "Dra." ? valor : "");

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor : "";
}

function lerClinica(bruto: unknown): DadosClinica {
  const dados = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const lido = Object.fromEntries(Object.keys(CLINICA_VAZIA).map((chave) => [chave, texto(dados[chave])])) as unknown as DadosClinica;
  return { ...lido, logo: texto(dados.logo) || null };
}

/** Endereço numa linha: "Rua X, 120 - Centro, Maringá/PR". */
export function enderecoDaClinica(dados: DadosClinica): string {
  const rua = [dados.logradouro, dados.numero].filter(Boolean).join(", ");
  const local = [dados.cidade, dados.uf].filter(Boolean).join("/");
  return [rua + (dados.complemento ? ` (${dados.complemento})` : ""), dados.bairro, local].filter(Boolean).join(" - ");
}

/** Liga/desliga a escuta do perfil conforme alguém entra ou sai. */
function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  const { clinica, dadosClinica, responsavel } = usePerfil.getState();
  usePerfil.setState({ ...VAZIO, clinica, dadosClinica, responsavel });
  if (!uid) return;

  const usuario = useAuthStore.getState().usuario as { displayName?: string | null; email?: string | null; photoURL?: string | null } | null;
  // Enquanto o Firestore responde, já mostra o que o login sabe
  usePerfil.setState({
    nome: usuario?.displayName ?? "",
    email: usuario?.email ?? "",
    foto: usuario?.photoURL ?? null,
  });

  pararDeOuvir = onSnapshot(
    doc(db, "usuarios", uid),
    (instantaneo) => {
      const dados = instantaneo.data() ?? {};
      const atual = usePerfil.getState();
      usePerfil.setState({
        carregando: false,
        nome: texto(dados.nome) || atual.nome,
        tratamento: lerTratamento(dados.tratamento),
        email: texto(dados.email) || atual.email,
        foto: texto(dados.foto) || atual.foto,
        especialidade: texto(dados.especialidade),
        cro: texto(dados.cro),
        telefone: texto(dados.telefone),
      });
    },
    (erro) => {
      console.warn("Não consegui ler o perfil:", erro);
      usePerfil.setState({ carregando: false });
    },
  );
}

/** Dados da clínica: vêm do consultório (iguais para toda a equipe). */
function acompanharConsultorio(consultorioId: string | null) {
  pararDeOuvirConsultorio?.();
  pararDeOuvirConsultorio = null;
  usePerfil.setState({ clinica: "", dadosClinica: CLINICA_VAZIA, responsavel: VAZIO.responsavel });
  if (!consultorioId) return;

  pararDeOuvirConsultorio = onSnapshot(
    doc(db, "consultorios", consultorioId),
    (instantaneo) => {
      const dados = instantaneo.data() ?? {};
      const responsavel = (dados.responsavel && typeof dados.responsavel === "object" ? dados.responsavel : {}) as Record<string, unknown>;
      usePerfil.setState({
        clinica: texto(dados.nome),
        dadosClinica: lerClinica(dados.dadosClinica),
        responsavel: {
          nome: texto(responsavel.nome),
          tratamento: lerTratamento(responsavel.tratamento),
          cro: texto(responsavel.cro),
          especialidade: texto(responsavel.especialidade),
        },
      });
    },
    (erro) => console.warn("Não consegui ler os dados da clínica:", erro),
  );
}

let consultorioAtual: string | null = null;
useAuthStore.subscribe((estado) => {
  const id = estado.consultorio?.id ?? null;
  if (id === consultorioAtual) return;
  consultorioAtual = id;
  acompanharConsultorio(id);
});
consultorioAtual = useAuthStore.getState().consultorio?.id ?? null;
if (consultorioAtual) acompanharConsultorio(consultorioAtual);

// Sempre que o login muda, o perfil acompanha.
let uidAtual: string | null = null;
useAuthStore.subscribe((estado) => {
  const uid = estado.usuario?.uid ?? null;
  if (uid === uidAtual) return;
  uidAtual = uid;
  acompanhar(uid);
});

// Se alguém já estiver logado quando este arquivo carregar, começa já.
uidAtual = useAuthStore.getState().usuario?.uid ?? null;
if (uidAtual) acompanhar(uidAtual);
