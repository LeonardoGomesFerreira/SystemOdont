import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Building2, ChevronRight, FileText, Globe, Hash, LoaderCircle, Mail, MapPin, MessageCircle, Phone, Search, Stethoscope } from "lucide-react";
import { Link } from "react-router";
import { Campo } from "@/components/ui/Campo";
import { buscarCep } from "@/services/cep.service";
import { reduzirImagem, salvarClinica } from "@/services/configuracoes.service";
import { CLINICA_VAZIA, enderecoDaClinica, nomeComTratamento, profissaoDe, usePerfil, type DadosClinica } from "@/stores/perfil.store";
import { formatarCro } from "@/utils/pdf/folha";
import { apenasNumeros, mascaraCep, mascaraTelefone, telefoneValido, UFS } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";
import { BarraSalvar, CabecalhoAba, CampoImagem, Secao } from "./Pecas";

/** "12345678000190" → "12.345.678/0001-90" */
function mascaraCnpj(valor: string): string {
  const numeros = apenasNumeros(valor).slice(0, 14);
  return numeros
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

/** Confere os dígitos verificadores do CNPJ. */
function cnpjValido(valor: string): boolean {
  const numeros = apenasNumeros(valor);
  if (numeros.length !== 14 || /^(\d)\1+$/.test(numeros)) return false;
  const digito = (tamanho: number) => {
    const pesos = tamanho === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((total, peso, indice) => total + peso * Number(numeros[indice]), 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(12) === Number(numeros[12]) && digito(13) === Number(numeros[13]);
}

const emailValido = (valor: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor);

/** Dados da clínica: aparecem no menu, nos orçamentos impressos e nas mensagens. */
/** Os documentos que saem em PDF com este cabeçalho (para a prévia). */
const DOCUMENTOS_PREVIA = [
  { curto: "Orçamento", titulo: "Orçamento", subtitulo: "Nº ORC-0001  ·  emitido em 30/11/2026  ·  válido até 30/12/2026" },
  { curto: "Receita", titulo: "Receituário", subtitulo: "1ª via · Paciente" },
  { curto: "Atestado", titulo: "Atestado odontológico", subtitulo: "" },
  { curto: "Declaração", titulo: "Declaração de comparecimento", subtitulo: "" },
] as const;

export function AbaClinica() {
  const nomeSalvo = usePerfil((estado) => estado.clinica);
  const dadosSalvos = usePerfil((estado) => estado.dadosClinica);
  const nomeProfissional = usePerfil((estado) => estado.nome);
  const cro = usePerfil((estado) => estado.cro);
  const tratamento = usePerfil((estado) => estado.tratamento);
  const especialidade = usePerfil((estado) => estado.especialidade);
  const [previa, setPrevia] = useState<string>(DOCUMENTOS_PREVIA[0].titulo);
  const documentoPrevia = DOCUMENTOS_PREVIA.find((documento) => documento.titulo === previa) ?? DOCUMENTOS_PREVIA[0];
  const inicial = useMemo(() => ({ nome: nomeSalvo, ...dadosSalvos }), [nomeSalvo, dadosSalvos]);

  const [dados, setDados] = useState(inicial);
  const [base, setBase] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState("");

  useEffect(() => {
    setBase(inicial);
    setDados((atual) => (JSON.stringify(atual) === JSON.stringify(base) ? inicial : atual));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial]);

  const mudar = (parcial: Partial<typeof dados>) => setDados((atual) => ({ ...atual, ...parcial }));
  const sujo = JSON.stringify(dados) !== JSON.stringify(base);
  const erros = {
    nome: dados.nome.trim().length < 2 ? "Dê um nome para a clínica." : undefined,
    cnpj: dados.cnpj && !cnpjValido(dados.cnpj) ? "CNPJ inválido (confira os números)." : undefined,
    telefone: dados.telefone && !telefoneValido(dados.telefone) ? "Telefone incompleto." : undefined,
    whatsapp: dados.whatsapp && !telefoneValido(dados.whatsapp) ? "WhatsApp incompleto." : undefined,
    email: dados.email && !emailValido(dados.email) ? "E-mail inválido." : undefined,
  };
  const temErro = Object.values(erros).some(Boolean);

  async function procurarCep(cep: string) {
    if (apenasNumeros(cep).length !== 8) return;
    setBuscandoCep(true);
    setAvisoCep("");
    const resultado = await buscarCep(cep);
    setBuscandoCep(false);
    if (resultado.ok) {
      mudar({ ...resultado.endereco });
      window.setTimeout(() => document.querySelector<HTMLInputElement>('[data-campo="numero-clinica"]')?.focus(), 50);
    } else setAvisoCep(resultado.motivo === "nao-encontrado" ? "CEP não encontrado. Preencha o endereço à mão." : "Sem conexão para buscar o CEP agora.");
  }

  async function escolherLogo(arquivo: File) {
    try {
      mudar({ logo: await reduzirImagem(arquivo, { tamanho: 360, quadrada: false, formato: "image/png" }) });
    } catch (erro) {
      notificar.falha(erro, "Não consegui usar essa imagem");
    }
  }

  async function salvar() {
    setTentou(true);
    if (temErro) return;
    setSalvando(true);
    try {
      const { nome, ...resto } = dados;
      const limpo = Object.fromEntries(Object.entries(resto).map(([chave, valor]) => [chave, typeof valor === "string" ? valor.trim() : valor])) as unknown as DadosClinica;
      await salvarClinica(nome.trim(), { ...CLINICA_VAZIA, ...limpo });
      setBase(dados);
      notificar.sucesso("Clínica atualizada", { descricao: "Os próximos documentos já saem com estes dados.", icone: Building2 });
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar a clínica");
    } finally {
      setSalvando(false);
    }
  }

  const endereco = enderecoDaClinica(dados);
  const temNomeClinica = dados.nome.trim().length > 0;
  const profissionalNoDocumento = nomeComTratamento(tratamento, nomeProfissional);
  const contatos = [dados.telefone, dados.whatsapp && `WhatsApp ${dados.whatsapp}`, dados.email, dados.cnpj && `CNPJ ${dados.cnpj}`].filter(Boolean).join(" · ");

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Clínica" texto="Estes dados aparecem no menu, no topo de todos os documentos (orçamento, receita, atestado, declaração) e nas mensagens aos pacientes." />

      {/* Prévia do cabeçalho de todos os documentos em PDF (igual ao que sai impresso) */}
      <motion.div layout className="overflow-hidden rounded-3xl border border-borda bg-white/4 p-3 shadow-xl shadow-black/20">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Prévia · topo dos documentos</p>
          <div role="tablist" aria-label="Documento da prévia" className="flex flex-wrap gap-1 rounded-xl border border-borda bg-white/3 p-1">
            {DOCUMENTOS_PREVIA.map((documento) => (
              <button
                key={documento.titulo}
                type="button"
                role="tab"
                aria-selected={previa === documento.titulo}
                onClick={() => setPrevia(documento.titulo)}
                className={cn("relative h-7 rounded-lg px-2.5 text-[11.5px] font-semibold transition", previa === documento.titulo ? "text-fundo" : "text-texto-suave hover:text-texto")}
              >
                {previa === documento.titulo && <motion.span layoutId="previa-documento" className="absolute inset-0 rounded-lg bg-ouro" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                <span className="relative">{documento.curto}</span>
              </button>
            ))}
          </div>
        </div>

        {/* "Folha de papel" */}
        <div className="rounded-2xl bg-[#ffffff] px-6 pt-5 pb-4 text-[#0f172a] shadow-inner">
          <div className="flex items-center gap-4">
            {dados.logo && <img src={dados.logo} alt="" className="h-16 max-w-32 shrink-0 object-contain" />}
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[19px] font-extrabold tracking-tight">{temNomeClinica ? dados.nome.trim() : profissionalNoDocumento || "Nome da clínica"}</p>
              {temNomeClinica && <p className="mt-0.5 truncate text-[14px] font-bold text-[#b0841a]">{profissionalNoDocumento || "Dr(a). Seu nome (Configurações → Meu perfil)"}</p>}
              <p className="mt-0.5 truncate text-[11.5px] text-[#475569]">{[profissaoDe(tratamento, nomeProfissional), formatarCro(cro), especialidade].filter(Boolean).join(" · ")}</p>
              {endereco && <p className="mt-0.5 truncate text-[10.5px] text-[#78849a]">{endereco}</p>}
              {contatos && <p className="truncate text-[10.5px] text-[#78849a]">{contatos}</p>}
            </div>
          </div>
          <div className="mt-3 h-0.75 rounded-full bg-[#b0841a]" />
          <motion.div key={previa} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 text-center">
            <p className="text-[15px] font-extrabold tracking-[0.12em] uppercase">{documentoPrevia.titulo}</p>
            {documentoPrevia.subtitulo && <p className="mt-0.5 text-[10.5px] text-[#78849a]">{documentoPrevia.subtitulo}</p>}
          </motion.div>
        </div>
      </motion.div>

      <Secao icone={Building2} titulo="Identificação">
        <div className="space-y-5">
          <CampoImagem
            imagem={dados.logo}
            aoEscolher={(arquivo) => void escolherLogo(arquivo)}
            aoRemover={() => mudar({ logo: null })}
            rotulo="Logo da clínica"
            dica="PNG com fundo transparente fica melhor. Aparece nos orçamentos impressos."
            vazio={<Building2 className="size-7 text-texto-apagado" />}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo className="sm:col-span-2" rotulo="Nome da clínica" icone={Building2} value={dados.nome} onChange={(evento) => mudar({ nome: evento.target.value })} erro={tentou ? erros.nome : undefined} valido={!erros.nome} placeholder="Clínica Sorriso" maxLength={80} />
            <Campo rotulo="CNPJ" icone={Hash} inputMode="numeric" value={dados.cnpj} onChange={(evento) => mudar({ cnpj: mascaraCnpj(evento.target.value) })} erro={tentou || apenasNumeros(dados.cnpj).length === 14 ? erros.cnpj : undefined} valido={!!dados.cnpj && !erros.cnpj} placeholder="00.000.000/0000-00" opcional />
            <Campo rotulo="Site ou Instagram" icone={Globe} value={dados.site} onChange={(evento) => mudar({ site: evento.target.value })} placeholder="@clinicasorriso" opcional maxLength={80} />
          </div>
        </div>
      </Secao>

      <Secao icone={Phone} titulo="Contato" texto="O WhatsApp é o que os pacientes usam para falar com a clínica.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Telefone" icone={Phone} inputMode="tel" value={dados.telefone} onChange={(evento) => mudar({ telefone: mascaraTelefone(evento.target.value) })} erro={tentou ? erros.telefone : undefined} valido={!!dados.telefone && !erros.telefone} placeholder="(44) 3333-4444" opcional />
          <Campo rotulo="WhatsApp" icone={MessageCircle} inputMode="tel" value={dados.whatsapp} onChange={(evento) => mudar({ whatsapp: mascaraTelefone(evento.target.value) })} erro={tentou ? erros.whatsapp : undefined} valido={!!dados.whatsapp && !erros.whatsapp} placeholder="(44) 99999-9999" opcional />
          <Campo className="sm:col-span-2" rotulo="E-mail da clínica" icone={Mail} type="email" value={dados.email} onChange={(evento) => mudar({ email: evento.target.value })} erro={tentou ? erros.email : undefined} valido={!!dados.email && !erros.email} placeholder="contato@clinica.com.br" opcional />
        </div>
      </Secao>

      <Secao icone={MapPin} titulo="Endereço" texto="Digite o CEP: o resto se preenche sozinho.">
        <div className="grid gap-4 sm:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Campo
              rotulo="CEP"
              icone={buscandoCep ? LoaderCircle : Search}
              inputMode="numeric"
              value={dados.cep}
              onChange={(evento) => {
                const cep = mascaraCep(evento.target.value);
                mudar({ cep });
                if (apenasNumeros(cep).length === 8) void procurarCep(cep);
              }}
              placeholder="00000-000"
              opcional
            />
          </div>
          <Campo className="sm:col-span-4" rotulo="Rua" icone={MapPin} value={dados.logradouro} onChange={(evento) => mudar({ logradouro: evento.target.value })} placeholder="Av. Brasil" opcional />
          <Campo data-campo="numero-clinica" className="sm:col-span-2" rotulo="Número" icone={Hash} value={dados.numero} onChange={(evento) => mudar({ numero: evento.target.value })} placeholder="1200" opcional maxLength={10} />
          <Campo className="sm:col-span-4" rotulo="Complemento" icone={Building2} value={dados.complemento} onChange={(evento) => mudar({ complemento: evento.target.value })} placeholder="Sala 4" opcional />
          <Campo className="sm:col-span-2" rotulo="Bairro" icone={MapPin} value={dados.bairro} onChange={(evento) => mudar({ bairro: evento.target.value })} opcional />
          <Campo className="sm:col-span-3" rotulo="Cidade" icone={MapPin} value={dados.cidade} onChange={(evento) => mudar({ cidade: evento.target.value })} opcional />
          <div className="sm:col-span-1">
            <label htmlFor="uf-clinica" className="mb-1.5 block text-[13px] font-medium text-texto-suave">
              UF
            </label>
            <select
              id="uf-clinica"
              value={dados.uf}
              onChange={(evento) => mudar({ uf: evento.target.value })}
              className="h-[clamp(2.6rem,5.6dvh,3rem)] w-full rounded-xl border border-borda-forte bg-white/3 px-3 text-[15px] scheme-dark outline-none focus:border-ciano/70 focus:ring-4 focus:ring-ciano/12"
            >
              <option value="">—</option>
              {UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>
        </div>
        {avisoCep && <p className="mt-3 text-[12px] font-medium text-aviso">{avisoCep}</p>}
      </Secao>

      {/* Atalhos */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Atalho para="/servicos" icone={Stethoscope} titulo="Serviços e preços" texto="Procedimentos que entram nos orçamentos" />
        <Atalho para="/orcamentos" icone={FileText} titulo="Orçamentos" texto="Ver como fica a impressão" />
      </div>

      <BarraSalvar visivel={sujo} salvando={salvando} aoSalvar={() => void salvar()} aoDescartar={() => (setDados(base), setTentou(false), setAvisoCep(""))} erro={tentou && temErro ? "Confira os campos em vermelho" : undefined} />
    </div>
  );
}

function Atalho({ para, icone: Icone, titulo, texto }: { para: string; icone: typeof Building2; titulo: string; texto: string }) {
  return (
    <Link to={para} className={cn("group flex items-center gap-3 rounded-2xl border border-borda bg-superficie/60 p-4 transition hover:border-ouro/35 hover:bg-white/3")}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/5 text-texto-suave transition group-hover:text-ouro">
        <Icone className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-semibold">{titulo}</span>
        <span className="block truncate text-[12px] text-texto-apagado">{texto}</span>
      </span>
      <ChevronRight className="size-4 text-texto-apagado transition group-hover:translate-x-0.5 group-hover:text-ouro" />
    </Link>
  );
}
