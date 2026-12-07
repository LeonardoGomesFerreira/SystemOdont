import { useEffect, useState } from "react";
import type { Tratamento } from "@/stores/perfil.store";

/**
 * Saudação do Dashboard. Regras (a primeira que bater vale):
 *
 *   configuracao  → acabou de completar os primeiros passos   "Tudo pronto para começar!"
 *   cadastro      → acabou de cadastrar o 1º paciente         "Ótimo começo!"
 *   primeira      → primeiro login (conta nova)               "Seja bem-vindo ao SystemOdont!"
 *   90+ dias fora                                             "É muito bom ter você de volta!"
 *   60+ dias fora                                             "Vamos retomar nossa rotina?"
 *   30+ dias fora                                             "Que bom ter você de volta!"
 *   15+ dias fora                                             "Bem-vindo de volta!"
 *   7+ dias fora                                              "Sentimos sua falta!"
 *   1+ dia fora (pulou pelo menos um dia)                     "Que bom ter você novamente!"
 *   rotina        → usa todo dia                              "Bom dia / Boa tarde / Boa noite!"
 *
 * "Dias fora" = dias inteiros sem abrir o sistema neste computador/navegador
 * (usou ontem e hoje = 0; usou anteontem e hoje = 1).
 */
export type TipoBoasVindas = "configuracao" | "cadastro" | "primeira" | "ausente" | "rotina";

interface Visita {
  tipo: "primeira" | "ausente" | "rotina";
  diasFora: number;
  /** Os primeiros passos já estavam concluídos quando a pessoa abriu o Dashboard */
  configuradoAntes: boolean;
}

export interface BoasVindas {
  tipo: TipoBoasVindas;
  diasFora: number;
}

const DIA = 86_400_000;
const CONTA_NOVA = 3 * DIA;

const chaveVisita = (uid: string) => `systemodont:ultima-visita:${uid}`;
const chaveCadastro = (uid: string) => `systemodont:saudou-primeiro-cadastro:${uid}`;
const chaveConfiguracao = (uid: string) => `systemodont:saudou-configuracao:${uid}`;

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}
function gravar(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    /* sem armazenamento: só não lembra */
  }
}

/** Dias corridos entre duas datas, pelo calendário (meia-noite a meia-noite). */
function diasDeCalendario(de: number, ate: number): number {
  const inicio = new Date(de);
  const fim = new Date(ate);
  const a = Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
  const b = Date.UTC(fim.getFullYear(), fim.getMonth(), fim.getDate());
  return Math.round((b - a) / DIA);
}

// Calculado uma vez por sessão: voltar ao Dashboard não troca a saudação
const visitas = new Map<string, Visita>();

function registrarVisita(uid: string, contaCriadaEm: string | undefined, configuradoAntes: boolean): Visita {
  const agora = Date.now();
  const guardado = ler(chaveVisita(uid));
  gravar(chaveVisita(uid), String(agora));
  const anterior = guardado ? Number(guardado) || null : null;

  if (anterior === null) {
    const criada = contaCriadaEm ? Date.parse(contaCriadaEm) : NaN;
    // Conta antiga num computador novo não é "primeira vez"
    const primeira = !Number.isNaN(criada) && agora - criada < CONTA_NOVA;
    return { tipo: primeira ? "primeira" : "rotina", diasFora: 0, configuradoAntes };
  }
  const diasFora = Math.max(0, diasDeCalendario(anterior, agora) - 1);
  return { tipo: diasFora >= 1 ? "ausente" : "rotina", diasFora, configuradoAntes };
}

interface Entrada {
  uid: string | undefined;
  contaCriadaEm: string | undefined;
  /** Ainda carregando pacientes/serviços/agenda */
  carregando: boolean;
  totalPacientes: number;
  /** Todos os primeiros passos feitos agora */
  configurado: boolean;
  /** Os primeiros passos já tinham sido concluídos antes (fica guardado) */
  configuradoAntes: boolean;
}

