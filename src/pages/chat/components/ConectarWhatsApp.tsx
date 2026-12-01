import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, Building2, Check, Copy, ExternalLink, Hash, KeyRound, LoaderCircle, Plug, PlugZap, ShieldCheck, Unplug } from "lucide-react";
import { Campo } from "@/components/ui/Campo";
import { db } from "@/services/firebase/conexao";
import { conectarWhatsApp, desconectarWhatsApp, type IntegracaoWhatsApp } from "@/services/whatsapp.service";
import { abrirLink } from "@/utils/links";
import { notificar } from "@/utils/notificar";
import { BotaoModal, ModalChat } from "./ModalChat";

/** Endereço do webhook (a Meta chama ele quando chega mensagem). */
export const URL_WEBHOOK = `https://southamerica-east1-${db.app.options.projectId ?? "SEU-PROJETO"}.cloudfunctions.net/webhookWhatsApp`;

interface ConectarWhatsAppProps {
  aberto: boolean;
  integracao: IntegracaoWhatsApp;
  aoFechar: () => void;
}

/** Conectar (ou desconectar) o número do WhatsApp Business da clínica. */
export function ConectarWhatsApp({ aberto, integracao, aoFechar }: ConectarWhatsAppProps) {
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [token, setToken] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setPhoneNumberId(integracao.phoneNumberId);
    setWabaId(integracao.wabaId);
    setToken("");
    setErros({});
  }, [aberto, integracao.phoneNumberId, integracao.wabaId]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(URL_WEBHOOK);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    } catch {
      notificar.aviso("Não deu para copiar", { descricao: "Selecione o endereço e copie com Ctrl+C." });
    }
  }

  async function conectar(evento: FormEvent) {
    evento.preventDefault();
    const novos: Record<string, string> = {};
    if (!/^\d{6,}$/.test(phoneNumberId.trim())) novos.phoneNumberId = "Só números (está em WhatsApp → Configuração da API).";
    if (!/^\d{6,}$/.test(wabaId.trim())) novos.wabaId = "Só números (ID da conta do WhatsApp Business).";
    if (token.trim().length < 30) novos.token = "Cole o token de acesso permanente (é bem comprido).";
    setErros(novos);
    if (Object.keys(novos).length > 0) return;

    setSalvando(true);
    try {
      const conectada = await conectarWhatsApp({ phoneNumberId: phoneNumberId.trim(), wabaId: wabaId.trim(), token: token.trim() });
      notificar.sucesso("WhatsApp conectado", { descricao: conectada.nomeVerificado ? `${conectada.nomeVerificado} · ${conectada.numero}` : conectada.numero, icone: PlugZap });
      aoFechar();
    } catch (erro) {
      notificar.falha(erro, "Não consegui conectar o WhatsApp");
    } finally {
      setSalvando(false);
    }
  }

  async function desconectar() {
    setSalvando(true);
    try {
      await desconectarWhatsApp();
      notificar.info("WhatsApp desconectado", { descricao: "O chat volta a abrir as mensagens no WhatsApp do computador.", icone: Unplug });
      aoFechar();
    } catch (erro) {
      notificar.falha(erro, "Não consegui desconectar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <ModalChat
      aberto={aberto}
      aoFechar={aoFechar}
      icone={integracao.conectado ? BadgeCheck : Plug}
      titulo={integracao.conectado ? "WhatsApp conectado" : "Conectar WhatsApp Business"}
      subtitulo={integracao.conectado ? "Mensagens enviadas e recebidas aqui dentro." : "Use a API oficial da Meta para conversar daqui."}
      largo
      rodape={
        integracao.conectado ? (
          <>
            <BotaoModal aoClicar={() => void desconectar()} desativado={salvando}>
              <Unplug className="size-4" /> Desconectar
            </BotaoModal>
            <BotaoModal principal aoClicar={aoFechar}>
              Pronto
            </BotaoModal>
          </>
        ) : (
          <>
            <BotaoModal aoClicar={aoFechar}>Cancelar</BotaoModal>
            <BotaoModal principal tipo="submit" formulario="form-conectar-whatsapp" desativado={salvando}>
              {salvando ? <LoaderCircle className="size-4 animate-spin" /> : <PlugZap className="size-4" />} Conectar
            </BotaoModal>
          </>
        )
      }
    >
      {integracao.conectado && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex items-center gap-3 rounded-2xl border border-sucesso/30 bg-sucesso/8 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-sucesso/15 text-sucesso">
            <BadgeCheck className="size-5.5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[14.5px] font-semibold">{integracao.nomeVerificado || "Número conectado"}</p>
            <p className="truncate text-[12.5px] text-texto-suave">{integracao.numero}</p>
          </div>
        </motion.div>
      )}

      {/* Passo a passo */}
      <ol className="space-y-2.5 text-[12.5px] text-texto-suave">
        <Passo numero={1}>
          No <b className="text-texto">Meta for Developers</b>, crie um app do tipo <b className="text-texto">Empresa</b> e adicione o produto <b className="text-texto">WhatsApp</b>.{" "}
          <button type="button" onClick={() => void abrirLink("https://developers.facebook.com/apps")} className="inline-flex items-center gap-1 font-semibold text-ciano hover:underline">
            Abrir <ExternalLink className="size-3" />
          </button>
        </Passo>
        <Passo numero={2}>
          Em <b className="text-texto">WhatsApp → Configuração</b>, cole este endereço em <b className="text-texto">URL de retorno</b>, use o token de verificação que você definiu no servidor e assine o campo <b className="text-texto">messages</b>:
          <span className="mt-2 flex items-center gap-2 rounded-xl border border-borda-forte bg-fundo/60 p-1.5 pl-3">
            <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-texto select-all">{URL_WEBHOOK}</code>
            <button type="button" onClick={() => void copiar()} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-white/6 px-2.5 text-[12px] font-semibold text-texto transition hover:bg-white/10">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={String(copiado)} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} className="inline-flex">
                  {copiado ? <Check className="size-3.5 text-sucesso" /> : <Copy className="size-3.5" />}
                </motion.span>
              </AnimatePresence>
              {copiado ? "Copiado" : "Copiar"}
            </button>
          </span>
        </Passo>
        <Passo numero={3}>
          Gere um <b className="text-texto">token permanente</b> (Configurações do negócio → Usuários do sistema) com as permissões <code className="text-texto">whatsapp_business_messaging</code> e <code className="text-texto">whatsapp_business_management</code>, e preencha abaixo.
        </Passo>
      </ol>

      {!integracao.conectado && (
        <form id="form-conectar-whatsapp" onSubmit={(evento) => void conectar(evento)} noValidate className="mt-5 grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Phone Number ID" icone={Hash} inputMode="numeric" value={phoneNumberId} onChange={(evento) => setPhoneNumberId(evento.target.value.replace(/\D/g, ""))} erro={erros.phoneNumberId} placeholder="1234567890" />
          <Campo rotulo="ID da conta (WABA ID)" icone={Building2} inputMode="numeric" value={wabaId} onChange={(evento) => setWabaId(evento.target.value.replace(/\D/g, ""))} erro={erros.wabaId} placeholder="9876543210" />
          <Campo rotulo="Token de acesso" icone={KeyRound} type="password" autoComplete="off" value={token} onChange={(evento) => setToken(evento.target.value)} erro={erros.token} placeholder="EAAG…" className="sm:col-span-2" />
          <p className="flex items-start gap-2 text-[11.5px] text-texto-apagado sm:col-span-2">
            <ShieldCheck className="mt-px size-3.5 shrink-0 text-sucesso" />O token vai direto para o servidor e fica guardado lá, protegido. Ele nunca é salvo neste computador nem aparece de novo na tela.
          </p>
        </form>
      )}
    </ModalChat>
  );
}

function Passo({ numero, children }: { numero: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full border border-borda-forte bg-white/4 text-[11px] font-bold text-texto">{numero}</span>
      <span className="min-w-0 flex-1 leading-relaxed">{children}</span>
    </li>
  );
}
