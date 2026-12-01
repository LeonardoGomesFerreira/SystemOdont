import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, ChevronRight, ClipboardCopy, Headphones, Mail, MessageCircle, Phone, type LucideIcon } from "lucide-react";
import { abrirLink } from "@/utils/links";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";
import { usePerfil } from "@/stores/perfil.store";
import { CabecalhoAba, Secao } from "./Pecas";
import { informacoesDoSistema } from "./AbaSobre";

const EMAIL_SUPORTE = "leonardogomesferreira161@gmail.com";
const TELEFONE_SUPORTE = "5544984118855";
const TELEFONE_EXIBIDO = "(44) 98411-8855";

/** Segunda a sexta, das 8h às 18h (horário de Brasília). */
function atendimentoAberto(agora = new Date()): boolean {
  const dia = agora.getDay();
  const hora = agora.getHours() + agora.getMinutes() / 60;
  return dia >= 1 && dia <= 5 && hora >= 8 && hora < 18;
}

/** Fale com o suporte: WhatsApp, e-mail ou telefone. */
export function AbaSuporte() {
  const nome = usePerfil((estado) => estado.nome);
  const clinica = usePerfil((estado) => estado.clinica);
  const [aberto, setAberto] = useState(atendimentoAberto);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    const relogio = window.setInterval(() => setAberto(atendimentoAberto()), 60_000);
    return () => window.clearInterval(relogio);
  }, []);

  const apresentacao = `Olá! Sou ${nome || "usuário"}${clinica ? ` da ${clinica}` : ""} e preciso de ajuda no SystemOdont.`;
  const CANAIS: { titulo: string; detalhe: string; selo: string; icone: LucideIcon; cor: string; endereco: string }[] = [
    { titulo: "WhatsApp", detalhe: TELEFONE_EXIBIDO, selo: "Resposta mais rápida", icone: MessageCircle, cor: "bg-sucesso/12 text-sucesso", endereco: `https://wa.me/${TELEFONE_SUPORTE}?text=${encodeURIComponent(apresentacao)}` },
    {
      titulo: "E-mail",
      detalhe: EMAIL_SUPORTE,
      selo: "Para assuntos detalhados",
      icone: Mail,
      cor: "bg-ciano/12 text-ciano",
      endereco: `mailto:${EMAIL_SUPORTE}?subject=${encodeURIComponent("Suporte - SystemOdont")}&body=${encodeURIComponent(`${apresentacao}\n\n\n---\n${informacoesDoSistema()}`)}`,
    },
    { titulo: "Telefone", detalhe: TELEFONE_EXIBIDO, selo: "Ligação direta", icone: Phone, cor: "bg-info/12 text-info", endereco: `tel:+${TELEFONE_SUPORTE}` },
  ];

  async function copiarInformacoes() {
    try {
      await navigator.clipboard.writeText(informacoesDoSistema());
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      notificar.aviso("Não deu para copiar", { descricao: "Tente de novo em alguns segundos." });
    }
  }

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Suporte" texto="Ficou com dúvida ou algo não funcionou? Fale direto com quem fez o sistema." />

      <div className={cn("flex items-center gap-3 rounded-2xl border px-4 py-3", aberto ? "border-sucesso/30 bg-sucesso/6" : "border-borda bg-white/2")}>
        <span className="relative flex size-2.5">
          {aberto && <span className="absolute inline-flex size-full animate-ping rounded-full bg-sucesso opacity-60" />}
          <span className={cn("relative inline-flex size-2.5 rounded-full", aberto ? "bg-sucesso" : "bg-texto-apagado")} />
        </span>
        <p className="text-[13px]">
          <b>{aberto ? "Atendimento aberto agora" : "Atendimento fechado agora"}</b>
          <span className="text-texto-suave"> · segunda a sexta, das 8h às 18h{aberto ? "" : ". Pode mandar mensagem: respondemos assim que abrir."}</span>
        </p>
      </div>

      <div className="space-y-3">
        {CANAIS.map(({ titulo, detalhe, selo, icone: Icone, cor, endereco }, indice) => (
          <motion.button
            key={titulo}
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: indice * 0.05 }}
            whileHover={{ x: 4 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => void abrirLink(endereco)}
            className="group flex w-full items-center gap-4 rounded-2xl border border-borda bg-superficie/60 p-4 text-left transition hover:border-ouro/35 hover:bg-white/3"
          >
            <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", cor)}>
              <Icone className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold">{titulo}</span>
                <span className="rounded-full bg-white/6 px-2 py-0.5 text-[11px] font-medium text-texto-suave">{selo}</span>
              </span>
              <span className="mt-0.5 block truncate text-[12.5px] text-texto-apagado">{detalhe}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-texto-apagado transition group-hover:text-ouro" />
          </motion.button>
        ))}
      </div>

      <Secao icone={Headphones} titulo="Ajude o suporte a ajudar você" texto="Cole estas informações na mensagem: dizem a versão e o computador que você usa.">
        <button type="button" onClick={() => void copiarInformacoes()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-4 text-[13px] font-semibold transition hover:bg-white/8">
          {copiado ? <Check className="size-4 text-sucesso" /> : <ClipboardCopy className="size-4" />} {copiado ? "Copiado!" : "Copiar informações do sistema"}
        </button>
      </Secao>
    </div>
  );
}
