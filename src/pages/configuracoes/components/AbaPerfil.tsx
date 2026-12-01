import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { BadgeCheck, IdCard, Phone, Stethoscope, UserRound } from "lucide-react";
import { Campo } from "@/components/ui/Campo";
import { salvarPerfil, reduzirImagem } from "@/services/configuracoes.service";
import { nomeComTratamento, profissaoDe, usePerfil, type Tratamento } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { croValido, mascaraCro, mascaraTelefone, telefoneValido } from "@/utils/brasil";
import { notificar } from "@/utils/notificar";
import { saudacaoDaHora } from "@/hooks/useSaudacao";
import { BarraSalvar, CabecalhoAba, CampoImagem, Secao } from "./Pecas";

const ESPECIALIDADES = [
  "Clínico geral",
  "Ortodontia",
  "Endodontia",
  "Implantodontia",
  "Periodontia",
  "Prótese dentária",
  "Odontopediatria",
  "Dentística",
  "Cirurgia bucomaxilofacial",
  "Harmonização orofacial",
  "Radiologia odontológica",
];

const iniciais = (nome: string) =>
  nome
    .trim()
    .split(/\s+/)
    .filter((parte) => parte.length > 2 || /^[A-Z]/.test(parte))
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase())
    .join("") || "?";

