import { useMemo, useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  Ban,
  Check,
  Download,
  Eye,
  FileArchive,
  FileSignature,
  History,
  LoaderCircle,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  UserX,
  X,
  type LucideIcon,
} from "lucide-react";
import { USOS_OPCIONAIS, type IdUsoOpcional } from "@/constants/lgpd";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { NOME_ACAO, registrarAcesso, registrosDoPaciente, type RegistroAuditoria } from "@/services/auditoria.service";
import { baixarBlob } from "@/services/backup.service";
import { ehAdministrador } from "@/services/consultorio.service";
import { mudarEscolhas, revogarTermo, type Consentimento } from "@/services/consentimentos.service";
import { baixarPdf } from "@/services/envioPdf.service";
import { atenderPedidoDeExclusao, exportarDadosDoPaciente } from "@/services/lgpd.service";
import type { Paciente } from "@/services/pacientes.service";
import { useAuthStore } from "@/stores/auth.store";
import { useConsentimentos } from "@/stores/consentimentos.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";
import { gerarPdfTermoLgpd } from "@/utils/pdf/termoLgpd.pdf";
import { JanelaTermoLgpd } from "./JanelaTermoLgpd";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const DOIS = (numero: number) => String(numero).padStart(2, "0");
const dataCurta = (data: Date) => `${DOIS(data.getDate())}/${DOIS(data.getMonth() + 1)}/${data.getFullYear()}`;
const dataHora = (data: Date) => `${dataCurta(data)} ${DOIS(data.getHours())}:${DOIS(data.getMinutes())}`;
const isoDe = (data: Date) => `${data.getFullYear()}-${DOIS(data.getMonth() + 1)}-${DOIS(data.getDate())}`;

function Acao({ icone: Icone, rotulo, aoClicar, perigo, ocupado }: { icone: LucideIcon; rotulo: string; aoClicar: () => void; perigo?: boolean; ocupado?: boolean }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      disabled={ocupado}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold transition disabled:opacity-60",
        perigo ? "border-borda text-texto-suave hover:border-perigo/40 hover:bg-perigo/10 hover:text-perigo" : "border-borda text-texto-suave hover:border-borda-forte hover:bg-white/5 hover:text-texto",
      )}
    >
      {ocupado ? <LoaderCircle className="size-3.5 animate-spin" /> : <Icone className="size-3.5" />} {rotulo}
    </button>
  );
}