export function useBoasVindas({ uid, contaCriadaEm, carregando, totalPacientes, configurado, configuradoAntes }: Entrada): BoasVindas {
  const [visita] = useState<Visita>(() => {
    if (!uid) return { tipo: "rotina", diasFora: 0, configuradoAntes: true };
    const pronta = visitas.get(uid) ?? registrarVisita(uid, contaCriadaEm, configuradoAntes);
    visitas.set(uid, pronta);
    return pronta;
  });
  // Os "acontecimentos" (1º cadastro, tudo configurado) aparecem uma vez só
  const [evento, setEvento] = useState<"configuracao" | "cadastro" | null>(null);

  useEffect(() => {
    if (!uid || carregando || evento) return;
    if (configurado && !visita.configuradoAntes && !ler(chaveConfiguracao(uid))) {
      gravar(chaveConfiguracao(uid), "1");
      setEvento("configuracao");
    } else if (totalPacientes === 1 && !ler(chaveCadastro(uid))) {
      gravar(chaveCadastro(uid), "1");
      setEvento("cadastro");
    }
  }, [uid, carregando, evento, configurado, totalPacientes, visita.configuradoAntes]);

  if (evento) return { tipo: evento, diasFora: visita.diasFora };
  return { tipo: visita.tipo, diasFora: visita.diasFora };
}

/** "há 12 dias", "há mais de um mês (45 dias)" */
function tempoFora(dias: number): string {
  if (dias >= 365) return `há mais de um ano (${dias} dias)`;
  if (dias >= 60) return `há ${Math.floor(dias / 30)} meses (${dias} dias)`;
  if (dias >= 30) return `há mais de um mês (${dias} dias)`;
  return `há ${dias} dias`;
}

/** Frases prontas. Usa feminino/masculino quando o perfil tem "Dra."/"Dr.". */
export function textosBoasVindas(boasVindas: BoasVindas, momento: string, apelido: string, tratamento: Tratamento) {
  const nome = apelido ? `, ${apelido}` : "";
  const genero = (masculino: string, feminino: string, neutro: string) => (tratamento === "Dra." ? feminino : tratamento === "Dr." ? masculino : neutro);
  const { diasFora } = boasVindas;
  const rotina = "Aqui estão os números do dia, o perfil dos pacientes e os atalhos para o que você mais usa.";
  const voltou = `Sua última visita foi ${tempoFora(diasFora + 1)}. Tudo continua salvo: veja como estão a agenda e os números da clínica.`;

  switch (boasVindas.tipo) {
    case "configuracao":
      return {
        titulo: `Tudo pronto para começar${nome}!`,
        texto: "Pacientes, serviços e agenda configurados. A partir de agora, os números da clínica aparecem aqui.",
        mostrarMomento: true,
        emoji: "🚀",
      };
    case "cadastro":
      return {
        titulo: `Ótimo começo${nome}!`,
        texto: "Seu primeiro paciente já está no sistema. Que tal cadastrar os serviços e marcar a primeira consulta?",
        mostrarMomento: true,
        emoji: "🎉",
      };
    case "primeira":
      return {
        titulo: `${genero("Seja bem-vindo", "Seja bem-vinda", "Boas-vindas")} ao SystemOdont${nome}!`,
        texto: "Este é o painel da sua clínica. Siga os primeiros passos aqui embaixo: em poucos minutos está tudo pronto.",
        mostrarMomento: true,
        emoji: "👋",
      };
    case "ausente":
      if (diasFora >= 90) return { titulo: `É muito bom ter você de volta${nome}!`, texto: voltou, mostrarMomento: true, emoji: "🤗" };
      if (diasFora >= 60) return { titulo: `Vamos retomar nossa rotina${nome}?`, texto: voltou, mostrarMomento: true, emoji: "💪" };
      if (diasFora >= 30) return { titulo: `Que bom ter você de volta${nome}!`, texto: voltou, mostrarMomento: true, emoji: "😄" };
      if (diasFora >= 15) return { titulo: `${genero("Bem-vindo de volta", "Bem-vinda de volta", "Que bom te ver de volta")}${nome}!`, texto: voltou, mostrarMomento: true, emoji: "👋" };
      if (diasFora >= 7) return { titulo: `Sentimos sua falta${nome}!`, texto: voltou, mostrarMomento: true, emoji: "💛" };
      return { titulo: `Que bom ter você novamente${nome}!`, texto: rotina, mostrarMomento: true, emoji: "👋" };
    default:
      // A saudação da hora vira o título; em cima fica só a data
      return { titulo: `${momento}${nome}!`, texto: rotina, mostrarMomento: false, emoji: "👋" };
  }
}