/** Quem é você: nome, foto, especialidade, CRO e telefone. */
export function AbaPerfil() {
  const perfil = usePerfil();
  const inicial = useMemo(
    () => ({ tratamento: perfil.tratamento, nome: perfil.nome, especialidade: perfil.especialidade, cro: perfil.cro, telefone: perfil.telefone, foto: perfil.foto }),
    [perfil.tratamento, perfil.nome, perfil.especialidade, perfil.cro, perfil.telefone, perfil.foto],
  );
  const [dados, setDados] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [tentou, setTentou] = useState(false);

  // Chegou o perfil do Firestore (ou mudou em outro computador): atualiza se não estiver editando
  const [base, setBase] = useState(inicial);
  useEffect(() => {
    setBase(inicial);
    setDados((atual) => (JSON.stringify(atual) === JSON.stringify(base) ? inicial : atual));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial]);

  const sujo = JSON.stringify(dados) !== JSON.stringify(base);
  const erros = {
    nome: dados.nome.trim().length < 3 ? "Escreva seu nome (como aparece para os pacientes)." : undefined,
    cro: dados.cro && !croValido(dados.cro) ? "CRO no formato UF-12345 (ex.: PR-12345)." : undefined,
    telefone: dados.telefone && !telefoneValido(dados.telefone) ? "Telefone incompleto." : undefined,
  };
  const temErro = Object.values(erros).some(Boolean);
  const mudar = (parcial: Partial<typeof dados>) => setDados((atual) => ({ ...atual, ...parcial }));

  async function escolherFoto(arquivo: File) {
    try {
      mudar({ foto: await reduzirImagem(arquivo, { tamanho: 256, quadrada: true, formato: "image/jpeg" }) });
    } catch (erro) {
      notificar.falha(erro, "Não consegui usar essa foto");
    }
  }

  async function salvar() {
    setTentou(true);
    if (temErro) return;
    setSalvando(true);
    try {
      await salvarPerfil({ tratamento: dados.tratamento, nome: dados.nome.trim(), especialidade: dados.especialidade.trim(), cro: dados.cro.trim(), telefone: dados.telefone.trim(), foto: dados.foto });
      setBase(dados);
      notificar.sucesso("Perfil atualizado", { descricao: "O menu e os documentos já mostram as mudanças.", icone: UserRound });
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar o perfil");
    } finally {
      setSalvando(false);
    }
  }

  const primeiroNome = dados.nome.trim().split(/\s+/).slice(0, 2).join(" ") || "Você";

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Meu perfil" texto="Como você aparece no sistema, nos orçamentos impressos e para os pacientes." />

      {/* Prévia */}
      <motion.div layout className="relative overflow-hidden rounded-3xl border border-ouro/25 bg-linear-to-br from-ouro/12 via-ouro/4 to-transparent p-5">
        <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-ouro/15 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-ouro/30 bg-ouro/15 text-xl font-bold text-ouro-claro">
            {dados.foto ? <img src={dados.foto} alt="" className="size-full object-cover" /> : iniciais(dados.nome)}
          </span>
          <div className="min-w-0">
            <p className="text-[12px] text-texto-suave">{saudacaoDaHora()},</p>
            <p className="truncate text-xl font-bold tracking-tight">{primeiroNome}</p>
            <p className="truncate text-[12.5px] text-texto-suave">{[dados.especialidade, dados.cro].filter(Boolean).join(" · ") || "Especialidade e CRO aparecem aqui"}</p>
            <p className="mt-1 truncate text-[11.5px] text-texto-apagado">
              Nos documentos: <b className="font-semibold text-ouro-claro">{nomeComTratamento(dados.tratamento, dados.nome) || "Seu nome"}</b> · {profissaoDe(dados.tratamento, dados.nome)}
            </p>
          </div>
        </div>
      </motion.div>

      <Secao icone={UserRound} titulo="Foto" texto="Aparece no menu e no canto da tela.">
        <CampoImagem
          imagem={dados.foto}
          aoEscolher={(arquivo) => void escolherFoto(arquivo)}
          aoRemover={() => mudar({ foto: null })}
          redonda
          rotulo="Foto de perfil"
          dica="Clique ou arraste uma imagem. Ela é recortada quadrada automaticamente."
          vazio={<span className="text-2xl font-bold text-texto-apagado">{iniciais(dados.nome)}</span>}
        />
      </Secao>

      <Secao icone={IdCard} titulo="Dados profissionais" texto="Usados na assinatura dos orçamentos e documentos.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-[13px] font-medium text-texto-suave">Título nos documentos</p>
            <div role="radiogroup" aria-label="Título nos documentos" className="inline-flex rounded-xl border border-borda-forte bg-white/3 p-1">
              {([
                ["Dr.", "Dr."],
                ["Dra.", "Dra."],
                ["", "Sem título"],
              ] as [Tratamento, string][]).map(([valor, rotulo]) => (
                <button
                  key={rotulo}
                  type="button"
                  role="radio"
                  aria-checked={dados.tratamento === valor}
                  onClick={() => mudar({ tratamento: valor })}
                  className={cn(
                    "relative h-9 rounded-lg px-4 text-[13px] font-semibold transition",
                    dados.tratamento === valor ? "text-fundo" : "text-texto-suave hover:text-texto",
                  )}
                >
                  {dados.tratamento === valor && <motion.span layoutId="tratamento-escolhido" className="absolute inset-0 rounded-lg bg-ouro shadow-md shadow-ouro/25" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                  <span className="relative">{rotulo}</span>
                </button>
              ))}
            </div>
          </div>
          <Campo className="sm:col-span-2" rotulo="Nome completo" icone={UserRound} value={dados.nome} onChange={(evento) => mudar({ nome: evento.target.value })} erro={tentou ? erros.nome : undefined} valido={!erros.nome} placeholder="Ana Souza" maxLength={80} />
          <div>
            <Campo rotulo="Especialidade" icone={Stethoscope} list="lista-especialidades" value={dados.especialidade} onChange={(evento) => mudar({ especialidade: evento.target.value })} placeholder="Ortodontia, Clínico geral..." opcional maxLength={60} />
            <datalist id="lista-especialidades">
              {ESPECIALIDADES.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>
          <Campo rotulo="CRO" icone={BadgeCheck} value={dados.cro} onChange={(evento) => mudar({ cro: mascaraCro(evento.target.value) })} erro={tentou || dados.cro.length > 9 ? erros.cro : undefined} valido={!!dados.cro && !erros.cro} placeholder="PR-12345" opcional />
          <Campo rotulo="Telefone" icone={Phone} inputMode="tel" value={dados.telefone} onChange={(evento) => mudar({ telefone: mascaraTelefone(evento.target.value) })} erro={tentou ? erros.telefone : undefined} valido={!!dados.telefone && !erros.telefone} placeholder="(44) 99999-9999" opcional />
        </div>
      </Secao>

      <BarraSalvar visivel={sujo} salvando={salvando} aoSalvar={() => void salvar()} aoDescartar={() => (setDados(base), setTentou(false))} erro={tentou && temErro ? "Confira os campos em vermelho" : undefined} />
    </div>
  );
}
