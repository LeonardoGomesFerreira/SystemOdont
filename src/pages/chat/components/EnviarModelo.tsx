import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, ExternalLink, LayoutTemplate, LoaderCircle, RotateCw, SendHorizontal } from "lucide-react";
import { listarModelos, type ModeloWhatsApp } from "@/services/whatsapp.service";
import { cn } from "@/utils/classes";
import { abrirLink } from "@/utils/links";
import type { ContextoResposta } from "../respostas";
import { BotaoModal, ModalChat } from "./ModalChat";

const CATEGORIA: Record<string, { rotulo: string; classe: string }> = {
  UTILITY: { rotulo: "Utilidade", classe: "bg-ciano/12 text-ciano" },
  MARKETING: { rotulo: "Marketing", classe: "bg-grafico-3/15 text-grafico-3" },
  AUTHENTICATION: { rotulo: "Autenticação", classe: "bg-aviso/12 text-aviso" },
};

/** Monta o texto do modelo trocando {{1}}, {{2}}... pelos valores. */
export function preencherModelo(corpo: string, valores: string[]): string {
  return corpo.replace(/\{\{(\d+)\}\}/g, (_, numero: string) => valores[Number(numero) - 1] || `{{${numero}}}`);
}

/** Sugestão para cada variável: 1 = nome, 2 = data, 3 = hora. */
function sugestoes(contexto: ContextoResposta, quantidade: number): string[] {
  const base = [contexto.primeiroNome, contexto.temConsulta ? contexto.data : "", contexto.temConsulta ? contexto.hora : "", contexto.temConsulta ? contexto.procedimento : ""];
  return Array.from({ length: quantidade }, (_, indice) => base[indice] ?? "");
}

// Os modelos mudam pouco: guarda enquanto o app estiver aberto
let cache: ModeloWhatsApp[] | null = null;

interface EnviarModeloProps {
  aberto: boolean;
  contexto: ContextoResposta;
  aoFechar: () => void;
  aoEnviar: (modelo: { nome: string; idioma: string; parametros: string[] }, texto: string) => void;
}

