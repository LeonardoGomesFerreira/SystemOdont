import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, ExternalLink, FileSignature, FileText, History, LoaderCircle, Scale, Search, ShieldCheck, Users } from "lucide-react";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { NOME_ACAO, ouvirRegistros, type AcaoAuditoria, type RegistroAuditoria } from "@/services/auditoria.service";
import { baixarPdf } from "@/services/envioPdf.service";
import { NOME_PAPEL, type Papel } from "@/services/consultorio.service";
import { useConsentimentos } from "@/stores/consentimentos.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";
import { notificar } from "@/utils/notificar";
import { gerarPdfTermoLgpd } from "@/utils/pdf/termoLgpd.pdf";
import { CabecalhoAba, Secao } from "./Pecas";

const DOIS = (numero: number) => String(numero).padStart(2, "0");
const dataHora = (data: Date) => `${DOIS(data.getDate())}/${DOIS(data.getMonth() + 1)} ${DOIS(data.getHours())}:${DOIS(data.getMinutes())}`;

const PERIODOS = [
  { dias: 1, rotulo: "Hoje" },
  { dias: 7, rotulo: "7 dias" },
  { dias: 30, rotulo: "30 dias" },
  { dias: 90, rotulo: "90 dias" },
] as const;

const COR_ACAO: Record<AcaoAuditoria, string> = {
  abriu: "bg-ciano/12 text-ciano",
  salvou: "bg-sucesso/12 text-sucesso",
  editou: "bg-ouro/12 text-ouro-claro",
  apagou: "bg-perigo/12 text-perigo",
  exportou: "bg-aviso/12 text-aviso",
  imprimiu: "bg-white/8 text-texto-suave",
  restringiu: "bg-perigo/12 text-perigo",
  backup: "bg-white/8 text-texto-suave",
  restaurou: "bg-aviso/12 text-aviso",
};

