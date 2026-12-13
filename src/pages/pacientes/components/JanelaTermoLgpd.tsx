import { useEffect, useMemo, useState } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { Check, CircleAlert, Download, FileSignature, LoaderCircle, PenLine, Printer, ShieldCheck, X } from "lucide-react";
import { useNavigate } from "react-router";
import { QuadroAssinatura } from "@/components/ui/QuadroAssinatura";
import { declaracaoTermo, textoTermoPaciente, USOS_OPCIONAIS, type IdUsoOpcional } from "@/constants/lgpd";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { salvarTermo, type Consentimento, type FormaAssinatura } from "@/services/consentimentos.service";
import { baixarPdf, imprimirPdf } from "@/services/envioPdf.service";
import type { Paciente } from "@/services/pacientes.service";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";
import { notificar } from "@/utils/notificar";
import { clinicaDoTermo, gerarPdfTermoLgpd } from "@/utils/pdf/termoLgpd.pdf";
import { calcularIdade } from "@/utils/tempo";

const SUAVE = [0.22, 1, 0.36, 1] as const;

interface Props {
  paciente: Paciente | null;
  anterior: Consentimento | undefined;
  aoFechar: () => void;
}

/** Coleta o termo LGPD: lê com o paciente, ele escolhe as autorizações e assina. */
export function JanelaTermoLgpd({ paciente, anterior, aoFechar }: Props) {
  return (
    <Dialog.Root open={paciente !== null} onOpenChange={(aberto) => !aberto && aoFechar()}>
      <AnimatePresence>
        {paciente && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild onOpenAutoFocus={(evento) => evento.preventDefault()}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.24, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-[60] outline-none flex max-h-[calc(100dvh-2rem)] w-[min(46rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <Conteudo paciente={paciente} anterior={anterior} />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function Conteudo({ paciente, anterior }: { paciente: Paciente; anterior: Consentimento | undefined }) {
  const perfil = usePerfil();
  const assinatura = useMemo(() => assinaturaDoPerfil(perfil), [perfil]);
  const navegar = useNavigate();
  const idade = calcularIdade(paciente.nascimento);
  const menor = idade !== null && idade < 18;

  const [assinaResponsavel, setAssinaResponsavel] = useState(menor);
  const [responsavel, setResponsavel] = useState(paciente.responsavelNome);
  const [escolhas, setEscolhas] = useState<Record<IdUsoOpcional, boolean>>(anterior?.escolhas ?? { contato: true, imagens: false });
  const [forma, setForma] = useState<FormaAssinatura>("tela");
  const [imagem, setImagem] = useState<string | null>(null);
  const [assinouPapel, setAssinouPapel] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState<"baixar" | "imprimir" | null>(null);

  useEffect(() => setImagem(null), [forma]);

  const pacienteTermo = { nome: paciente.nome, cpf: paciente.cpf, responsavel: assinaResponsavel ? responsavel.trim() : "" };
  const secoes = textoTermoPaciente(clinicaDoTermo(assinatura));
  const [declaracao] = declaracaoTermo(pacienteTermo, escolhas);
  const faltaClinica = !assinatura.clinica.trim() || !assinatura.endereco?.trim() || !(assinatura.telefone || assinatura.email);
  const nomeOk = !assinaResponsavel || responsavel.trim().length >= 3;
  const podeSalvar = nomeOk && !salvando && (forma === "tela" ? Boolean(imagem) : assinouPapel);

  async function pdf(acao: "baixar" | "imprimir", comAssinatura: boolean) {
    setGerandoPdf(acao);
    try {
      const agora = new Date();
      const { pdf: arquivo, nome } = await gerarPdfTermoLgpd(
        {
          paciente: pacienteTermo,
          escolhas,
          assinaturaPaciente: comAssinatura ? imagem : null,
          data: hojeIso(),
          registro: comAssinatura && imagem ? `Assinado na tela do SystemOdont em ${agora.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : undefined,
        },
        assinatura,
      );
      if (acao === "baixar") baixarPdf(arquivo, nome);
      else imprimirPdf(arquivo);
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar o PDF");
    } finally {
      setGerandoPdf(null);
    }
  }

  async function salvar() {
    if (!podeSalvar) return;
    setSalvando(true);
    try {
      await salvarTermo(paciente.id, { forma, assinatura: imagem, assinante: assinaResponsavel ? responsavel : paciente.nome, escolhas }, anterior);
      setPronto(true);
      notificar.sucesso("Termo LGPD registrado", { descricao: `${paciente.nome.split(" ")[0]} · ${forma === "tela" ? "assinado na tela" : "assinado no papel"}`, icone: ShieldCheck });
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar o termo");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <div className="flex items-start gap-4 border-b border-borda px-6 pt-6 pb-5">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-sucesso/30 bg-sucesso/10 text-sucesso">
          {pronto ? <Check className="size-6" /> : <FileSignature className="size-6" />}
        </span>
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-lg font-bold tracking-tight">{pronto ? "Termo registrado" : "Termo de consentimento (LGPD)"}</Dialog.Title>
          <Dialog.Description className="mt-0.5 truncate text-[13px] text-texto-suave">
            {paciente.nome}
            {menor && " · menor de idade: assina o responsável"}
          </Dialog.Description>
        </div>
        <Dialog.Close className="grid size-8 shrink-0 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/6 hover:text-texto" aria-label="Fechar">
          <X className="size-4.5" />
        </Dialog.Close>
      </div>

      {pronto ? (
        <div className="space-y-4 px-6 py-6">
          <div className="rounded-2xl border border-sucesso/30 bg-sucesso/8 p-4 text-[13.5px] text-texto-suave">
            O termo de <b className="text-texto">{paciente.nome}</b> foi registrado {forma === "tela" ? "com a assinatura feita na tela" : "como assinado no papel (guarde a via assinada)"}. Ele aparece na ficha do paciente e pode ser baixado a qualquer momento.
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => void pdf("imprimir", true)} disabled={gerandoPdf !== null} className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-4 text-[13.5px] font-semibold transition hover:bg-white/8 disabled:opacity-60">
              {gerandoPdf === "imprimir" ? <LoaderCircle className="size-4 animate-spin" /> : <Printer className="size-4" />} Imprimir via
            </button>
            <button type="button" onClick={() => void pdf("baixar", true)} disabled={gerandoPdf !== null} className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-4 text-[13.5px] font-semibold transition hover:bg-white/8 disabled:opacity-60">
              {gerandoPdf === "baixar" ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} Baixar PDF
            </button>
            <Dialog.Close className="inline-flex h-11 items-center rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13.5px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110">Concluir</Dialog.Close>
          </div>
        </div>
      ) : (
        <>
          <div className="barra-fina min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {faltaClinica && (
              <p className="flex items-start gap-2 rounded-xl border border-aviso/30 bg-aviso/10 px-3.5 py-2.5 text-[12.5px] text-aviso">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <span>
                  O termo usa os dados da clínica, e falta nome, endereço ou contato.{" "}
                  <button type="button" onClick={() => navegar("/configuracoes?aba=clinica")} className="font-semibold underline underline-offset-2">
                    Completar em Configurações → Clínica
                  </button>
                </span>
              </p>
            )}

            {/* Texto do termo (com os dados da clínica) */}
            <div className="barra-fina max-h-64 space-y-3 overflow-y-auto rounded-2xl border border-borda bg-white/2 p-4">
              {secoes.map((secao) => (
                <div key={secao.titulo}>
                  <p className="text-[12.5px] font-bold text-texto">{secao.titulo}</p>
                  {secao.paragrafos.map((paragrafo) => (
                    <p key={paragrafo.slice(0, 40)} className="mt-1 text-[12.5px] leading-relaxed text-texto-suave">
                      {paragrafo}
                    </p>
                  ))}
                </div>
              ))}
            </div>

            {/* Quem assina */}
            <div className="space-y-2.5">
              <p className="text-[13px] font-semibold">Quem assina</p>
              <div className="flex rounded-xl border border-borda bg-white/3 p-1">
                {[false, true].map((ehResponsavel) => (
                  <button
                    key={String(ehResponsavel)}
                    type="button"
                    onClick={() => setAssinaResponsavel(ehResponsavel)}
                    className={cn("h-9 flex-1 rounded-lg text-[13px] font-semibold transition", assinaResponsavel === ehResponsavel ? "bg-ouro text-fundo" : "text-texto-suave hover:text-texto")}
                  >
                    {ehResponsavel ? "Responsável legal" : "O próprio paciente"}
                  </button>
                ))}
              </div>
              {assinaResponsavel && (
                <input
                  value={responsavel}
                  onChange={(evento) => setResponsavel(evento.target.value)}
                  placeholder="Nome completo do responsável"
                  className="h-11 w-full rounded-xl border border-borda-forte bg-white/3 px-3.5 text-[14px] outline-none placeholder:text-texto-apagado focus:border-ouro/60 focus:ring-4 focus:ring-ouro/10"
                />
              )}
            </div>

            {/* Autorizações opcionais */}
            <div className="space-y-2">
              <p className="text-[13px] font-semibold">
                Autorizações <span className="font-normal text-texto-apagado">(opcionais: o paciente escolhe)</span>
              </p>
              {USOS_OPCIONAIS.map((uso) => {
                const ligado = escolhas[uso.id];
                return (
                  <button
                    key={uso.id}
                    type="button"
                    role="switch"
                    aria-checked={ligado}
                    onClick={() => setEscolhas((atual) => ({ ...atual, [uso.id]: !atual[uso.id] }))}
                    className={cn("flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition", ligado ? "border-sucesso/40 bg-sucesso/8" : "border-borda bg-white/2 hover:border-borda-forte")}
                  >
                    <span className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition", ligado ? "bg-sucesso" : "bg-white/15")}>
                      <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-all", ligado ? "left-4.5" : "left-0.5")} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold">
                        {uso.titulo} · <span className={ligado ? "text-sucesso" : "text-texto-apagado"}>{ligado ? "autoriza" : "não autoriza"}</span>
                      </span>
                      <span className="block text-[12px] leading-snug text-texto-suave">{uso.texto}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="rounded-xl border border-borda bg-white/2 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-texto-suave">{declaracao}</p>

            {/* Assinatura */}
            <div className="space-y-2.5">
              <div className="flex rounded-xl border border-borda bg-white/3 p-1">
                {(
                  [
                    ["tela", "Assinar na tela", PenLine],
                    ["papel", "Assinar no papel", Printer],
                  ] as const
                ).map(([valor, rotulo, Icone]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => setForma(valor)}
                    className={cn("inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg text-[13px] font-semibold transition", forma === valor ? "bg-ouro text-fundo" : "text-texto-suave hover:text-texto")}
                  >
                    <Icone className="size-4" /> {rotulo}
                  </button>
                ))}
              </div>
              {forma === "tela" ? (
                <QuadroAssinatura aoMudar={setImagem} />
              ) : (
                <div className="space-y-3 rounded-2xl border border-borda bg-white/2 p-4">
                  <p className="text-[12.5px] text-texto-suave">Imprima o termo já com as escolhas marcadas, peça para o paciente assinar e guarde a via na pasta dele.</p>
                  <button type="button" onClick={() => void pdf("imprimir", false)} disabled={gerandoPdf !== null} className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-4 text-[13px] font-semibold transition hover:bg-white/8 disabled:opacity-60">
                    {gerandoPdf === "imprimir" ? <LoaderCircle className="size-4 animate-spin" /> : <Printer className="size-4" />} Imprimir termo
                  </button>
                  <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-texto-suave">
                    <input type="checkbox" checked={assinouPapel} onChange={(evento) => setAssinouPapel(evento.target.checked)} className="size-4 accent-ouro" />O paciente assinou a via impressa
                  </label>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-borda bg-black/10 px-6 py-4">
            <p className="hidden text-[11.5px] text-texto-apagado sm:block">Modelo baseado na LGPD · vale revisar com um advogado</p>
            <div className="flex gap-3">
              <Dialog.Close className="h-11 rounded-xl px-4 text-[13.5px] font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto">Cancelar</Dialog.Close>
              <button
                type="button"
                onClick={() => void salvar()}
                disabled={!podeSalvar}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13.5px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
              >
                {salvando ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />} Registrar termo
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
