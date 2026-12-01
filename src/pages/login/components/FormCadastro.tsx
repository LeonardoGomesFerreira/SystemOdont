import { useState, type ChangeEvent, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CAMPOS_POR_ETAPA, cadastroSchema, type DadosCadastro } from "@/schemas/auth.schema";
import { criarConta } from "@/services/auth.service";
import { mensagemDeErro } from "@/services/firebase/erros";
import { mascaraCro, mascaraTelefone } from "@/utils/brasil";
import type { ModoLogin } from "../LoginPage";
import { BotoesSociais } from "./BotoesSociais";
import { MedidorSenha } from "./MedidorSenha";
import { PreviaPerfil } from "./PreviaPerfil";
import { ProgressoEtapas } from "./ProgressoEtapas";
import { RequisitosSenha } from "./RequisitosSenha";

interface FormCadastroProps {
  aoTrocarModo: (modo: ModoLogin) => void;
  aoErrar: () => void;
}

const ETAPAS = ["Seus dados", "Profissional", "Segurança"] as const;

const CABECALHOS = [
  { titulo: "Crie sua conta", texto: "Seus dados de contato.", icone: UserRound },
  { titulo: "Perfil profissional", texto: "Como a equipe vai te ver.", icone: Stethoscope },
  { titulo: "Proteja sua conta", texto: "Crie uma senha forte.", icone: ShieldCheck },
];

