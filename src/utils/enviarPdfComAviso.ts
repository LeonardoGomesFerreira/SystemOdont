import { FileCheck2, MonitorSmartphone, Send } from "lucide-react";
import { enviarPdfWhatsApp, enviarPeloComputador, podeEnviarDireto, type EnvioPdf } from "@/services/envioPdf.service";
import { mensagemDeErro } from "@/services/firebase/erros";
import { notificar } from "@/utils/notificar";
import { primeiroNome } from "@/utils/texto";

/**
 * Manda o PDF pelo WhatsApp mostrando o andamento nas notificações:
 * "Enviando..." → "Enviado ✓" (com "Ver conversa"), ou o modo do computador.
 */
export async function enviarPdfComAviso(
  envio: EnvioPdf,
  { rotulo, feminino = false, aoVerConversa }: { /** "Orçamento", "Receita"... */ rotulo: string; feminino?: boolean; aoVerConversa?: () => void },
): Promise<boolean> {
  const oQue = `${feminino ? "a" : "o"} ${rotulo.toLowerCase()}`;
  const id = `envio-pdf-${envio.paciente.id}`;
  const nome = primeiroNome(envio.paciente.nome) || envio.paciente.nome;
  const { conectado, janelaAberta } = podeEnviarDireto(envio.paciente.id);

  if (!envio.paciente.telefone.trim()) {
    notificar.aviso("Paciente sem telefone", { descricao: "Cadastre o celular do paciente para mandar pelo WhatsApp." });
    return false;
  }

  if (conectado && janelaAberta) notificar.info(`Enviando ${oQue} para ${nome}...`, { id, icone: Send, duracao: 30_000 });

  try {
    const resultado = await enviarPdfWhatsApp(envio);
    if (resultado === "enviado") {
      notificar.sucesso(`${rotulo} ${feminino ? "enviada" : "enviado"}`, {
        id,
        icone: FileCheck2,
        descricao: `PDF entregue para ${nome} pelo WhatsApp.`,
        ...(aoVerConversa ? { acao: { rotulo: "Ver conversa", aoClicar: aoVerConversa } } : {}),
      });
    } else {
      notificar.info("PDF salvo em Downloads", {
        id,
        icone: MonitorSmartphone,
        duracao: 10_000,
        descricao:
          conectado && !janelaAberta
            ? `${nome} não mandou mensagem nas últimas 24 h, e o WhatsApp oficial só aceita PDF dentro desse prazo. Abri a conversa no WhatsApp do computador: arraste o PDF para lá.`
            : "O WhatsApp abriu na conversa do paciente com a mensagem pronta: arraste o PDF da pasta Downloads para lá e envie.",
      });
    }
    return true;
  } catch (erro) {
    notificar.erro(`Não foi possível enviar ${oQue}`, {
      id,
      duracao: 12_000,
      descricao: mensagemDeErro(erro),
      acao: { rotulo: "Enviar pelo computador", aoClicar: () => void enviarPeloComputador(envio) },
    });
    return false;
  }
}
