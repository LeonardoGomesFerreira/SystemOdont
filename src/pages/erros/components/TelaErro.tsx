import { useEffect, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  Check,
  ChevronDown,
  Copy,
  House,
  LockKeyhole,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/utils/classes";

interface PropsTelaErro {
  erro: unknown;
  /** Some o erro e tenta mostrar a tela de novo. Sem ele, o botão recarrega a página. */
  aoTentarDeNovo?: () => void;
  /** true quando o erro derrubou o app inteiro (sem menu em volta). */
  telaCheia?: boolean;
}

type TipoErro = "atualizacao" | "conexao" | "permissao" | "inesperado";

interface Explicacao {
  titulo: string;
  texto: string;
  passos: string[];
  icone: LucideIcon;
  /** classes do ícone grande e do brilho de fundo */
  tom: { caixa: string; brilho: string };
  botao: string;
}

const EXPLICACOES: Record<TipoErro, Explicacao> = {
  atualizacao: {
    titulo: "Nova versão disponível",
    texto: "O SystemOdont foi atualizado enquanto esta tela estava aberta. É só recarregar para usar a versão nova.",
    passos: ["Clique em “Atualizar agora”", "A tela abre de novo já na versão nova"],
    icone: Sparkles,
    tom: { caixa: "border-ouro/35 bg-ouro/12 text-ouro", brilho: "bg-ouro/10" },
    botao: "Atualizar agora",
  },
  conexao: {
    titulo: "Problema de conexão",
    texto: "Esta tela não conseguiu falar com o servidor. Normalmente é a internet oscilando.",
    passos: ["Confira o Wi-Fi ou o cabo de rede", "Espere alguns segundos e clique em “Tentar de novo”"],
    icone: WifiOff,
    tom: { caixa: "border-aviso/35 bg-aviso/12 text-aviso", brilho: "bg-aviso/10" },
    botao: "Tentar de novo",
  },
  permissao: {
    titulo: "Acesso não permitido",
    texto: "Sua sessão pode ter expirado ou esta conta não tem permissão para ver estes dados.",
    passos: ["Saia da conta e entre de novo", "Se continuar, copie o código do erro e envie para o suporte"],
    icone: LockKeyhole,
    tom: { caixa: "border-ciano/35 bg-ciano/12 text-ciano", brilho: "bg-ciano/10" },
    botao: "Tentar de novo",
  },
  inesperado: {
    titulo: "Algo deu errado",
    texto: "Esta tela encontrou um problema inesperado. Na maioria das vezes, tentar de novo resolve.",
    passos: ["Clique em “Tentar de novo”", "Se continuar, copie o código do erro e envie para o suporte"],
    icone: TriangleAlert,
    tom: { caixa: "border-perigo/30 bg-perigo/12 text-perigo", brilho: "bg-perigo/8" },
    botao: "Tentar de novo",
  },
};

/** Texto curto do erro, para mostrar e copiar. */
function descreverErro(erro: unknown): { mensagem: string; pilha: string } {
  if (erro instanceof Error) return { mensagem: erro.message || erro.name, pilha: erro.stack ?? "" };
  if (typeof erro === "object" && erro && "statusText" in erro) {
    const resposta = erro as { status?: number; statusText?: string };
    return { mensagem: `${resposta.status ?? ""} ${resposta.statusText ?? ""}`.trim(), pilha: "" };
  }
  return { mensagem: typeof erro === "string" ? erro : "Erro desconhecido", pilha: "" };
}

/** Descobre o tipo do erro pela mensagem. */
function classificar(mensagem: string): TipoErro {
  if (/dynamically imported module|Loading chunk|Importing a module script failed|Failed to load module script|ChunkLoadError/i.test(mensagem)) return "atualizacao";
  if (/permission-denied|insufficient permissions|unauthenticated|auth\/(user-token-expired|requires-recent-login)/i.test(mensagem)) return "permissao";
  if (/Failed to fetch|NetworkError|network|offline|unavailable|timed? ?out|ERR_INTERNET/i.test(mensagem)) return "conexao";
  return "inesperado";
}

/** Código curto e sempre igual para o mesmo erro (ex.: ERR-7F3A), para o suporte. */
function codigoDoErro(mensagem: string): string {
  let hash = 0;
  for (const letra of mensagem) hash = (hash * 31 + letra.charCodeAt(0)) >>> 0;
  return `ERR-${hash.toString(16).toUpperCase().padStart(4, "0").slice(-4)}`;
}

const CHAVE_RECARREGOU = "systemodont-recarregou-versao";

/**
 * Tela de erro: aparece no lugar da tela branca quando um erro inesperado
 * quebra uma página. Não depende do roteador nem do banco, para funcionar
 * mesmo quando o resto do app caiu.
 */
export default function TelaErro({ erro, aoTentarDeNovo, telaCheia = false }: PropsTelaErro) {
  const [copiado, setCopiado] = useState(false);
  const [abrirDetalhes, setAbrirDetalhes] = useState(false);
  const { mensagem, pilha } = descreverErro(erro);
  const tipo = classificar(mensagem);
  const explicacao = EXPLICACOES[tipo];
  const codigo = codigoDoErro(mensagem);
  const Icone = explicacao.icone;

  // Versão nova publicada: recarrega sozinho uma vez (sem ficar em laço)
  useEffect(() => {
    if (tipo !== "atualizacao") return;
    try {
      const ultima = Number(sessionStorage.getItem(CHAVE_RECARREGOU) ?? 0);
      if (Date.now() - ultima < 60_000) return; // já tentou há pouco: deixa o botão
      sessionStorage.setItem(CHAVE_RECARREGOU, String(Date.now()));
      window.location.reload();
    } catch {
      // sem sessionStorage: a pessoa clica em "Atualizar agora"
    }
  }, [tipo]);

  useEffect(() => {
    console.error(`[SystemOdont] ${codigo}:`, erro);
  }, [codigo, erro]);

  const copiarDetalhes = async () => {
    const relatorio = [
      `SystemOdont — relatório de erro ${codigo}`,
      `Data: ${new Date().toLocaleString("pt-BR")}`,
      `Endereço: ${window.location.href}`,
      `Navegador: ${navigator.userAgent}`,
      "",
      `Erro: ${mensagem}`,
      pilha && `\n${pilha}`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(relatorio);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2200);
    } catch {
      setAbrirDetalhes(true);
    }
  };

  const tentarDeNovo = () => {
    if (tipo === "atualizacao" || !aoTentarDeNovo) window.location.reload();
    else aoTentarDeNovo();
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className={cn("relative grid place-items-center overflow-hidden px-6 py-12", telaCheia ? "min-h-dvh bg-fundo text-texto" : "min-h-[70vh]")}>
        <div aria-hidden className={cn("pointer-events-none absolute top-1/2 left-1/2 size-130 -translate-1/2 rounded-full blur-3xl", explicacao.tom.brilho)} />

        <motion.div
          role="alert"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}
          className="relative w-full max-w-xl rounded-3xl border border-borda bg-superficie/80 p-8 text-center shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-10"
        >
          <motion.div
            initial={{ rotate: -8, scale: 0.6, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.1 }}
            className={cn("mx-auto grid size-20 place-items-center rounded-3xl border", explicacao.tom.caixa)}
          >
            <motion.span
              animate={tipo === "atualizacao" ? { rotate: [0, 12, -12, 0], scale: [1, 1.12, 1] } : { rotate: [0, -6, 6, -4, 0] }}
              transition={{ duration: 0.9, delay: 0.5, repeat: Infinity, repeatDelay: 3 }}
            >
              <Icone className="size-10" strokeWidth={1.8} />
            </motion.span>
          </motion.div>

          <h1 className="mt-6 text-[26px] font-extrabold tracking-tight">{explicacao.titulo}</h1>
          <p className="mx-auto mt-2 max-w-md text-[14.5px] leading-relaxed text-texto-suave">{explicacao.texto}</p>

          {/* O que fazer */}
          <ol className="mx-auto mt-5 max-w-sm space-y-2 text-left">
            {explicacao.passos.map((passo, indice) => (
              <motion.li
                key={passo}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + indice * 0.08 }}
                className="flex items-center gap-3 text-[13.5px] text-texto-suave"
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/6 text-[12px] font-bold text-texto">{indice + 1}</span>
                {passo}
              </motion.li>
            ))}
          </ol>

          <div className="mx-auto mt-5 flex max-w-md items-center gap-3 rounded-2xl border border-sucesso/25 bg-sucesso/8 px-4 py-3 text-left">
            <ShieldCheck className="size-5 shrink-0 text-sucesso" />
            <p className="text-[13px] leading-snug text-texto-suave">
              <b className="font-semibold text-texto">Seus dados estão seguros.</b> Tudo o que já foi salvo continua salvo.
            </p>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={tentarDeNovo}
              autoFocus
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[14px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ouro/25 focus-visible:outline-none active:scale-[0.98]"
            >
              {tipo === "atualizacao" ? <RefreshCw className="size-4" /> : <RotateCcw className="size-4" />} {explicacao.botao}
            </button>
            <button
              type="button"
              onClick={() => window.location.assign("/")}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-5 text-[14px] font-semibold text-texto transition hover:bg-white/8 active:scale-[0.98]"
            >
              <House className="size-4" /> Ir para o início
            </button>
          </div>

          {/* Código para o suporte */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[12.5px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-borda bg-white/4 px-3 py-1 font-mono text-[12px] text-texto-suave" title="Informe este código ao suporte">
              {codigo}
            </span>
            <button type="button" onClick={copiarDetalhes} className="inline-flex items-center gap-1.5 font-semibold text-ouro-claro transition hover:text-ouro">
              {copiado ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copiado ? "Detalhes copiados!" : "Copiar detalhes"}
            </button>
            <button
              type="button"
              onClick={() => setAbrirDetalhes((aberto) => !aberto)}
              aria-expanded={abrirDetalhes}
              className="inline-flex items-center gap-1 text-texto-apagado transition hover:text-texto-suave"
            >
              Detalhes técnicos
              <ChevronDown className={cn("size-3.5 transition", abrirDetalhes && "rotate-180")} />
            </button>
          </div>

          {abrirDetalhes && (
            <motion.pre
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="mt-4 max-h-48 overflow-auto rounded-xl border border-borda bg-black/25 p-4 text-left font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-texto-suave select-text"
            >
              {mensagem}
              {pilha && `\n\n${pilha}`}
            </motion.pre>
          )}
        </motion.div>
      </div>
    </MotionConfig>
  );
}
