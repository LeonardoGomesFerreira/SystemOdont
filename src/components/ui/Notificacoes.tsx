import { useEffect } from "react";
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert } from "lucide-react";
import { Toaster } from "sonner";
import { useTema } from "@/stores/tema.store";
import { desfazerUltima } from "@/utils/notificar";

/**
 * Notificações (toasts) do sistema inteiro, no visual do SystemOdont.
 * Fica uma vez só, no App.tsx.
 *
 * Nas telas, use SEMPRE o notificar (utils/notificar.tsx):
 *   notificar.sucesso / info / aviso / erro / falha / desfazer
 * Este componente desenha a moldura de todas e cuida do Ctrl+Z.
 * (Se sobrar algum toast() antigo, ele também fica no mesmo estilo.)
 */
export function Notificacoes() {
  // Ctrl+Z (fora de campos de texto): desfaz a última exclusão / mudança
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (!(evento.ctrlKey || evento.metaKey) || evento.shiftKey || evento.key.toLowerCase() !== "z") return;
      const alvo = evento.target as HTMLElement;
      if (alvo.closest("input, textarea, select, [contenteditable]")) return;
      if (desfazerUltima()) evento.preventDefault();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  const escuro = useTema((estado) => estado.escuro);
  const caixaIcone = "**:data-icon:border";

  return (
    <Toaster
      theme={escuro ? "dark" : "light"}
      position="top-right"
      gap={10}
      offset={20}
      visibleToasts={4}
      closeButton
      className="[--width:min(26rem,calc(100vw-2rem))]!"
      icons={{
        success: <CircleCheck className="size-4.5" />,
        error: <CircleAlert className="size-4.5" />,
        info: <Info className="size-4.5" />,
        warning: <TriangleAlert className="size-4.5" />,
        loading: <LoaderCircle className="size-4.5 animate-spin" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group flex w-(--width) items-center gap-3 overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 py-3 pr-11 pl-3 text-texto shadow-2xl shadow-black/50 backdrop-blur-xl font-sans",
          icon: "relative grid size-10 shrink-0 place-items-center rounded-xl border-borda bg-white/5 text-texto-suave [&>svg]:m-0",
          // O sonner deixa o carregando "solto" (absolute) e ele ia parar no meio do texto: aqui ele volta para dentro do quadradinho
          loader: "static! translate-none! transform-none! grid place-items-center",
          content: "min-w-0 flex-1",
          title: "text-[13.5px] leading-snug font-semibold",
          description: "mt-0.5 text-[12.5px] leading-snug text-texto-suave",
          actionButton:
            "shrink-0 rounded-xl border border-ouro/35 bg-ouro/10 px-3 py-2 text-[12.5px] font-bold text-ouro transition hover:bg-ouro hover:text-fundo",
          cancelButton: "shrink-0 rounded-xl px-3 py-2 text-[12.5px] font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto",
          closeButton:
            "absolute! top-1/2! right-2.5! left-auto! grid! size-7! -translate-y-1/2! transform-none! place-items-center rounded-lg border-0! bg-transparent! text-texto-apagado transition hover:bg-white/8! hover:text-texto",
          success: `${caixaIcone} **:data-icon:border-sucesso/30 **:data-icon:bg-sucesso/12 **:data-icon:text-sucesso`,
          error: `${caixaIcone} border-perigo/30! **:data-icon:border-perigo/30 **:data-icon:bg-perigo/12 **:data-icon:text-perigo`,
          info: `${caixaIcone} **:data-icon:border-ciano/30 **:data-icon:bg-ciano/12 **:data-icon:text-ciano`,
          warning: `${caixaIcone} **:data-icon:border-aviso/30 **:data-icon:bg-aviso/12 **:data-icon:text-aviso`,
          loading: `${caixaIcone} **:data-icon:border-ouro/30 **:data-icon:bg-ouro/12 **:data-icon:text-ouro`,
        },
      }}
    />
  );
}