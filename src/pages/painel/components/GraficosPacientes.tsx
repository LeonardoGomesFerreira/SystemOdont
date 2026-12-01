import { type ReactNode } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  Baby,
  Briefcase,
  Cake,
  GraduationCap,
  Heart,
  Mars,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  Venus,
  VenusAndMars,
  type LucideIcon,
} from "lucide-react";
import type { ContagemFaixas, ContagemSexo, ContagemSituacao } from "@/stores/pacientes.store";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/* ------------------------------------------------------------------ */
/* Contas                                                              */
/* ------------------------------------------------------------------ */

const numero = new Intl.NumberFormat("pt-BR");

/**
 * Reparte 100% entre as fatias sem sobrar nem faltar ponto.
 *
 * Arredondar cada fatia por conta própria dá aquele 33% + 33% + 33% = 99%
 * que parece erro de conta. Aqui as sobras do arredondamento vão para as
 * fatias que ficaram mais perto de subir, então a soma fecha sempre em 100.
 */
function repartirCem(valores: number[]) {
  const total = valores.reduce((soma, valor) => soma + valor, 0);
  if (total <= 0) return valores.map(() => 0);

  const exatos = valores.map((valor) => (valor * 100) / total);
  const piso = exatos.map(Math.floor);
  let sobra = 100 - piso.reduce((soma, valor) => soma + valor, 0);

  const ordem = exatos
    .map((exato, indice) => ({ indice, resto: exato - Math.floor(exato) }))
    .sort((a, b) => b.resto - a.resto);

  const fatias = [...piso];
  for (const { indice } of ordem) {
    if (sobra <= 0) break;
    fatias[indice] += 1;
    sobra -= 1;
  }
  return fatias;
}

/* ------------------------------------------------------------------ */
/* Casca dos cartões                                                   */
/* ------------------------------------------------------------------ */

interface PropriedadesSemDados {
  texto: string;
  /** O botão de cadastrar só aparece no primeiro cartão */
  comBotao?: boolean;
}

interface PropriedadesCartao {
  titulo: string;
  apoio: string;
  icone: LucideIcon;
  atraso: number;
  children: ReactNode;
}

function CartaoGrafico({
  titulo,
  apoio,
  icone: Icone,
  atraso,
  children,
}: PropriedadesCartao) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: atraso, ease: SUAVE }}
      className="flex flex-col rounded-2xl border border-borda bg-superficie/80 p-5 backdrop-blur-sm"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/12 text-ouro">
          <Icone className="size-4.5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-texto">{titulo}</h3>
          <p className="text-xs text-texto-suave">{apoio}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-1 flex-col justify-center">{children}</div>
    </motion.article>
  );
}

/** Blocos cinzentos enquanto os números não chegam do banco. */
function Carregando({ linhas }: { linhas: number }) {
  return (
    <div className="space-y-3">
      <div className="h-3 animate-pulse rounded-full bg-white/5" />
      {Array.from({ length: linhas }, (_, indice) => (
        <div key={indice} className="flex items-center gap-2.5">
          <div className="size-2.5 animate-pulse rounded-full bg-white/5" />
          <div className="h-3 flex-1 animate-pulse rounded-full bg-white/5" />
          <div className="h-3 w-8 animate-pulse rounded-full bg-white/5" />
        </div>
      ))}
    </div>
  );
}

/**
 * Aparece enquanto não existe nenhum paciente cadastrado.
 *
 * Só o primeiro cartão mostra o botão: três "Cadastrar paciente" iguais um
 * do lado do outro viram enfeite, e o mesmo caminho já está no topo da tela.
 */
