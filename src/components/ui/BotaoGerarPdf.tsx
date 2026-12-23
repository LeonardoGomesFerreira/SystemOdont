/**
 * Botão "Gerar PDF" das telas (Cadastro, Agenda, Anamnese, Prontuário...).
 *
 * Abre um menu com o que dá para gerar naquela tela. Em cada opção:
 *   - clicar no nome  → baixa o PDF (pasta Downloads)
 *   - clicar na impressora → abre a impressão
 *
 * Quem usa passa `gerar` (devolve o PDF pronto) ou `acao` (a tela cuida de tudo,
 * como em Documentos). O gerador entra por import() para o PDF não pesar na tela.
 */
import { useState } from "react";
import { DropdownMenu } from "radix-ui";
import { toast } from "sonner";
import { ChevronDown, FileDown, FileText, LoaderCircle, Printer, type LucideIcon } from "lucide-react";
import { baixarPdf, imprimirPdf } from "@/services/envioPdf.service";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";

export interface PdfPronto {
  pdf: Blob;
  nome: string;
}

export type ModoPdf = "baixar" | "imprimir";

export interface OpcaoPdf {
  id: string;
  rotulo: string;
  /** Linha pequena embaixo ("32 pacientes da busca"). */
  descricao?: string;
  icone?: LucideIcon;
  /** Motivo de não dar agora ("Marque os pacientes na lista"). Deixa a opção apagada. */
  bloqueio?: string;
  gerar?: () => Promise<PdfPronto>;
  /** No lugar de `gerar`: a própria tela baixa/imprime. */
  acao?: (modo: ModoPdf) => unknown;
  /** Depois de gerar (ex.: registrar no histórico da LGPD). */
  aoGerar?: (modo: ModoPdf) => void;
}

interface Props {
  opcoes: OpcaoPdf[];
  rotulo?: string;
  /** "m" = altura dos botões do topo das telas · "p" = um pouco menor (dentro de cartões). */
  tamanho?: "m" | "p";
  className?: string;
}

const ITEM =
  "flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition data-disabled:cursor-not-allowed data-disabled:opacity-45 data-highlighted:bg-white/6";

export function BotaoGerarPdf({ opcoes, rotulo = "Gerar PDF", tamanho = "m", className }: Props) {
  const [gerando, setGerando] = useState<string | null>(null);

  async function executar(opcao: OpcaoPdf, modo: ModoPdf) {
    // Toda vez que clica, avisa: o motivo (se não dá), "gerando..." e o resultado
    if (opcao.bloqueio) {
      notificar.aviso(`${modo === "baixar" ? "Não dá para gerar" : "Não dá para imprimir"}: ${opcao.rotulo}`, { id: "pdf-bloqueado", descricao: opcao.bloqueio });
      return;
    }
    if (gerando) {
      notificar.info("Calma, ainda estou gerando o outro PDF", { id: "pdf-ocupado", duracao: 3000 });
      return;
    }
    setGerando(opcao.id);
    const aviso = notificar.info(modo === "baixar" ? "Gerando o PDF..." : "Preparando a impressão...", { id: "pdf-gerando", icone: LoaderCircle, duracao: 30_000, descricao: opcao.rotulo });
    try {
      if (opcao.acao) {
        await opcao.acao(modo);
      } else if (opcao.gerar) {
        const { pdf, nome } = await opcao.gerar();
        // baixarPdf e imprimirPdf já mostram "PDF salvo em Downloads" / "Abrindo a impressão"
        if (modo === "baixar") baixarPdf(pdf, nome);
        else imprimirPdf(pdf);
      }
      opcao.aoGerar?.(modo);
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar o PDF");
    } finally {
      toast.dismiss(aviso);
      setGerando(null);
    }
  }

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        disabled={gerando !== null}
        className={cn(
          "group inline-flex shrink-0 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 font-semibold text-texto-suave transition outline-none hover:border-ouro/40 hover:text-ouro focus-visible:border-ouro/60 data-[state=open]:border-ouro/50 data-[state=open]:text-ouro disabled:opacity-70",
          tamanho === "m" ? "h-11 px-4 text-sm" : "h-10 px-3.5 text-[13px]",
          className,
        )}
      >
        {gerando ? <LoaderCircle className="size-4 animate-spin text-ouro" /> : <FileDown className="size-4" />}
        {gerando ? "Gerando..." : rotulo}
        <ChevronDown className="size-3.5 opacity-60 transition-transform group-data-[state=open]:rotate-180" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl"
        >
          <p className="px-2.5 pt-1.5 pb-2 text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Escolha o que gerar</p>
          {opcoes.map((opcao) => {
            const Icone = opcao.icone ?? FileText;
            const bloqueada = Boolean(opcao.bloqueio);
            return (
              <div key={opcao.id} className="flex items-stretch gap-1">
                <DropdownMenu.Item data-bloqueada={bloqueada || undefined} onSelect={() => void executar(opcao, "baixar")} className={cn(ITEM, "min-w-0 flex-1", bloqueada && "opacity-55")}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ouro/10 text-ouro">
                    <Icone className="size-4.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-texto">{opcao.rotulo}</span>
                    <span className={cn("line-clamp-2 block text-[11.5px] leading-snug", bloqueada ? "text-aviso" : "text-texto-apagado")}>{opcao.bloqueio ?? opcao.descricao ?? "Baixar em PDF"}</span>
                  </span>
                  <FileDown className="size-4 shrink-0 text-texto-apagado" aria-label="Baixar" />
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  data-bloqueada={bloqueada || undefined}
                  onSelect={() => void executar(opcao, "imprimir")}
                  title="Imprimir"
                  aria-label={`Imprimir: ${opcao.rotulo}`}
                  className={cn(ITEM, "w-10 justify-center px-0 text-texto-suave data-highlighted:text-ouro", bloqueada && "opacity-55")}
                >
                  <Printer className="size-4" />
                </DropdownMenu.Item>
              </div>
            );
          })}
          <p className="px-2.5 pt-1.5 pb-1 text-[11px] text-texto-apagado">
            Clique no nome para <b className="font-semibold text-texto-suave">baixar</b> · na <Printer className="inline size-3 -translate-y-px" /> para imprimir
          </p>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
