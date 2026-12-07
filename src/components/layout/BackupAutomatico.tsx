import { useEffect } from "react";
import { getDocFromServer } from "firebase/firestore";
import { DatabaseBackup } from "lucide-react";
import { backupVencido, fazerBackup, lerConfigBackup } from "@/services/backup.service";
import { ehAdministrador } from "@/services/consultorio.service";
import { meuConsultorio } from "@/services/firebase/dados";
import { useAuthStore } from "@/stores/auth.store";
import { hojeIso } from "@/utils/datas";
import { notificar } from "@/utils/notificar";

/** Espera o sistema abrir e sincronizar antes de olhar se está na hora. */
const ESPERA = 20_000;

/**
 * Backup automático (a cada 15 ou 30 dias, configurado em Configurações →
 * Dados e cópia). Roda só para dono/administradores, com internet. A data do
 * último backup fica na clínica: o primeiro administrador que abrir o sistema
 * quando estiver na hora baixa o arquivo; os outros computadores não repetem.
 */
export function BackupAutomatico() {
  const id = useAuthStore((estado) => estado.consultorio?.id);
  const papel = useAuthStore((estado) => estado.consultorio?.papel);

  useEffect(() => {
    if (!id || !ehAdministrador(papel)) return;
    let cancelado = false;
    const chave = `systemodont:backup-auto:${id}`;

    const relogio = window.setTimeout(async () => {
      if (cancelado || !navigator.onLine) return;
      try {
        // Já tentou hoje neste computador? Não insiste (evita baixar várias vezes)
        if (localStorage.getItem(chave) === hojeIso()) return;
      } catch {
        /* sem armazenamento: segue */
      }
      try {
        const config = lerConfigBackup((await getDocFromServer(meuConsultorio())).data());
        if (cancelado || !backupVencido(config)) return;
        try {
          localStorage.setItem(chave, hojeIso());
        } catch {
          /* segue */
        }
        notificar.info("Fazendo o backup automático...", { id: "backup-auto", icone: DatabaseBackup, duracao: 60_000, descricao: "Pode continuar usando o sistema normalmente." });
        const backup = await fazerBackup(undefined, true);
        if (cancelado) return;
        const quantos = Object.values(backup.totais).reduce((soma, valor) => soma + valor, 0);
        notificar.sucesso("Backup automático feito", {
          id: "backup-auto",
          icone: DatabaseBackup,
          duracao: 9000,
          descricao: `${quantos.toLocaleString("pt-BR")} registros salvos num .zip na pasta Downloads. O próximo é daqui a ${config.frequenciaDias} dias.`,
        });
      } catch (erro) {
        if (!cancelado) notificar.aviso("O backup automático não deu certo", { id: "backup-auto", descricao: "Faça um manual em Configurações → Dados e cópia. Amanhã ele tenta de novo." });
        console.warn("Backup automático:", erro);
      }
    }, ESPERA);

    return () => {
      cancelado = true;
      window.clearTimeout(relogio);
    };
  }, [id, papel]);

  return null;
}
