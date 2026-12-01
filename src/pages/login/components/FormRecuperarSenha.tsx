import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, KeyRound, Mail, MailCheck, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { recuperarSenhaSchema, type DadosRecuperarSenha } from "@/schemas/auth.schema";
import { recuperarSenha } from "@/services/auth.service";
import { mensagemDeErro } from "@/services/firebase/erros";
import type { ModoLogin } from "../LoginPage";

interface FormRecuperarSenhaProps {
  aoTrocarModo: (modo: ModoLogin) => void;
  aoErrar: () => void;
}

const SUAVE = [0.22, 1, 0.36, 1] as const;

export function FormRecuperarSenha({ aoTrocarModo, aoErrar }: FormRecuperarSenhaProps) {
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, touchedFields, isSubmitting },
  } = useForm<DadosRecuperarSenha>({
    resolver: zodResolver(recuperarSenhaSchema),
    mode: "onTouched",
    defaultValues: { email: "" },
  });

  async function enviar(dados: DadosRecuperarSenha) {
    try {
      await recuperarSenha(dados.email);
      setEnviadoPara(dados.email.trim());
    } catch (erro) {
      /*
       * Conta que não existe NÃO vira erro na tela: dizer "este e-mail não tem conta"
       * entregaria a quem estiver testando endereços quais deles são clientes.
       */
      const codigo = (erro as { code?: string }).code;
      if (codigo === "auth/user-not-found" || codigo === "auth/invalid-credential") {
        setEnviadoPara(dados.email.trim());
        return;
      }
      toast.error(mensagemDeErro(erro));
      aoErrar();
    }
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {enviadoPara ? (
        <motion.div
          key="enviado"
          className="flex flex-col gap-[clamp(0.9rem,2.6dvh,1.5rem)]"
          initial={{ opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -14 }}
          transition={{ duration: 0.25, ease: SUAVE }}
        >
          <motion.span
            className="grid size-14 place-items-center rounded-2xl bg-linear-to-br from-sucesso/25 to-ciano/15 ring-1 ring-sucesso/40"
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.1 }}
          >
            <MailCheck className="size-7 text-sucesso" aria-hidden />
          </motion.span>
          <div>
            <h1 className="text-[clamp(1.4rem,3.2dvh,1.6rem)] font-bold tracking-tight">Confira seu e-mail</h1>
            <p className="mt-2 text-sm leading-relaxed text-texto-suave">
              Se existir uma conta com <strong className="font-semibold text-texto">{enviadoPara}</strong>, o link para
              criar uma senha nova já está a caminho.
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-texto-apagado">
              O link vale por uma hora e funciona uma vez só. Não chegou em alguns minutos? Olhe a caixa de spam.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <Botao type="button" onClick={() => aoTrocarModo("entrar")}>
              Voltar para o login
            </Botao>
            <Botao type="button" variante="fantasma" onClick={() => setEnviadoPara(null)}>
              Usar outro e-mail
            </Botao>
          </div>
        </motion.div>
      ) : (
        <motion.form
          key="pedir"
          onSubmit={handleSubmit(enviar)}
          className="flex flex-col gap-[clamp(0.9rem,2.6dvh,1.5rem)]"
          noValidate
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 14 }}
          transition={{ duration: 0.25, ease: SUAVE }}
        >
          <header>
            <span className="grid size-12 place-items-center rounded-2xl bg-linear-to-br from-ouro/20 to-ciano/15 text-ouro-claro ring-1 ring-white/10">
              <KeyRound className="size-6" aria-hidden />
            </span>
            <h1 className="mt-4 text-[clamp(1.4rem,3.2dvh,1.6rem)] font-bold tracking-tight">Esqueceu a senha?</h1>
            <p className="mt-1 text-sm text-texto-suave">Digite seu e-mail e mandamos um link para você criar uma nova.</p>
          </header>

          <Campo
            rotulo="E-mail da conta"
            icone={Mail}
            type="email"
            autoComplete="email"
            placeholder="voce@clinica.com.br"
            autoFocus
            erro={errors.email?.message}
            valido={touchedFields.email}
            {...register("email")}
          />

          <Botao type="submit" carregando={isSubmitting}>
            {!isSubmitting && <Send className="size-4.5" aria-hidden />}
            {isSubmitting ? "Enviando..." : "Enviar o link"}
          </Botao>

          <p className="text-center text-[13px] text-texto-apagado">
            Entrou pelo Google ou Facebook? Sua senha é a de lá.
          </p>

          <div className="flex justify-center border-t border-borda pt-[clamp(0.75rem,2dvh,1.1rem)]">
            <button
              type="button"
              onClick={() => aoTrocarModo("entrar")}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] text-texto-suave transition-colors hover:text-texto"
            >
              <ArrowLeft className="size-4" aria-hidden /> Voltar para o login
            </button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