/** Janela simples de confirmação (revogar, pedido de exclusão). */
function Confirmar({
  aberta,
  titulo,
  icone: Icone,
  children,
  rotulo,
  aoConfirmar,
  aoFechar,
  ocupado,
}: {
  aberta: boolean;
  titulo: string;
  icone: LucideIcon;
  children: ReactNode;
  rotulo: string;
  aoConfirmar: () => void;
  aoFechar: () => void;
  ocupado: boolean;
}) {
  const [ciente, setCiente] = useState(false);
  return (
    <Dialog.Root open={aberta} onOpenChange={(valor) => (!valor && !ocupado ? (aoFechar(), setCiente(false)) : undefined)}>
      <AnimatePresence>
        {aberta && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-[60] outline-none w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60"
              >
                <div className="grid size-12 place-items-center rounded-2xl border border-perigo/25 bg-perigo/10 text-perigo">
                  <Icone className="size-5.5" />
                </div>
                <Dialog.Title className="mt-4 text-lg font-semibold tracking-tight">{titulo}</Dialog.Title>
                <div className="mt-2 space-y-2 text-[13px] leading-relaxed text-texto-suave">{children}</div>
                <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13px] text-texto-suave">
                  <input type="checkbox" checked={ciente} onChange={(evento) => setCiente(evento.target.checked)} className="mt-0.5 size-4 accent-ouro" />O pedido foi feito pelo paciente (ou responsável) e eu confirmo.
                </label>
                <div className="mt-6 flex gap-3">
                  <button type="button" onClick={() => (aoFechar(), setCiente(false))} disabled={ocupado} className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 font-semibold transition hover:bg-white/6 disabled:opacity-60">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={aoConfirmar}
                    disabled={!ciente || ocupado}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-perigo font-semibold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110 disabled:opacity-50"
                  >
                    {ocupado && <LoaderCircle className="size-4 animate-spin" />} {rotulo}
                  </button>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/** Quem acessou os dados deste paciente (só dono e administradores). */
function JanelaAcessos({ paciente, aberta, aoFechar }: { paciente: Paciente; aberta: boolean; aoFechar: () => void }) {
  const [registros, setRegistros] = useState<RegistroAuditoria[] | null>(null);
  const [erro, setErro] = useState("");

  function carregar() {
    setRegistros(null);
    setErro("");
    registrosDoPaciente(paciente.id)
      .then(setRegistros)
      .catch(() => setErro("Não consegui carregar os acessos. Confira a internet."));
  }

  return (
    <Dialog.Root open={aberta} onOpenChange={(valor) => (valor ? carregar() : aoFechar())}>
      <AnimatePresence>
        {aberta && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined} onOpenAutoFocus={() => carregar()}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-[60] outline-none flex max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <div className="flex items-center gap-3 border-b border-borda px-6 py-5">
                  <History className="size-5 text-ciano" />
                  <Dialog.Title className="min-w-0 flex-1 truncate text-base font-bold">Acessos a {paciente.nome.split(" ")[0]}</Dialog.Title>
                  <Dialog.Close className="grid size-8 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/6 hover:text-texto" aria-label="Fechar">
                    <X className="size-4.5" />
                  </Dialog.Close>
                </div>
                <div className="barra-fina min-h-0 flex-1 overflow-y-auto px-6 py-4">
                  {erro ? (
                    <p className="text-[13px] text-perigo">{erro}</p>
                  ) : !registros ? (
                    <p className="flex items-center gap-2 text-[13px] text-texto-suave">
                      <LoaderCircle className="size-4 animate-spin text-ouro" /> Carregando...
                    </p>
                  ) : registros.length === 0 ? (
                    <p className="text-[13px] text-texto-apagado">Nenhum acesso registrado ainda. O registro começou quando a LGPD foi instalada no sistema.</p>
                  ) : (
                    <ol className="space-y-2.5">
                      {registros.map((registro) => (
                        <li key={registro.id} className="flex gap-3 text-[12.5px]">
                          <span className="w-28 shrink-0 text-texto-apagado tabular-nums">{registro.em ? dataHora(registro.em) : "agora"}</span>
                          <span className="min-w-0">
                            <b className="text-texto">{registro.nome || "Alguém"}</b> <span className="text-texto-suave">{NOME_ACAO[registro.acao].toLowerCase()} · {registro.area}</span>
                            {registro.detalhe && <span className="block text-texto-apagado">{registro.detalhe}</span>}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/** Ficha do paciente → Privacidade (LGPD). */
export function BlocoLgpd({ paciente }: { paciente: Paciente }) {
  const consentimento = useConsentimentos((estado) => estado.porPaciente.get(paciente.id));
  const administrador = ehAdministrador(useAuthStore((estado) => estado.consultorio?.papel));
  const perfil = usePerfil();
  const assinatura = useMemo(() => assinaturaDoPerfil(perfil), [perfil]);

  const [coletar, setColetar] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [revogar, setRevogar] = useState(false);
  const [exclusao, setExclusao] = useState(false);
  const [acessos, setAcessos] = useState(false);

  const assinado = Boolean(consentimento?.aceitoEm);

  function pdfDoTermo(consentido: Consentimento) {
    return gerarPdfTermoLgpd(
      {
        paciente: { nome: paciente.nome, cpf: paciente.cpf, responsavel: consentido.assinante && consentido.assinante !== paciente.nome ? consentido.assinante : "" },
        escolhas: consentido.escolhas,
        assinaturaPaciente: consentido.forma === "tela" ? consentido.assinatura : null,
        data: consentido.aceitoEm ? isoDe(consentido.aceitoEm) : isoDe(new Date()),
        registro: consentido.aceitoEm
          ? `${consentido.forma === "tela" ? "Assinado na tela do SystemOdont" : "Assinado no papel (via guardada na clínica)"} em ${dataHora(consentido.aceitoEm)}${consentido.registradoPor ? ` · registrado por ${consentido.registradoPor}` : ""}`
          : undefined,
      },
      assinatura,
    );
  }

  async function baixarTermo() {
    if (!consentimento) return;
    setOcupado("pdf");
    try {
      const { pdf, nome } = await pdfDoTermo(consentimento);
      baixarPdf(pdf, nome);
      registrarAcesso({ acao: "imprimiu", area: "Termo LGPD", pacienteId: paciente.id, pacienteNome: paciente.nome, chave: `pdf-termo:${paciente.id}` });
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar o PDF");
    } finally {
      setOcupado(null);
    }
  }

  async function exportar() {
    setOcupado("exportar");
    try {
      const termo = consentimento?.aceitoEm ? await pdfDoTermo(consentimento) : null;
      const { arquivo, nome } = await exportarDadosDoPaciente(paciente, assinatura.clinica, termo);
      baixarBlob(nome, arquivo);
      notificar.sucesso("Dados do paciente exportados", { descricao: "O .zip está na pasta Downloads. Entregue ao paciente por um meio seguro.", icone: FileArchive });
    } catch (erro) {
      notificar.falha(erro, "Não consegui exportar");
    } finally {
      setOcupado(null);
    }
  }

  async function alternarEscolha(id: IdUsoOpcional) {
    if (!consentimento) return;
    setOcupado(id);
    try {
      await mudarEscolhas(paciente.id, { ...consentimento.escolhas, [id]: !consentimento.escolhas[id] }, consentimento);
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar");
    } finally {
      setOcupado(null);
    }
  }

  async function confirmarRevogacao() {
    if (!consentimento) return;
    setOcupado("revogar");
    try {
      await revogarTermo(paciente.id, consentimento);
      notificar.sucesso("Consentimento revogado", { descricao: "As autorizações foram desligadas. O prontuário continua guardado, como manda a lei.", icone: ShieldOff });
      setRevogar(false);
    } catch (erro) {
      notificar.falha(erro, "Não consegui revogar");
    } finally {
      setOcupado(null);
    }
  }

  async function confirmarExclusao() {
    setOcupado("exclusao");
    try {
      const { conversasApagadas } = await atenderPedidoDeExclusao(paciente, consentimento);
      notificar.sucesso("Pedido de exclusão atendido", {
        descricao: `Contato e endereço apagados${conversasApagadas ? ` e ${conversasApagadas} conversa(s) do chat` : ""}. O prontuário fica guardado pelo prazo legal.`,
        icone: UserX,
      });
      setExclusao(false);
    } catch (erro) {
      notificar.falha(erro, "Não consegui atender o pedido");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <section className={cn("rounded-2xl border px-4 py-3.5", consentimento?.restritoEm ? "border-perigo/30 bg-perigo/4" : assinado ? "border-sucesso/25 bg-sucesso/4" : "border-aviso/30 bg-aviso/5")}>
      <div className="flex items-center gap-2.5">
        {assinado ? <ShieldCheck className="size-4.5 text-sucesso" /> : <ShieldAlert className="size-4.5 text-aviso" />}
        <p className="flex-1 text-[13px] font-semibold">Privacidade (LGPD)</p>
        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", assinado ? "bg-sucesso/12 text-sucesso" : "bg-aviso/12 text-aviso")}>{assinado ? "Termo assinado" : "Termo pendente"}</span>
      </div>

      <p className="mt-1.5 text-[12px] text-texto-suave">
        {assinado && consentimento?.aceitoEm
          ? `Assinado ${consentimento.forma === "tela" ? "na tela" : "no papel"} em ${dataCurta(consentimento.aceitoEm)}${consentimento.assinante && consentimento.assinante !== paciente.nome ? ` por ${consentimento.assinante} (responsável)` : ""}.`
          : consentimento?.historico.some((evento) => evento.acao === "revogou")
            ? "O paciente revogou o consentimento. Colete de novo se ele quiser autorizar."
            : "Colete o termo para informar o paciente sobre o uso dos dados e registrar as autorizações dele."}
      </p>

      {consentimento?.restritoEm && (
        <p className="mt-2 flex items-start gap-1.5 text-[12px] text-perigo">
          <Ban className="mt-0.5 size-3.5 shrink-0" /> Pedido de exclusão atendido em {dataCurta(consentimento.restritoEm)}: contato apagado e prontuário guardado por obrigação legal.
        </p>
      )}

      {assinado && consentimento && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {USOS_OPCIONAIS.map((uso) => {
            const ligado = consentimento.escolhas[uso.id];
            return (
              <button
                key={uso.id}
                type="button"
                onClick={() => void alternarEscolha(uso.id)}
                disabled={ocupado === uso.id}
                title={`${uso.texto} Clique para mudar.`}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition disabled:opacity-60",
                  ligado ? "border-sucesso/35 bg-sucesso/10 text-sucesso" : "border-borda bg-white/3 text-texto-apagado line-through decoration-1",
                )}
              >
                {ocupado === uso.id ? <LoaderCircle className="size-3 animate-spin" /> : ligado ? <Check className="size-3" /> : <X className="size-3" />}
                {uso.titulo}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Acao icone={FileSignature} rotulo={assinado ? "Assinar de novo" : "Coletar termo"} aoClicar={() => setColetar(true)} />
        {assinado && <Acao icone={Download} rotulo="PDF do termo" aoClicar={() => void baixarTermo()} ocupado={ocupado === "pdf"} />}
        <Acao icone={FileArchive} rotulo="Exportar dados" aoClicar={() => void exportar()} ocupado={ocupado === "exportar"} />
        {administrador && <Acao icone={Eye} rotulo="Acessos" aoClicar={() => setAcessos(true)} />}
        {assinado && <Acao icone={ShieldOff} rotulo="Revogar" perigo aoClicar={() => setRevogar(true)} />}
        {!consentimento?.restritoEm && <Acao icone={UserX} rotulo="Pedido de exclusão" perigo aoClicar={() => setExclusao(true)} />}
      </div>

      <JanelaTermoLgpd paciente={coletar ? paciente : null} anterior={consentimento} aoFechar={() => setColetar(false)} />
      {administrador && <JanelaAcessos paciente={paciente} aberta={acessos} aoFechar={() => setAcessos(false)} />}

      <Confirmar aberta={revogar} titulo="Revogar o consentimento?" icone={ShieldOff} rotulo="Revogar" ocupado={ocupado === "revogar"} aoFechar={() => setRevogar(false)} aoConfirmar={() => void confirmarRevogacao()}>
        <p>O termo deixa de valer e as autorizações (lembretes e imagens) são desligadas. Não mande mais lembretes para este paciente.</p>
        <p>O prontuário continua guardado: a lei obriga a clínica a mantê-lo.</p>
      </Confirmar>

      <Confirmar aberta={exclusao} titulo="Atender pedido de exclusão?" icone={UserX} rotulo="Apagar o que é permitido" ocupado={ocupado === "exclusao"} aoFechar={() => setExclusao(false)} aoConfirmar={() => void confirmarExclusao()}>
        <p>
          <b className="text-texto">Será apagado:</b> telefone, e-mail, endereço, telefone do responsável e as conversas do chat. As autorizações são desligadas e o paciente fica inativo.
        </p>
        <p>
          <b className="text-texto">Fica guardado:</b> nome, CPF e o prontuário (anamnese, odontograma, evoluções, receitas, atestados e orçamentos). A legislação e o CFO obrigam a clínica a guardar o prontuário por anos, mesmo que o paciente peça — a LGPD permite isso (art. 16, I).
        </p>
        <p className="text-[12px] text-texto-apagado">Dica: antes, use “Exportar dados” para entregar uma cópia ao paciente.</p>
      </Confirmar>
    </section>
  );
}
