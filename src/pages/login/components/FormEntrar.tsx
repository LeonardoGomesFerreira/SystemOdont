import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Botao } from "@/components/ui/Botao";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { Campo } from "@/components/ui/Campo";
import { entrarSchema, type DadosEntrar } from "@/schemas/auth.schema";
import { entrarComEmail } from "@/services/auth.service";
import { useSaudacao } from "@/hooks/useSaudacao";
import { mensagemDeErro } from "@/services/firebase/erros";
import type { ModoLogin } from "../LoginPage";
import { BotoesSociais } from "./BotoesSociais";

interface FormEntrarProps {
  aoTrocarModo: (modo: ModoLogin) => void;
  aoErrar: () => void;
}

export function FormEntrar({ aoTrocarModo, aoErrar }: FormEntrarProps) {
  // "Bom dia" / "Boa tarde" / "Boa noite" de acordo com a hora atual
  const saudacao = useSaudacao();

  const {
    register,
    handleSubmit,
    formState: { errors, touchedFields, isSubmitting },
  } = useForm<DadosEntrar>({
    resolver: zodResolver(entrarSchema),
    // Valida ao sair do campo e, depois disso, a cada tecla (tempo real)
    mode: "onTouched",
    defaultValues: { email: "", senha: "", lembrar: true },
  });

  async function enviar(dados: DadosEntrar) {
    try {
      const usuario = await entrarComEmail(dados.email, dados.senha, dados.lembrar);
      toast.success(`Bem-vindo de volta, ${usuario.displayName?.split(" ")[0] ?? "doutor(a)"}!`);
    } catch (erro) {
      toast.error(mensagemDeErro(erro));
      aoErrar();
    }
  }

  return (
    <form onSubmit={handleSubmit(enviar)} className="flex flex-col gap-[clamp(0.9rem,2.6dvh,1.5rem)]" noValidate>
      <header>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-ouro uppercase">{saudacao}</p>
        <h1 className="mt-1.5 text-[clamp(1.5rem,3.4dvh,1.75rem)] leading-tight font-bold tracking-tight">Bem-vindo de volta</h1>
        <p className="mt-1 text-sm text-texto-suave">Entre para acessar a sua clínica.</p>
      </header>

      <div className="flex flex-col gap-[clamp(0.6rem,1.8dvh,1rem)]">
        <Campo
          rotulo="E-mail"
          icone={Mail}
          type="email"
          autoComplete="email"
          placeholder="voce@clinica.com.br"
          autoFocus
          erro={errors.email?.message}
          valido={touchedFields.email}
          {...register("email")}
        />
        <Campo
          rotulo="Senha"
          icone={LockKeyhole}
          type="password"
          autoComplete="current-password"
          placeholder="Sua senha"
          erro={errors.senha?.message}
          {...register("senha")}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <CaixaSelecao rotulo="Manter conectado" {...register("lembrar")} />
        <button
          type="button"
          onClick={() => aoTrocarModo("recuperar")}
          className="text-[13.5px] font-medium text-ciano transition-colors hover:text-ciano-suave"
        >
          Esqueci minha senha
        </button>
      </div>

      <Botao type="submit" carregando={isSubmitting} className="group/botao">
        {isSubmitting ? "Entrando..." : "Entrar"}
        {!isSubmitting && <ArrowRight className="size-4.5 transition-transform group-hover/botao:translate-x-1" aria-hidden />}
      </Botao>

      <BotoesSociais aoErrar={aoErrar} />

      <p className="text-center text-sm text-texto-suave">
        Ainda não tem conta?{" "}
        <button
          type="button"
          onClick={() => aoTrocarModo("cadastro")}
          className="font-semibold text-ouro transition-colors hover:text-ouro-claro"
        >
          Criar conta grátis
        </button>
      </p>
    </form>
  );
}