const VAZIO: DadosCadastro = {
  nome: "",
  email: "",
  telefone: "",
  especialidade: "",
  cro: "",
  senha: "",
  confirmacao: "",
};

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Cadastro em 3 etapas: dados → perfil profissional → senha. */
export function FormCadastro({ aoTrocarModo, aoErrar }: FormCadastroProps) {
  const [etapa, setEtapa] = useState(0);
  const [sentido, setSentido] = useState(1);

  const {
    register,
    control,
    handleSubmit,
    trigger,
    setFocus,
    formState: { errors, touchedFields, isSubmitting },
  } = useForm<DadosCadastro>({
    resolver: zodResolver(cadastroSchema),
    mode: "onTouched",
    defaultValues: VAZIO,
  });

  // Acompanhados em tempo real (prévia do perfil, medidor e requisitos da senha)
  const [nome, email, especialidade, cro, senha, confirmacao] = useWatch({
    control,
    name: ["nome", "email", "especialidade", "cro", "senha", "confirmacao"],
  });

  const ultimaEtapa = etapa === ETAPAS.length - 1;
  const cabecalho = CABECALHOS[etapa];
  const IconeEtapa = cabecalho.icone;

  /** Aplica a máscara enquanto digita, sem perder o registro do formulário. */
  function comMascara(campo: "telefone" | "cro", mascara: (valor: string) => string) {
    const registro = register(campo);
    return {
      ...registro,
      onChange(evento: ChangeEvent<HTMLInputElement>) {
        evento.target.value = mascara(evento.target.value);
        return registro.onChange(evento);
      },
    };
  }

  async function avancar() {
    const campos = CAMPOS_POR_ETAPA[etapa];
    const tudoCerto = await trigger([...campos]);
    if (!tudoCerto) {
      aoErrar();
      const primeiroComErro = campos.find((campo) => errors[campo]);
      if (primeiroComErro) setFocus(primeiroComErro);
      return;
    }
    setSentido(1);
    setEtapa((atual) => Math.min(ETAPAS.length - 1, atual + 1));
  }

  function voltar() {
    if (etapa === 0) {
      aoTrocarModo("entrar");
      return;
    }
    setSentido(-1);
    setEtapa((atual) => Math.max(0, atual - 1));
  }

  async function criar(dados: DadosCadastro) {
    try {
      const { perfilSalvo } = await criarConta(dados);
      toast.success(`Conta criada! Bem-vindo, ${dados.nome.trim().split(" ")[0]}!`);
      if (!perfilSalvo) toast.warning("Conta criada, mas o perfil não foi salvo. Confira as regras do Firestore.");
    } catch (erro) {
      toast.error(mensagemDeErro(erro));
      aoErrar();
    }
  }

  function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    if (!ultimaEtapa) {
      void avancar();
      return;
    }
    void handleSubmit(criar, () => aoErrar())();
  }

  return (
    <div className="flex flex-col gap-[clamp(0.8rem,2.2dvh,1.25rem)]">
      {/* ---------- Cabeçalho ---------- */}
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={voltar}
          aria-label={etapa === 0 ? "Voltar para o login" : "Etapa anterior"}
          className="grid size-9 shrink-0 place-items-center rounded-xl border border-borda-forte text-texto-suave transition hover:border-ouro/50 hover:text-ouro"
        >
          <ArrowLeft className="size-4" />
        </button>
        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={etapa}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <h1 className="truncate text-[clamp(1.2rem,2.8dvh,1.4rem)] leading-tight font-bold tracking-tight">{cabecalho.titulo}</h1>
              <p className="truncate text-[13px] text-texto-suave">{cabecalho.texto}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={etapa}
            aria-hidden
            initial={{ opacity: 0, scale: 0.6, rotate: -15 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.6, rotate: 15 }}
            transition={{ duration: 0.25, ease: SUAVE }}
            className="grid size-10 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-ouro/20 to-ciano/15 text-ouro-claro ring-1 ring-white/10"
          >
            <IconeEtapa className="size-5" />
          </motion.span>
        </AnimatePresence>
      </header>

      <ProgressoEtapas etapas={ETAPAS} atual={etapa} />

      {/* ---------- Campos da etapa ---------- */}
      <form onSubmit={aoEnviar} className="flex flex-col gap-[clamp(0.8rem,2.2dvh,1.25rem)]" noValidate>
        <AnimatePresence mode="wait" initial={false} custom={sentido}>
          <motion.div
            key={etapa}
            initial={{ opacity: 0, x: sentido * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: sentido * -28 }}
            transition={{ duration: 0.25, ease: SUAVE }}
            className="flex flex-col gap-[clamp(0.55rem,1.6dvh,0.9rem)]"
          >
            {etapa === 0 && (
              <>
                <Campo
                  rotulo="Nome completo"
                  icone={UserRound}
                  autoComplete="name"
                  placeholder="Dra. Ana Souza"
                  autoFocus
                  erro={errors.nome?.message}
                  valido={touchedFields.nome}
                  {...register("nome")}
                />
                <Campo
                  rotulo="E-mail"
                  icone={Mail}
                  type="email"
                  autoComplete="email"
                  placeholder="voce@clinica.com.br"
                  erro={errors.email?.message}
                  valido={touchedFields.email}
                  {...register("email")}
                />
                <Campo
                  rotulo="Telefone"
                  icone={Phone}
                  opcional
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(44) 98411-8855"
                  erro={errors.telefone?.message}
                  {...comMascara("telefone", mascaraTelefone)}
                />
              </>
            )}

            {etapa === 1 && (
              <>
                <Campo
                  rotulo="Especialidade"
                  icone={Stethoscope}
                  opcional
                  autoComplete="off"
                  placeholder="Ortodontia, Endodontia..."
                  autoFocus
                  erro={errors.especialidade?.message}
                  {...register("especialidade")}
                />
                <Campo
                  rotulo="CRO"
                  icone={BadgeCheck}
                  opcional
                  autoComplete="off"
                  placeholder="PR-12345"
                  erro={errors.cro?.message}
                  {...comMascara("cro", mascaraCro)}
                />
                <PreviaPerfil nome={nome} especialidade={especialidade} cro={cro} />
              </>
            )}

            {etapa === 2 && (
              <>
                <Campo
                  rotulo="Senha"
                  icone={LockKeyhole}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Pelo menos 8 caracteres"
                  autoFocus
                  erro={errors.senha?.message}
                  {...register("senha")}
                />
                <MedidorSenha senha={senha} />
                <RequisitosSenha senha={senha} nome={nome} email={email} />
                <Campo
                  rotulo="Confirme a senha"
                  icone={ShieldCheck}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Digite de novo"
                  erro={errors.confirmacao?.message}
                  valido={confirmacao.length > 0 && confirmacao === senha}
                  {...register("confirmacao")}
                />
              </>
            )}
          </motion.div>
        </AnimatePresence>

        <Botao type="submit" carregando={isSubmitting} className="group/botao">
          {isSubmitting && "Criando sua conta..."}
          {!isSubmitting && !ultimaEtapa && (
            <>
              Continuar
              <ArrowRight className="size-4.5 transition-transform group-hover/botao:translate-x-1" aria-hidden />
            </>
          )}
          {!isSubmitting && ultimaEtapa && (
            <>
              <Check className="size-4.5" aria-hidden />
              Criar conta
            </>
          )}
        </Botao>
      </form>

      {/* Google e Facebook só na primeira etapa */}
      {etapa === 0 && <BotoesSociais aoErrar={aoErrar} texto="ou cadastre-se com" />}

      <p className="text-center text-sm text-texto-suave">
        Já tem conta?{" "}
        <button
          type="button"
          onClick={() => aoTrocarModo("entrar")}
          className="font-semibold text-ouro transition-colors hover:text-ouro-claro"
        >
          Entrar
        </button>
      </p>
    </div>
  );
}
