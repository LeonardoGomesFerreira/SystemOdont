import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { getVersion } from "@tauri-apps/api/app";
import { ProcurarAtualizacoes } from "@/components/layout/Atualizacao";
import { isTauri } from "@tauri-apps/api/core";
import {
  CalendarDays,
  CalendarRange,
  ClipboardList,
  Cloud,
  FileText,
  HeartPulse,
  Laptop,
  MessageCircle,
  ShieldCheck,
  Stethoscope,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { IMAGENS } from "@/constants/imagens";
import { CabecalhoAba, LinhaInfo, Secao } from "./Pecas";

const SUAVE = [0.22, 1, 0.36, 1] as const;

let versaoConhecida = "";

/** Versão do app (desktop) ou "web". Fica guardada depois da primeira vez. */
export async function carregarVersao(): Promise<string> {
  if (versaoConhecida) return versaoConhecida;
  versaoConhecida = isTauri() ? await getVersion().catch(() => "desconhecida") : "web";
  return versaoConhecida;
}

/** Texto para o suporte: versão, onde roda e a tela. */
export function informacoesDoSistema(): string {
  const plataforma = isTauri() ? "App para computador" : "Navegador";
  return [
    `SystemOdont ${versaoConhecida || "(versão carregando)"}`,
    `Onde: ${plataforma}`,
    `Sistema: ${navigator.userAgent}`,
    `Tela: ${window.screen.width}×${window.screen.height} · janela ${window.innerWidth}×${window.innerHeight}`,
    `Data: ${new Date().toLocaleString("pt-BR")}`,
  ].join("\n");
}

const MODULOS: { icone: LucideIcon; titulo: string; texto: string }[] = [
  { icone: Users, titulo: "Pacientes", texto: "Fichas completas, busca e situação" },
  { icone: CalendarDays, titulo: "Agenda", texto: "Linha do tempo, status e remarcação" },
  { icone: CalendarRange, titulo: "Calendário", texto: "Mês e semana, feriados e aniversários" },
  { icone: ClipboardList, titulo: "Anamnese", texto: "Histórico de saúde com alertas" },
  { icone: HeartPulse, titulo: "Prontuário", texto: "Odontograma pela idade e evolução" },
  { icone: FileText, titulo: "Orçamentos", texto: "Plano de tratamento, impressão e aprovação" },
  { icone: Wallet, titulo: "Financeiro", texto: "Faturamento, despesas e contas a pagar" },
  { icone: MessageCircle, titulo: "Chat", texto: "WhatsApp com o paciente dentro do sistema" },
  { icone: Stethoscope, titulo: "Serviços", texto: "Procedimentos e preços" },
];

/** Sobre o SystemOdont. */
export function AbaSobre() {
  const [versao, setVersao] = useState(versaoConhecida);
  useEffect(() => {
    void carregarVersao().then(setVersao);
  }, []);
  const desktop = isTauri();

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Sobre o SystemOdont" texto="O sistema de gestão da sua clínica odontológica." />

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }} className="relative overflow-hidden rounded-3xl border border-ouro/25 bg-linear-to-br from-elevado via-superficie to-fundo p-6">
        <div aria-hidden className="pointer-events-none absolute -top-20 -right-12 size-60 rounded-full bg-ouro/15 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 size-52 rounded-full bg-ciano/8 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <motion.img src={IMAGENS.logo} alt="" className="size-16 object-contain drop-shadow-[0_8px_24px_rgb(212_175_55/0.35)]" animate={{ y: [0, -4, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }} />
          <div className="min-w-0 flex-1">
            <p className="text-2xl font-bold tracking-tight">SystemOdont</p>
            <p className="text-[13px] text-texto-suave">Sistema de gestão odontológica</p>
          </div>
          <span className="rounded-full border border-ouro/35 bg-ouro/10 px-3 py-1 text-[12px] font-semibold text-ouro-claro">{versao === "web" ? "Versão web" : versao ? `Versão ${versao}` : "…"}</span>
        </div>
        <p className="relative mt-4 max-w-2xl text-[13.5px] leading-relaxed text-texto-suave">
          Feito para deixar o dia a dia da clínica mais simples: pacientes, agenda, prontuário, orçamentos, financeiro e conversa com o paciente em um lugar só, no computador e na web.
        </p>
      </motion.div>

      <Secao icone={ShieldCheck} titulo="Este computador">
        <LinhaInfo icone={desktop ? Laptop : Cloud} rotulo="Onde está rodando" valor={desktop ? "App para computador (atualiza sozinho)" : "Navegador (sempre na versão mais nova)"} />
        <LinhaInfo icone={Cloud} rotulo="Seus dados" valor="Salvos na nuvem (Google Firebase), em tempo real" />
        <LinhaInfo icone={ShieldCheck} rotulo="Privacidade" valor="Cada conta só enxerga os próprios dados" />
        <div className="flex flex-wrap gap-2 py-2">
          <a href="/privacidade" className="rounded-lg border border-borda px-3 py-1.5 text-[12.5px] font-semibold text-texto-suave transition hover:border-borda-forte hover:text-texto">
            Política de Privacidade
          </a>
          <a href="/termos" className="rounded-lg border border-borda px-3 py-1.5 text-[12.5px] font-semibold text-texto-suave transition hover:border-borda-forte hover:text-texto">
            Termos de Uso
          </a>
        </div>
        {desktop && <ProcurarAtualizacoes />}
      </Secao>

      <div>
        <p className="mb-3 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">O que o sistema faz</p>
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {MODULOS.map(({ icone: Icone, titulo, texto }, indice) => (
            <motion.div key={titulo} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.03 * indice, ease: SUAVE }} className="flex items-start gap-3 rounded-2xl border border-borda bg-superficie/60 p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/10 text-ouro">
                <Icone className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold">{titulo}</span>
                <span className="block text-[12px] text-texto-apagado">{texto}</span>
              </span>
            </motion.div>
          ))}
        </div>
      </div>

      <p className="text-center text-[12px] text-texto-apagado">© {new Date().getFullYear()} SystemOdont · Desenvolvido por Leonardo Gomes Ferreira</p>
    </div>
  );
}
