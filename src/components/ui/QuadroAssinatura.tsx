import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Eraser, PenLine } from "lucide-react";
import { cn } from "@/utils/classes";

interface Props {
  /** Chamado com a imagem (PNG data URL) a cada traço, ou null quando limpa. */
  aoMudar: (imagem: string | null) => void;
  className?: string;
}

/**
 * Quadro para assinar com o mouse, o dedo (tela touch) ou caneta.
 * A tinta sai sempre escura (para o PDF), mesmo no tema escuro.
 */
export function QuadroAssinatura({ aoMudar, className }: Props) {
  const tela = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const [vazio, setVazio] = useState(true);

  // Tamanho real do quadro (nítido em telas de alta resolução)
  useEffect(() => {
    const canvas = tela.current;
    if (!canvas) return;
    const ajustar = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const escala = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * escala);
      canvas.height = Math.round(height * escala);
      const contexto = canvas.getContext("2d");
      if (!contexto) return;
      contexto.scale(escala, escala);
      contexto.lineCap = "round";
      contexto.lineJoin = "round";
      contexto.strokeStyle = "#0f172a";
      contexto.lineWidth = 2.2;
      setVazio(true);
      aoMudar(null);
    };
    ajustar();
    // Mudou o tamanho da janela: o quadro é refeito (a assinatura precisa ser feita de novo)
    const observador = new ResizeObserver(() => ajustar());
    observador.observe(canvas);
    return () => observador.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function ponto(evento: PointerEvent<HTMLCanvasElement>) {
    const caixa = evento.currentTarget.getBoundingClientRect();
    return { x: evento.clientX - caixa.left, y: evento.clientY - caixa.top };
  }

  function exportar() {
    const canvas = tela.current;
    if (!canvas) return;
    // Recorta numa imagem menor (arquivo leve) mantendo a proporção
    const saida = document.createElement("canvas");
    const largura = 600;
    saida.width = largura;
    saida.height = Math.round((canvas.height / canvas.width) * largura);
    saida.getContext("2d")?.drawImage(canvas, 0, 0, saida.width, saida.height);
    aoMudar(saida.toDataURL("image/png"));
  }

  function comecar(evento: PointerEvent<HTMLCanvasElement>) {
    evento.currentTarget.setPointerCapture(evento.pointerId);
    desenhando.current = true;
    ultimo.current = ponto(evento);
    const contexto = tela.current?.getContext("2d");
    if (contexto && ultimo.current) {
      contexto.beginPath();
      contexto.arc(ultimo.current.x, ultimo.current.y, 1.1, 0, Math.PI * 2);
      contexto.fillStyle = "#0f172a";
      contexto.fill();
    }
  }

  function mover(evento: PointerEvent<HTMLCanvasElement>) {
    if (!desenhando.current || !ultimo.current) return;
    const contexto = tela.current?.getContext("2d");
    if (!contexto) return;
    const atual = ponto(evento);
    // Caneta com pressão: traço mais grosso quando aperta mais
    contexto.lineWidth = evento.pointerType === "pen" && evento.pressure > 0 ? 1.2 + evento.pressure * 2.4 : 2.2;
    contexto.beginPath();
    contexto.moveTo(ultimo.current.x, ultimo.current.y);
    contexto.lineTo(atual.x, atual.y);
    contexto.stroke();
    ultimo.current = atual;
    if (vazio) setVazio(false);
  }

  function terminar() {
    if (!desenhando.current) return;
    desenhando.current = false;
    ultimo.current = null;
    setVazio(false);
    exportar();
  }

  function limpar() {
    const canvas = tela.current;
    const contexto = canvas?.getContext("2d");
    if (!canvas || !contexto) return;
    contexto.save();
    contexto.setTransform(1, 0, 0, 1, 0, 0);
    contexto.clearRect(0, 0, canvas.width, canvas.height);
    contexto.restore();
    setVazio(true);
    aoMudar(null);
  }

  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-borda-forte bg-white", className)}>
      <canvas
        ref={tela}
        onPointerDown={comecar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerCancel={terminar}
        aria-label="Quadro para assinar"
        className="block h-40 w-full cursor-crosshair touch-none"
      />
      {/* Linha de base, como numa folha */}
      <span aria-hidden className="pointer-events-none absolute inset-x-8 bottom-9 border-b border-dashed border-slate-300" />
      {vazio && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-[13px] font-medium text-slate-400">
          <PenLine className="size-4" /> Assine aqui com o mouse, o dedo ou a caneta
        </span>
      )}
      {!vazio && (
        <button
          type="button"
          onClick={limpar}
          className="absolute top-2 right-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
        >
          <Eraser className="size-3.5" /> Limpar
        </button>
      )}
    </div>
  );
}
