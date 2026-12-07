import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCheck, CheckSquare, Download, FileStack, PencilLine, Search, Send, Trash2, X } from "lucide-react";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { TIPO_POR_ID, TIPOS_DOCUMENTO, type TipoDocumento } from "@/constants/documentos";
import type { DocumentoEmitido } from "@/services/documentos.service";
import { isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const COR_TIPO: Record<TipoDocumento, string> = {
  receita: "bg-ciano/12 text-ciano",
  atestado: "bg-ouro/12 text-ouro",
  declaracao: "bg-sucesso/12 text-sucesso",
};

interface HistoricoProps {
  documentos: DocumentoEmitido[];
  carregando: boolean;
  /** Paciente escolhido no formulário (filtro rápido). */
  paciente: { id: string; nome: string } | null;
  /** Documento aberto no formulário agora. */
  abertoId: string | null;
  aoAbrir: (documento: DocumentoEmitido) => void;
  aoBaixar: (documento: DocumentoEmitido) => void;
  aoEnviar: (documento: DocumentoEmitido) => void;
  aoExcluir: (lista: DocumentoEmitido[]) => void;
}

/** Documentos já emitidos: abrir de novo, baixar, reenviar e excluir (vários de uma vez). */
export function HistoricoDocumentos({ documentos, carregando, paciente, abertoId, aoAbrir, aoBaixar, aoEnviar, aoExcluir }: HistoricoProps) {
  const [tipo, setTipo] = useState<TipoDocumento | "todos">("todos");
  const [soDoPaciente, setSoDoPaciente] = useState(true);
  const [busca, setBusca] = useState("");
  const [selecionando, setSelecionando] = useState(false);
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set());

  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    return documentos.filter(
      (documento) =>
        (tipo === "todos" || documento.tipo === tipo) &&
        (!paciente || !soDoPaciente || documento.pacienteId === paciente.id) &&
        (!termo || semAcento(`${documento.pacienteNome} ${documento.resumo}`).includes(termo)),
    );
  }, [documentos, tipo, paciente, soDoPaciente, busca]);

  // Tira da seleção o que sumiu da lista
  useEffect(() => {
    setEscolhidos((atual) => new Set([...atual].filter((id) => filtrados.some((documento) => documento.id === id))));
  }, [filtrados]);

  const listaEscolhida = filtrados.filter((documento) => escolhidos.has(documento.id));
  const todosMarcados = filtrados.length > 0 && listaEscolhida.length === filtrados.length;

  function alternar(id: string) {
    setEscolhidos((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function sairDaSelecao() {
    setSelecionando(false);
    setEscolhidos(new Set());
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-borda bg-superficie/60">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center gap-3 border-b border-borda px-4 py-3.5 sm:px-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/10 text-ouro">
          <FileStack className="size-4.5" />
        </span>
        <div className="mr-auto min-w-0">
          <h3 className="text-sm font-semibold">Documentos emitidos</h3>
          <p className="text-xs text-texto-suave">Abra para editar, baixe ou mande de novo</p>
        </div>
        <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border border-borda bg-white/3 px-3 sm:max-w-60">
          <Search className="size-4 shrink-0 text-texto-apagado" />
          <input value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar paciente..." aria-label="Buscar no histórico" className="h-full w-0 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-texto-apagado" />
        </div>
        <button
          type="button"
          onClick={() => (selecionando ? sairDaSelecao() : setSelecionando(true))}
          disabled={filtrados.length === 0 && !selecionando}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold transition disabled:opacity-40",
            selecionando ? "border-ciano/40 bg-ciano/10 text-ciano" : "border-borda text-texto-suave hover:border-borda-forte hover:text-texto",
          )}
        >
          {selecionando ? <X className="size-4" /> : <CheckSquare className="size-4" />} {selecionando ? "Cancelar" : "Selecionar"}
        </button>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-borda px-4 py-2.5 sm:px-5">
        {[{ id: "todos" as const, curto: "Todos" }, ...TIPOS_DOCUMENTO].map((opcao) => (
          <button
            key={opcao.id}
            type="button"
            onClick={() => setTipo(opcao.id)}
            className={cn(
              "relative rounded-full px-3 py-1 text-[12px] font-semibold transition",
              tipo === opcao.id ? "text-ouro-claro" : "text-texto-apagado hover:text-texto-suave",
            )}
          >
            {tipo === opcao.id && <motion.span layoutId="filtro-historico" className="absolute inset-0 rounded-full border border-ouro/40 bg-ouro/10" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
            <span className="relative">
              {opcao.curto}
              {opcao.id !== "todos" ? "s" : ""}
            </span>
          </button>
        ))}
        {paciente && (
          <button
            type="button"
            onClick={() => setSoDoPaciente((atual) => !atual)}
            className={cn(
              "ml-auto rounded-full border px-3 py-1 text-[12px] font-semibold transition",
              soDoPaciente ? "border-ciano/40 bg-ciano/10 text-ciano" : "border-borda text-texto-apagado hover:text-texto-suave",
            )}
          >
            {soDoPaciente ? `Só de ${paciente.nome.split(" ")[0]}` : "De todos os pacientes"}
          </button>
        )}
      </div>

      {/* Barra da seleção */}
      <AnimatePresence initial={false}>
        {selecionando && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-borda bg-ciano/5">
            <div className="flex flex-wrap items-center gap-2 px-4 py-2 sm:px-5">
              <CaixaSelecao
                rotulo={todosMarcados ? "Desmarcar todos" : "Marcar todos"}
                checked={todosMarcados}
                onChange={() => setEscolhidos(todosMarcados ? new Set() : new Set(filtrados.map((documento) => documento.id)))}
                className="text-[12.5px] font-semibold text-texto-suave"
              />
              <span className="ml-auto text-[12px] text-texto-apagado tabular-nums">{listaEscolhida.length} escolhido(s)</span>
              <button
                type="button"
                disabled={listaEscolhida.length === 0}
                onClick={() => {
                  aoExcluir(listaEscolhida);
                  sairDaSelecao();
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-perigo/12 px-3 text-[12.5px] font-semibold text-perigo transition hover:bg-perigo/20 disabled:opacity-40"
              >
                <Trash2 className="size-3.5" /> Excluir
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lista */}
      {carregando ? (
        <div className="space-y-2 p-4">
          {[0, 1, 2].map((indice) => (
            <div key={indice} className="h-14 animate-pulse rounded-2xl bg-white/4" />
          ))}
        </div>
      ) : filtrados.length === 0 ? (
        <div className="grid place-items-center gap-2 px-6 py-10 text-center">
          <FileStack className="size-7 text-texto-apagado" />
          <p className="text-sm font-semibold text-texto">{documentos.length ? "Nada com esses filtros" : "Nenhum documento emitido ainda"}</p>
          <p className="text-xs text-texto-suave">Ao baixar, imprimir ou enviar, o documento fica guardado aqui.</p>
        </div>
      ) : (
        <ul className="barra-fina max-h-[28rem] divide-y divide-borda overflow-y-auto">
          <AnimatePresence initial={false}>
            {filtrados.map((documento) => {
              const info = TIPO_POR_ID.get(documento.tipo)!;
              const marcado = escolhidos.has(documento.id);
              return (
                <motion.li
                  key={documento.id}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, x: -16, transition: { duration: 0.18 } }}
                  transition={{ duration: 0.25, ease: SUAVE }}
                  className={cn("group flex items-center gap-3 px-4 py-2.5 transition sm:px-5", marcado ? "bg-ciano/6" : abertoId === documento.id ? "bg-ouro/6" : "hover:bg-white/3")}
                >
                  {selecionando && <CaixaSelecao rotulo={`Selecionar ${info.curto} de ${documento.pacienteNome}`} rotuloOculto checked={marcado} onChange={() => alternar(documento.id)} />}
                  <button type="button" onClick={() => (selecionando ? alternar(documento.id) : aoAbrir(documento))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", COR_TIPO[documento.tipo])}>
                      <info.icone className="size-4.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13.5px] font-semibold text-texto">{documento.pacienteNome || "Sem paciente"}</span>
                        <span className="shrink-0 text-[11px] font-semibold text-texto-apagado">{info.curto}</span>
                        {documento.enviadoEm && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sucesso/12 px-1.5 py-px text-[10.5px] font-bold text-sucesso">
                            <CheckCheck className="size-3" /> Enviado
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-texto-suave">{documento.resumo}</span>
                    </span>
                    <span className="shrink-0 text-[12px] text-texto-apagado tabular-nums">{documento.data ? isoParaDataBr(documento.data) : ""}</span>
                  </button>
                  {!selecionando && (
                    <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                      <button type="button" title="Abrir para editar" aria-label="Abrir para editar" onClick={() => aoAbrir(documento)} className="grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto">
                        <PencilLine className="size-4" />
                      </button>
                      <button type="button" title="Baixar PDF" aria-label="Baixar PDF" onClick={() => aoBaixar(documento)} className="grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto">
                        <Download className="size-4" />
                      </button>
                      <button type="button" title="Enviar pelo WhatsApp" aria-label="Enviar pelo WhatsApp" onClick={() => aoEnviar(documento)} className="grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:bg-sucesso/12 hover:text-sucesso">
                        <Send className="size-4" />
                      </button>
                      <button type="button" title="Excluir" aria-label="Excluir" onClick={() => aoExcluir([documento])} className="grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:bg-perigo/10 hover:text-perigo">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