/** Configurações → Privacidade (LGPD). Só dono e administradores. */
export function AbaPrivacidade() {
  const { pacientes } = usePacientes();
  const { porPaciente, carregando: carregandoTermos } = useConsentimentos();
  const perfil = usePerfil();
  const assinatura = useMemo(() => assinaturaDoPerfil(perfil), [perfil]);

  const [dias, setDias] = useState<number>(7);
  const [quantos, setQuantos] = useState(200);
  const [registros, setRegistros] = useState<RegistroAuditoria[] | null>(null);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [acao, setAcao] = useState<AcaoAuditoria | "todas">("todas");
  const [gerando, setGerando] = useState(false);

  useEffect(() => {
    setRegistros(null);
    setErro("");
    return ouvirRegistros(dias, quantos, setRegistros, (falha) => {
      console.warn("Registro de acessos:", falha);
      setErro("Não consegui carregar o registro. Confira a internet e se as regras novas do banco foram publicadas.");
    });
  }, [dias, quantos]);

  const ativos = pacientes.filter((paciente) => paciente.ativo);
  const comTermo = ativos.filter((paciente) => porPaciente.get(paciente.id)?.aceitoEm).length;
  const porcentagem = ativos.length ? Math.round((comTermo / ativos.length) * 100) : 0;

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (registros ?? []).filter(
      (registro) =>
        (acao === "todas" || registro.acao === acao) &&
        (!termo || `${registro.nome} ${registro.pacienteNome} ${registro.area} ${registro.detalhe}`.toLowerCase().includes(termo)),
    );
  }, [registros, busca, acao]);

  async function termoEmBranco() {
    setGerando(true);
    try {
      const { pdf, nome } = await gerarPdfTermoLgpd(
        { paciente: { nome: "", cpf: "", responsavel: "" }, escolhas: { contato: false, imagens: false }, assinaturaPaciente: null, data: hojeIso(), emBranco: true },
        assinatura,
      );
      baixarPdf(pdf, nome);
    } catch (falha) {
      notificar.falha(falha, "Não consegui gerar o PDF");
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Privacidade (LGPD)" texto="Termos dos pacientes, registro de acessos e os documentos de privacidade do consultório." />

      <Secao icone={FileSignature} titulo="Termos dos pacientes" texto="Pacientes ativos que já assinaram o termo de consentimento.">
        <div className="flex flex-wrap items-center gap-5">
          <div className="min-w-56 flex-1">
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="text-texto-suave">{carregandoTermos ? "Carregando..." : `${comTermo} de ${ativos.length} pacientes ativos`}</span>
              <b className="tabular-nums">{porcentagem}%</b>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/6">
              <motion.div className="h-full rounded-full bg-linear-to-r from-sucesso to-ciano" initial={{ width: 0 }} animate={{ width: `${porcentagem}%` }} transition={{ duration: 0.6 }} />
            </div>
            <p className="mt-2 text-[12px] text-texto-apagado">Para coletar: Pacientes → abra a ficha → Privacidade (LGPD) → Coletar termo. Na lista, o escudo âmbar mostra quem falta.</p>
          </div>
          <button type="button" onClick={() => void termoEmBranco()} disabled={gerando} className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-4 text-[13px] font-semibold transition hover:bg-white/8 disabled:opacity-60">
            {gerando ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} Termo em branco (PDF)
          </button>
        </div>
      </Secao>

      <Secao
        icone={History}
        titulo="Registro de acessos"
        texto="Quem abriu, alterou, apagou ou exportou dados de pacientes. Ninguém consegue alterar ou apagar estes registros."
        extra={
          <div className="flex rounded-xl border border-borda bg-white/3 p-1">
            {PERIODOS.map((periodo) => (
              <button
                key={periodo.dias}
                type="button"
                onClick={() => {
                  setDias(periodo.dias);
                  setQuantos(200);
                }}
                className={cn("h-8 rounded-lg px-2.5 text-[12px] font-semibold transition", dias === periodo.dias ? "bg-ciano text-fundo" : "text-texto-suave hover:text-texto")}
              >
                {periodo.rotulo}
              </button>
            ))}
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap gap-2">
          <span className="flex h-10 min-w-56 flex-1 items-center rounded-xl border border-borda-forte bg-white/3 focus-within:border-ouro/60">
            <Search className="ml-3 size-4 text-texto-apagado" />
            <input value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar por pessoa, paciente ou área" className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[13px] outline-none placeholder:text-texto-apagado" />
          </span>
          <select
            value={acao}
            onChange={(evento) => setAcao(evento.target.value as AcaoAuditoria | "todas")}
            className="h-10 rounded-xl border border-borda-forte bg-elevado px-3 text-[13px] outline-none focus:border-ouro/60"
            aria-label="Filtrar por ação"
          >
            <option value="todas">Todas as ações</option>
            {(Object.keys(NOME_ACAO) as AcaoAuditoria[]).map((chave) => (
              <option key={chave} value={chave}>
                {NOME_ACAO[chave]}
              </option>
            ))}
          </select>
        </div>

        {erro ? (
          <p className="py-4 text-[13px] text-perigo">{erro}</p>
        ) : !registros ? (
          <p className="flex items-center gap-2 py-4 text-[13px] text-texto-suave">
            <LoaderCircle className="size-4 animate-spin text-ouro" /> Carregando...
          </p>
        ) : filtrados.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-texto-apagado">{registros.length === 0 ? "Nada registrado neste período." : "Nenhum registro com esse filtro."}</p>
        ) : (
          <div className="-mx-4 overflow-x-auto sm:-mx-5">
            <table className="w-full min-w-[40rem] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-borda text-[11px] tracking-wide text-texto-apagado uppercase">
                  <th className="px-4 py-2 font-semibold sm:px-5">Quando</th>
                  <th className="px-2 py-2 font-semibold">Quem</th>
                  <th className="px-2 py-2 font-semibold">Ação</th>
                  <th className="px-2 py-2 font-semibold">Paciente · área</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borda">
                <AnimatePresence initial={false}>
                  {filtrados.map((registro) => (
                    <motion.tr key={registro.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="align-top">
                      <td className="px-4 py-2.5 whitespace-nowrap text-texto-apagado tabular-nums sm:px-5">{registro.em ? dataHora(registro.em) : "agora"}</td>
                      <td className="px-2 py-2.5">
                        <span className="block font-semibold text-texto">{registro.nome || "—"}</span>
                        <span className="text-[11px] text-texto-apagado">{NOME_PAPEL[registro.papel as Papel] ?? registro.papel}</span>
                      </td>
                      <td className="px-2 py-2.5">
                        <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap", COR_ACAO[registro.acao])}>{NOME_ACAO[registro.acao]}</span>
                      </td>
                      <td className="px-2 py-2.5">
                        <span className="block text-texto">{registro.pacienteNome || "—"}</span>
                        <span className="text-[11.5px] text-texto-apagado">
                          {registro.area}
                          {registro.detalhe && ` · ${registro.detalhe}`}
                        </span>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
        {registros && registros.length >= quantos && (
          <button type="button" onClick={() => setQuantos((atual) => atual + 200)} className="mt-3 w-full rounded-xl border border-borda py-2 text-[12.5px] font-semibold text-texto-suave transition hover:bg-white/4 hover:text-texto">
            Carregar mais
          </button>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-texto-apagado">
          <Users className="size-3.5" /> Aberturas repetidas da mesma ficha em poucos minutos contam uma vez só.
        </p>
      </Secao>

      <Secao icone={Scale} titulo="Documentos de privacidade" texto="Textos públicos do SystemOdont (também aparecem na tela de login).">
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              ["/privacidade", "Política de Privacidade", ShieldCheck],
              ["/termos", "Termos de Uso", FileText],
            ] as const
          ).map(([endereco, rotulo, Icone]) => (
            <a key={endereco} href={endereco} className="flex items-center gap-3 rounded-2xl border border-borda bg-white/2 px-4 py-3 text-[13px] font-semibold transition hover:border-borda-forte hover:bg-white/5">
              <Icone className="size-4.5 text-ouro" /> <span className="flex-1">{rotulo}</span> <ExternalLink className="size-3.5 text-texto-apagado" />
            </a>
          ))}
        </div>
        <p className="mt-3 text-[11.5px] text-texto-apagado">Os textos são modelos baseados na LGPD. Antes de usar com os pacientes, vale pedir para um advogado revisar.</p>
      </Secao>
    </div>
  );
}
