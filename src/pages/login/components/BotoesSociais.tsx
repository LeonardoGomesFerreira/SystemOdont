import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/ui/Botao";
import {
  cancelarLoginNoNavegador,
  entrarComFacebook,
  entrarComGoogle,
  loginSocialPeloNavegador,
} from "@/services/auth.service";
import { foiCancelado, mensagemDeErro } from "@/services/firebase/erros";

type Provedor = "google" | "facebook";

interface BotoesSociaisProps {
  aoErrar: () => void;
  /** Texto do separador. Padrão: "ou continue com". */
  texto?: string;
}

function LogoGoogle() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

function LogoFacebook() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path
        fill="#fff"
        d="M15.12 15.47l.5-3.27h-3.13v-2.12c0-.9.44-1.77 1.84-1.77h1.43V5.53s-1.3-.22-2.53-.22c-2.58 0-4.27 1.57-4.27 4.4v2.49H6.1v3.27h2.86v7.9a11.4 11.4 0 0 0 3.53 0v-7.9h2.63z"
      />
    </svg>
  );
}

/** Ícone do aviso "Continue o login no navegador": logo da conta + carregando no canto. */
function IconeAguardando({ provedor }: { provedor: Provedor }) {
  return (
    <span className="relative grid size-full place-items-center">
      {provedor === "google" ? <LogoGoogle /> : <LogoFacebook />}
      <span className="absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full border border-borda-forte bg-elevado text-ouro shadow-md">
        <LoaderCircle className="size-3 animate-spin" />
      </span>
    </span>
  );
}

/** Separador + botões do Google e do Facebook. */
export function BotoesSociais({ aoErrar, texto = "ou continue com" }: BotoesSociaisProps) {
  const [carregando, setCarregando] = useState<Provedor | null>(null);

  async function entrar(provedor: Provedor) {
    setCarregando(provedor);

    // No desktop o login acontece no navegador: avisa e oferece "Cancelar".
    const aviso = loginSocialPeloNavegador
      ? toast.loading("Continue o login no navegador...", {
          description: `Escolha sua conta ${provedor === "google" ? "Google" : "do Facebook"} e volte para cá.`,
          icon: <IconeAguardando provedor={provedor} />,
          duration: Infinity,
          action: { label: "Cancelar", onClick: () => void cancelarLoginNoNavegador() },
        })
      : undefined;

    try {
      const usuario = provedor === "google" ? await entrarComGoogle() : await entrarComFacebook();
      toast.success(`Bem-vindo, ${usuario.displayName?.split(" ")[0] ?? "doutor(a)"}!`);
    } catch (erro) {
      if (!foiCancelado(erro)) {
        toast.error(mensagemDeErro(erro));
        aoErrar();
      }
    } finally {
      if (aviso !== undefined) toast.dismiss(aviso);
      setCarregando(null);
    }
  }

  return (
    <div className="flex flex-col gap-[clamp(0.6rem,1.8dvh,1rem)]">
      <div className="flex items-center gap-3 text-xs text-texto-apagado">
        <span className="h-px flex-1 bg-linear-to-r from-transparent to-borda-forte" />
        {texto}
        <span className="h-px flex-1 bg-linear-to-l from-transparent to-borda-forte" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Botao
          type="button"
          variante="secundario"
          carregando={carregando === "google"}
          disabled={carregando !== null}
          onClick={() => void entrar("google")}
        >
          {carregando !== "google" && <LogoGoogle />}
          Google
        </Botao>
        <Botao
          type="button"
          variante="secundario"
          carregando={carregando === "facebook"}
          disabled={carregando !== null}
          onClick={() => void entrar("facebook")}
        >
          {carregando !== "facebook" && <LogoFacebook />}
          Facebook
        </Botao>
      </div>
    </div>
  );
}