/** Fora da janela de 24 h só vale modelo aprovado pela Meta. */
export function EnviarModelo({ aberto, contexto, aoFechar, aoEnviar }: EnviarModeloProps) {
  const [modelos, setModelos] = useState<ModeloWhatsApp[] | null>(cache);
  const [erro, setErro] = useState("");
  const [escolhido, setEscolhido] = useState<ModeloWhatsApp | null>(null);
  const [valores, setValores] = useState<string[]>([]);

  function carregar() {
    setErro("");
    setModelos(null);
    listarModelos()
      .then((lista) => {
        cache = lista;
        setModelos(lista);
      })
      .catch((falha: unknown) => setErro(falha instanceof Error ? falha.message : "Não consegui buscar os modelos."));
  }

  useEffect(() => {
    if (!aberto) return;
    setEscolhido(null);
    if (!cache) carregar();
  }, [aberto]);

  function escolher(modelo: ModeloWhatsApp) {
    setEscolhido(modelo);
    setValores(sugestoes(contexto, modelo.variaveis));
  }

  const previa = useMemo(() => (escolhido ? preencherModelo(escolhido.corpo, valores) : ""), [escolhido, valores]);
  const faltando = escolhido ? valores.some((valor) => !valor.trim()) : true;

  function enviar() {
    if (!escolhido || faltando) return;
    aoEnviar({ nome: escolhido.nome, idioma: escolhido.idioma, parametros: valores.map((valor) => valor.trim()) }, previa);
    aoFechar();
  }

  return (
    <ModalChat
      aberto={aberto}
      aoFechar={aoFechar}
      icone={LayoutTemplate}
      tom="ouro"
      titulo="Enviar modelo aprovado"
      subtitulo="Use para iniciar a conversa ou falar depois de 24 h."
      largo
      rodape={
        <>
          <BotaoModal aoClicar={aoFechar}>Cancelar</BotaoModal>
          <BotaoModal principal desativado={faltando} aoClicar={enviar}>
            <SendHorizontal className="size-4" /> Enviar
          </BotaoModal>
        </>
      }
    >
      {erro ? (
        <div className="grid place-items-center gap-3 py-8 text-center">
          <CircleAlert className="size-8 text-perigo" />
          <p className="max-w-sm text-[13px] text-texto-suave">{erro}</p>
          <BotaoModal aoClicar={carregar}>
            <RotateCw className="size-4" /> Tentar de novo
          </BotaoModal>
        </div>
      ) : modelos === null ? (
        <div className="grid place-items-center py-12 text-texto-apagado">
          <LoaderCircle className="size-6 animate-spin" />
        </div>
      ) : modelos.length === 0 ? (
        <div className="grid place-items-center gap-3 py-8 text-center">
          <LayoutTemplate className="size-8 text-texto-apagado" />
          <p className="max-w-sm text-[13px] text-texto-suave">Você ainda não tem modelos aprovados. Crie no Gerenciador do WhatsApp (ex.: lembrete de consulta) e espere a aprovação da Meta, que costuma sair em minutos.</p>
          <BotaoModal aoClicar={() => void abrirLink("https://business.facebook.com/wa/manage/message-templates/")}>
            <ExternalLink className="size-4" /> Abrir gerenciador
          </BotaoModal>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <ul className="space-y-1.5">
            {modelos.map((modelo) => {
              const categoria = CATEGORIA[modelo.categoria] ?? { rotulo: modelo.categoria, classe: "bg-white/6 text-texto-suave" };
              const ativo = escolhido?.nome === modelo.nome && escolhido.idioma === modelo.idioma;
              return (
                <li key={`${modelo.nome}-${modelo.idioma}`}>
                  <button
                    type="button"
                    onClick={() => escolher(modelo)}
                    className={cn("w-full rounded-xl border px-3 py-2.5 text-left transition", ativo ? "border-ouro/50 bg-ouro/8" : "border-borda bg-white/2 hover:border-borda-forte")}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] font-semibold">{modelo.nome}</span>
                      <span className={cn("shrink-0 rounded-full px-2 py-px text-[10px] font-bold", categoria.classe)}>{categoria.rotulo}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[12px] text-texto-apagado">{modelo.corpo}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <AnimatePresence mode="wait">
            {escolhido ? (
              <motion.div key={escolhido.nome} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="min-w-0 space-y-3">
                {valores.map((valor, indice) => (
                  <label key={indice} className="block">
                    <span className="mb-1 block text-[12px] font-medium text-texto-suave">
                      Variável <code className="text-ouro">{`{{${indice + 1}}}`}</code>
                    </span>
                    <input
                      value={valor}
                      onChange={(evento) => setValores((atual) => atual.map((item, posicao) => (posicao === indice ? evento.target.value : item)))}
                      className="h-10 w-full rounded-xl border border-borda-forte bg-white/4 px-3 text-[13.5px] outline-none focus:border-ouro/50 focus:ring-4 focus:ring-ouro/10"
                    />
                  </label>
                ))}
                <div className="rounded-2xl bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.04)_1px,transparent_0)] bg-size-[18px_18px] p-3">
                  <p className="ml-auto w-fit max-w-full rounded-2xl rounded-tr-md bg-(--cor-bolha) px-3 py-2 text-[13px] leading-relaxed wrap-break-word whitespace-pre-wrap shadow-md shadow-black/20">{previa}</p>
                </div>
              </motion.div>
            ) : (
              <motion.p key="vazio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid place-items-center rounded-2xl border border-dashed border-borda p-6 text-center text-[12.5px] text-texto-apagado">
                Escolha um modelo para ver como fica.
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      )}
    </ModalChat>
  );
}
