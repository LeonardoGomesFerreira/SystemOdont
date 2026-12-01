import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FileWarning, LoaderCircle } from "lucide-react";

/**
 * Mostra o PDF de verdade (o mesmo que vai ser baixado/enviado),
 * atualizando sozinho um instante depois de cada mudança.
 */
export function PreviaPdf({ gerar, chave }: { gerar: () => Promise<Blob>; /** Muda quando o conteúdo muda. */ chave: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [gerando, setGerando] = useState(true);
  const [falhou, setFalhou] = useState(false);
  const gerarRef = useRef(gerar);
  gerarRef.current = gerar;

  useEffect(() => {
    let cancelado = false;
    setGerando(true);
    const espera = window.setTimeout(async () => {
      try {
        const pdf = await gerarRef.current();
        if (cancelado) return;
        const novo = URL.createObjectURL(pdf);
        setUrl((anterior) => {
          if (anterior) window.setTimeout(() => URL.revokeObjectURL(anterior), 1000);
          return novo;
        });
        setFalhou(false);
      } catch (erro) {
        console.warn("Prévia do PDF:", erro);
        if (!cancelado) setFalhou(true);
      } finally {
        if (!cancelado) setGerando(false);
      }
    }, 450);
    return () => {
      cancelado = true;
      window.clearTimeout(espera);
    };
  }, [chave]);

  useEffect(() => () => setUrl((atual) => (atual && URL.revokeObjectURL(atual), null)), []);

  return (
    <div className="relative aspect-[210/297] w-full overflow-hidden rounded-xl border border-borda bg-white shadow-xl shadow-black/30">
      {url && !falhou && (
        <iframe
          key={url}
          src={`${url}#toolbar=0&navpanes=0&statusbar=0&view=FitH`}
          title="Prévia do documento"
          className="absolute inset-0 size-full"
        />
      )}
      <AnimatePresence>
        {gerando && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur"
          >
            <LoaderCircle className="size-3.5 animate-spin" /> Atualizando
          </motion.div>
        )}
      </AnimatePresence>
      {falhou && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div>
            <FileWarning className="mx-auto size-8 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-slate-700">Não consegui montar a prévia</p>
            <p className="mt-0.5 text-xs text-slate-500">Confira os campos e tente de novo.</p>
          </div>
        </div>
      )}
    </div>
  );
}
