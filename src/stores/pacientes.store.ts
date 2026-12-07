import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { db } from "@/services/firebase/conexao";
import { lerPaciente, type Paciente } from "@/services/pacientes.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Resumo dos pacientes para o painel (sexo, faixa etária e situação).
 *
 * Lê consultorios/{id}/pacientes em tempo real: quando a tela de cadastro
 * de pacientes existir, cadastrou/editou/excluiu → o gráfico muda na hora.
 *
 * Campos esperados em cada paciente:
 *   sexo: "feminino" | "masculino" | "outro"
 *   nascimento: "AAAA-MM-DD"
 *   ativo: true | false
 */
export interface ContagemSexo {
  feminino: number;
  masculino: number;
  outro: number;
}

export interface ContagemFaixas {
  crianca: number;
  adolescente: number;
  adulto: number;
  idoso: number;
}

export interface ContagemSituacao {
  ativos: number;
  inativos: number;
}

export interface ResumoPacientes {
  carregando: boolean;
  total: number;
  sexo: ContagemSexo;
  faixas: ContagemFaixas;
  situacao: ContagemSituacao;
}

const VAZIO: ResumoPacientes = {
  carregando: true,
  total: 0,
  sexo: { feminino: 0, masculino: 0, outro: 0 },
  faixas: { crianca: 0, adolescente: 0, adulto: 0, idoso: 0 },
  situacao: { ativos: 0, inativos: 0 },
};

export const useResumoPacientes = create<ResumoPacientes>(() => VAZIO);

/** Lista completa dos pacientes (tela de cadastro, agenda, orçamentos...). */
export const usePacientes = create<{ carregando: boolean; pacientes: Paciente[] }>(() => ({
  carregando: true,
  pacientes: [],
}));

const ordemAlfabetica = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

/** Idade completa em anos a partir de "AAAA-MM-DD". */
function idade(nascimento: unknown): number | null {
  if (typeof nascimento !== "string") return null;
  const [ano, mes, dia] = nascimento.split("-").map(Number);
  if (!ano || !mes || !dia) return null;
  const hoje = new Date();
  let anos = hoje.getFullYear() - ano;
  if (hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < dia)) anos -= 1;
  return anos >= 0 ? anos : null;
}

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useResumoPacientes.setState(VAZIO);
  usePacientes.setState({ carregando: true, pacientes: [] });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "pacientes"),
    (instantaneo) => {
      const resumo: ResumoPacientes = {
        carregando: false,
        total: instantaneo.size,
        sexo: { feminino: 0, masculino: 0, outro: 0 },
        faixas: { crianca: 0, adolescente: 0, adulto: 0, idoso: 0 },
        situacao: { ativos: 0, inativos: 0 },
      };

      for (const documento of instantaneo.docs) {
        const paciente = documento.data();

        if (paciente.sexo === "feminino") resumo.sexo.feminino += 1;
        else if (paciente.sexo === "masculino") resumo.sexo.masculino += 1;
        else resumo.sexo.outro += 1;

        // Faixas do ECA (até 11 / 12 a 17) e do Estatuto da Pessoa Idosa (60+)
        const anos = idade(paciente.nascimento);
        if (anos !== null) {
          if (anos <= 11) resumo.faixas.crianca += 1;
          else if (anos <= 17) resumo.faixas.adolescente += 1;
          else if (anos <= 59) resumo.faixas.adulto += 1;
          else resumo.faixas.idoso += 1;
        }

        if (paciente.ativo === false) resumo.situacao.inativos += 1;
        else resumo.situacao.ativos += 1;
      }

      useResumoPacientes.setState(resumo);

      const lista = instantaneo.docs.map((documento) => lerPaciente(documento.id, documento.data()));
      lista.sort((a, b) => ordemAlfabetica.compare(a.nome, b.nome));
      usePacientes.setState({ carregando: false, pacientes: lista });
    },
    (erro) => {
      console.warn("Não consegui ler os pacientes:", erro);
      useResumoPacientes.setState({ ...VAZIO, carregando: false });
      usePacientes.setState({ carregando: false, pacientes: [] });
    },
  );
}

useAuthStore.subscribe((estado) => {
  const uid = estado.consultorio?.id ?? null;
  if (uid === uidAtual) return;
  uidAtual = uid;
  acompanhar(uid);
});

// Se alguém já estiver logado quando este arquivo carregar, começa já.
uidAtual = useAuthStore.getState().consultorio?.id ?? null;
if (uidAtual) acompanhar(uidAtual);