function SemDados({ texto, comBotao = false }: PropriedadesSemDados) {
  return (
    <div className="py-2 text-center">
      <div className="h-2.5 rounded-full bg-white/5" />
      <p className="mt-4 text-xs text-balance text-texto-suave">{texto}</p>
      {comBotao && (
        <Link
          to="/pacientes"
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-borda px-3 py-1.5 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
        >
          <UserPlus className="size-3.5" />
          Cadastrar paciente
        </Link>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sexo                                                                */
/* ------------------------------------------------------------------ */

interface Fatia {
  chave: string;
  rotulo: string;
  valor: number;
  parte: number;
  cor: string;
  icone: LucideIcon;
}

/**
 * Barra de uma linha só, repartida entre as fatias.
 *
 * O vão de 2px entre as fatias é a cor do cartão passando por trás, não uma
 * borda: borda em volta de cada pedaço engorda o desenho e suja a leitura.
 */
function BarraRepartida({ fatias }: { fatias: Fatia[] }) {
  return (
    <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
      {fatias
        .filter((fatia) => fatia.valor > 0)
        .map((fatia) => (
          /* O rótulo é atributo title, e não uma tag <title> dentro da
             div: o React 19 recolhe toda tag <title> para o <head> da
             página, e o nome da clínica sumia da aba do navegador. Dentro
             de <svg> a tag é legítima; dentro de <div>, não. */
          <motion.div
            key={fatia.chave}
            title={`${fatia.rotulo}: ${numero.format(fatia.valor)} (${fatia.parte}%)`}
            className={cn("h-full min-w-1 rounded-full", fatia.cor)}
            initial={{ flexGrow: 0 }}
            animate={{ flexGrow: fatia.valor }}
            transition={{ duration: 0.7, delay: 0.2, ease: SUAVE }}
          />
        ))}
    </div>
  );
}

/** Legenda com o ícone, o número e a fatia de cada item. */
function Legenda({ fatias }: { fatias: Fatia[] }) {
  return (
    <ul className="mt-4 space-y-2">
      {fatias.map((fatia, indice) => {
        const Icone = fatia.icone;
        return (
          <motion.li
            key={fatia.chave}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{
              duration: 0.3,
              delay: 0.3 + indice * 0.06,
              ease: SUAVE,
            }}
            className="flex items-center gap-2.5"
          >
            <span
              aria-hidden
              className={cn("size-2.5 shrink-0 rounded-full", fatia.cor)}
            />
            <Icone aria-hidden className="size-3.5 shrink-0 text-texto-suave" />
            <span className="min-w-0 flex-1 truncate text-[13px] text-texto">
              {fatia.rotulo}
            </span>
            <span className="text-[13px] font-semibold text-texto tabular-nums">
              {numero.format(fatia.valor)}
            </span>
            <span className="w-9 text-right text-[11px] text-texto-suave tabular-nums">
              {fatia.parte}%
            </span>
          </motion.li>
        );
      })}
    </ul>
  );
}

interface PropriedadesSexo {
  dados: ContagemSexo;
  carregando?: boolean;
}

export function GraficoSexo({ dados, carregando = false }: PropriedadesSexo) {
  const bruto = [dados.feminino, dados.masculino, dados.outro];
  const total = bruto.reduce((soma, valor) => soma + valor, 0);
  const partes = repartirCem(bruto);

  // A cor é fixa por item: se o "Outro" sumir, ninguém troca de cor
  const todas: Fatia[] = [
    {
      chave: "feminino",
      rotulo: "Feminino",
      valor: dados.feminino,
      parte: partes[0] ?? 0,
      cor: "bg-grafico-1",
      icone: Venus,
    },
    {
      chave: "masculino",
      rotulo: "Masculino",
      valor: dados.masculino,
      parte: partes[1] ?? 0,
      cor: "bg-grafico-2",
      icone: Mars,
    },
    {
      chave: "outro",
      rotulo: "Outro / não informado",
      valor: dados.outro,
      parte: partes[2] ?? 0,
      cor: "bg-grafico-3",
      icone: Users,
    },
  ];

  // "Outro" só entra na legenda quando tem alguém
  const fatias = todas.filter(
    (fatia) => fatia.chave !== "outro" || fatia.valor > 0,
  );

  return (
    <CartaoGrafico
      titulo="Sexo"
      apoio="Divisão de quem está cadastrado"
      icone={VenusAndMars}
      atraso={0.32}
    >
      {carregando ? (
        <Carregando linhas={2} />
      ) : total === 0 ? (
        <SemDados
          comBotao
          texto="A divisão aparece assim que o primeiro paciente for cadastrado."
        />
      ) : (
        <>
          <BarraRepartida fatias={fatias} />
          <Legenda fatias={fatias} />
        </>
      )}
    </CartaoGrafico>
  );
}

/* ------------------------------------------------------------------ */
/* Faixa etária                                                        */
/* ------------------------------------------------------------------ */

interface LinhaFaixa {
  chave: keyof ContagemFaixas;
  rotulo: string;
  idades: string;
  cor: string;
  icone: LucideIcon;
}

/**
 * As faixas seguem a lei brasileira: criança e adolescente vêm do ECA
 * (art. 2º) e idoso vem do Estatuto da Pessoa Idosa (60 anos).
 *
 * O ícone fica em cinza de propósito. Quem conta a ordem das faixas é a
 * escada de azul das barras; pintar o ícone também seria dizer a mesma
 * coisa duas vezes, e nos tons mais claros ele sumiria no fundo do cartão.
 */
const FAIXAS: LinhaFaixa[] = [
  {
    chave: "crianca",
    rotulo: "Criança",
    idades: "até 11 anos",
    cor: "bg-faixa-1",
    icone: Baby,
  },
  {
    chave: "adolescente",
    rotulo: "Adolescente",
    idades: "12 a 17 anos",
    cor: "bg-faixa-2",
    icone: GraduationCap,
  },
  {
    chave: "adulto",
    rotulo: "Adulto",
    idades: "18 a 59 anos",
    cor: "bg-faixa-3",
    icone: Briefcase,
  },
  {
    chave: "idoso",
    rotulo: "Idoso",
    idades: "60 anos ou mais",
    cor: "bg-faixa-4",
    icone: Heart,
  },
];

interface PropriedadesFaixas {
  dados: ContagemFaixas;
  carregando?: boolean;
}

export function GraficoFaixaEtaria({
  dados,
  carregando = false,
}: PropriedadesFaixas) {
  const valores = FAIXAS.map((faixa) => dados[faixa.chave]);
  const total = valores.reduce((soma, valor) => soma + valor, 0);
  const partes = repartirCem(valores);
  // A barra mais cheia é a régua: assim a diferença entre as faixas aparece
  const maior = Math.max(...valores, 1);

  return (
    <CartaoGrafico
      titulo="Faixa etária"
      apoio="Quantos pacientes em cada idade"
      icone={Cake}
      atraso={0.38}
    >
      {carregando ? (
        <Carregando linhas={4} />
      ) : total === 0 ? (
        <SemDados texto="As faixas se preenchem conforme os cadastros chegam." />
      ) : (
        <ul className="space-y-3">
          {FAIXAS.map((faixa, indice) => {
            const valor = valores[indice] ?? 0;
            const Icone = faixa.icone;
            return (
              <li key={faixa.chave} className="flex items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-borda bg-white/5 text-texto-suave">
                  <Icone className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[13px] font-medium text-texto">
                      {faixa.rotulo}
                    </span>
                    <span className="flex-1 truncate text-[11px] text-texto-suave">
                      {faixa.idades}
                    </span>
                    <span className="text-[13px] font-semibold text-texto tabular-nums">
                      {numero.format(valor)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                      <motion.div
                        title={`${faixa.rotulo}: ${numero.format(valor)} pacientes`}
                        className={cn("h-full rounded-full", faixa.cor)}
                        initial={{ width: 0 }}
                        animate={{ width: `${(valor / maior) * 100}%` }}
                        transition={{
                          duration: 0.7,
                          delay: 0.25 + indice * 0.07,
                          ease: SUAVE,
                        }}
                      />
                    </div>
                    <span className="w-8 text-right text-[11px] text-texto-suave tabular-nums">
                      {partes[indice] ?? 0}%
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </CartaoGrafico>
  );
}

/* ------------------------------------------------------------------ */
/* Ativos e inativos                                                   */
/* ------------------------------------------------------------------ */

interface PropriedadesContador {
  rotulo: string;
  valor: number;
  parte: number;
  icone: LucideIcon;
  classes: string;
  atraso: number;
}

function Contador({
  rotulo,
  valor,
  parte,
  icone: Icone,
  classes,
  atraso,
}: PropriedadesContador) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, delay: atraso, ease: SUAVE }}
      className={cn("rounded-2xl border p-4 text-center", classes)}
    >
      <Icone className="mx-auto size-5" />
      <p className="mt-2 text-2xl leading-none font-bold">
        {numero.format(valor)}
      </p>
      <p className="mt-1.5 text-[11px] font-medium opacity-80">
        {rotulo} · {parte}%
      </p>
    </motion.div>
  );
}

interface PropriedadesSituacao {
  dados: ContagemSituacao;
  carregando?: boolean;
}

export function MedidorSituacao({
  dados,
  carregando = false,
}: PropriedadesSituacao) {
  const total = dados.ativos + dados.inativos;
  const [parteAtivos, parteInativos] = repartirCem([
    dados.ativos,
    dados.inativos,
  ]);

  return (
    <CartaoGrafico
      titulo="Situação"
      apoio="Quem continua em tratamento"
      icone={UserCheck}
      atraso={0.44}
    >
      {carregando ? (
        <Carregando linhas={2} />
      ) : total === 0 ? (
        <SemDados texto="Marque um paciente como inativo quando ele parar de vir." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Contador
              rotulo="Ativos"
              valor={dados.ativos}
              parte={parteAtivos ?? 0}
              icone={UserCheck}
              classes="border-sucesso/20 bg-sucesso/8 text-sucesso"
              atraso={0.5}
            />
            <Contador
              rotulo="Inativos"
              valor={dados.inativos}
              parte={parteInativos ?? 0}
              icone={UserX}
              classes="border-perigo/20 bg-perigo/8 text-perigo"
              atraso={0.56}
            />
          </div>

          <div className="mt-4 rounded-xl border border-borda bg-white/5 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-medium text-texto-suave">
                Taxa de atividade
              </span>
              <span className="text-xl font-bold text-sucesso">
                {parteAtivos ?? 0}
                <span className="text-sm">%</span>
              </span>
            </div>
            <div
              role="meter"
              aria-label="Taxa de atividade"
              aria-valuenow={dados.ativos}
              aria-valuemin={0}
              aria-valuemax={total}
              className="mt-2 h-2 overflow-hidden rounded-full bg-borda"
            >
              <motion.div
                className="h-full rounded-full bg-sucesso"
                initial={{ width: 0 }}
                animate={{ width: `${parteAtivos ?? 0}%` }}
                transition={{ duration: 0.9, delay: 0.5, ease: SUAVE }}
              />
            </div>
          </div>
        </>
      )}
    </CartaoGrafico>
  );
}
