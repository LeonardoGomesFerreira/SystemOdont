import { useEffect, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  Cake,
  ClipboardList,
  ClipboardPlus,
  Copy,
  IdCard,
  Mail,
  MapPin,
  MessageCircle,
  NotebookPen,
  PencilLine,
  Phone,
  ShieldUser,
  Trash2,
  UserCheck,
  UserX,
  X,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router";
import { notificar } from "@/utils/notificar";
import { IconeDente } from "@/components/ui/IconeDente";
import { alertasDe, precisaRevisar, progressoDe } from "@/constants/anamnese";
import { ListaAlertas } from "@/pages/anamnese/components/AlertasAnamnese";
import { useAnamneses } from "@/stores/anamneses.store";
import type { Paciente } from "@/services/pacientes.service";
import { isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { tempoDesde } from "@/utils/relativo";
import { abrirLink } from "@/utils/links";
import { calcularIdade, fazAniversarioHoje } from "@/utils/tempo";
import { registrarAbertura } from "@/services/auditoria.service";
import { AvatarPaciente } from "./AvatarPaciente";
import { BlocoLgpd } from "./BlocoLgpd";

const SUAVE = [0.22, 1, 0.36, 1] as const;

const SEXO: Record<Paciente["sexo"], string> = { feminino: "Feminino", masculino: "Masculino", outro: "Outro" };

interface FichaPacienteProps {
  paciente: Paciente | null;
  aoFechar: () => void;
  aoEditar: (paciente: Paciente) => void;
  aoAlternarSituacao: (paciente: Paciente) => void;
  aoExcluir: (paciente: Paciente) => void;
}

/** Ficha do paciente: abre deslizando pela direita. */
export function FichaPaciente({ paciente, aoFechar, aoEditar, aoAlternarSituacao, aoExcluir }: FichaPacienteProps) {
  return (
    <Dialog.Root open={paciente !== null} onOpenChange={(aberto) => !aberto && aoFechar()}>
      <AnimatePresence>
        {paciente && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]"
              />
            </Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined}>
              <motion.aside
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ duration: 0.32, ease: SUAVE }}
                className="fixed inset-y-0 right-0 z-50 flex w-[min(28rem,100vw)] flex-col border-l border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <Conteudo
                  paciente={paciente}
                  aoEditar={aoEditar}
                  aoAlternarSituacao={aoAlternarSituacao}
                  aoExcluir={aoExcluir}
                />
              </motion.aside>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function Conteudo({ paciente, aoEditar, aoAlternarSituacao, aoExcluir }: Omit<FichaPacienteProps, "aoFechar"> & { paciente: Paciente }) {
  const idade = calcularIdade(paciente.nascimento);
  const aniversario = fazAniversarioHoje(paciente.nascimento);
  const navegar = useNavigate();
  const { endereco } = paciente;
  const rua = [endereco.logradouro, endereco.numero].filter(Boolean).join(", ");
  const enderecoCompleto = [rua, endereco.complemento, endereco.bairro, [endereco.cidade, endereco.uf].filter(Boolean).join(" — ")]
    .filter(Boolean)
    .join(" · ");

  // LGPD: fica registrado quem abriu a ficha (uma vez a cada poucos minutos)
  useEffect(() => registrarAbertura("Ficha do paciente", paciente.id, paciente.nome), [paciente.id, paciente.nome]);

  function copiar(texto: string, rotulo: string) {
    void navigator.clipboard.writeText(texto).then(() => notificar.sucesso(`${rotulo} copiado`, { descricao: texto, icone: Copy, duracao: 2500 }));
  }

  function abrir(url: string) {
    abrirLink(url).catch(() => notificar.erro("Não consegui abrir o link", { descricao: "Tente de novo em alguns segundos." }));
  }

  return (
    <>
      {/* ---------- Topo ---------- */}
      <div className="relative overflow-clip border-b border-borda px-6 pt-6 pb-5">
        <div aria-hidden className="pointer-events-none absolute -top-20 -right-10 size-56 rounded-full bg-ouro/12 blur-3xl" />
        {/* z-10: fica por cima do bloco do nome (que também é "relative") e recebe o clique */}
        <Dialog.Close
          aria-label="Fechar"
          className="absolute top-4 right-4 z-10 grid size-9 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto"
        >
          <X className="size-4" />
        </Dialog.Close>

        <div className="relative flex items-center gap-4">
          <AvatarPaciente nome={paciente.nome} tamanho="g" inativo={!paciente.ativo} />
          <div className="min-w-0 pr-8">
            <Dialog.Title className="text-xl leading-tight font-bold tracking-tight">{paciente.nome}</Dialog.Title>
            <p className="mt-1 text-sm text-texto-suave">
              {[idade !== null ? `${idade} ${idade === 1 ? "ano" : "anos"}` : null, SEXO[paciente.sexo]].filter(Boolean).join(" · ")}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  paciente.ativo ? "border-sucesso/30 bg-sucesso/10 text-sucesso" : "border-perigo/30 bg-perigo/10 text-perigo",
                )}
              >
                <span className={cn("size-1.5 rounded-full", paciente.ativo ? "bg-sucesso" : "bg-perigo")} />
                {paciente.ativo ? "Ativo" : "Inativo"}
              </span>
              {aniversario && (
                <span className="inline-flex items-center gap-1 rounded-full border border-ouro/30 bg-ouro/10 px-2.5 py-0.5 text-[11px] font-semibold text-ouro">
                  <Cake className="size-3" /> Aniversário hoje!
                </span>
              )}
              {idade !== null && idade < 18 && (
                <span className="rounded-full border border-aviso/30 bg-aviso/10 px-2.5 py-0.5 text-[11px] font-semibold text-aviso">
                  Menor de idade
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Ações rápidas */}
        <div className="relative mt-5 grid grid-cols-4 gap-2">
          <AcaoRapida
            icone={MessageCircle}
            rotulo="Conversar"
            cor="hover:border-sucesso/40 hover:bg-sucesso/10 hover:text-sucesso"
            desativado={!paciente.telefone}
            aoClicar={() => navegar(`/chat?paciente=${paciente.id}`)}
          />
          <AcaoRapida
            icone={Phone}
            rotulo="Ligar"
            cor="hover:border-ciano/40 hover:bg-ciano/10 hover:text-ciano"
            desativado={!paciente.telefone}
            aoClicar={() => abrir(`tel:${paciente.telefone.replace(/\D/g, "")}`)}
          />
          <AcaoRapida
            icone={Mail}
            rotulo="E-mail"
            cor="hover:border-ouro/40 hover:bg-ouro/10 hover:text-ouro"
            desativado={!paciente.email}
            aoClicar={() => abrir(`mailto:${paciente.email}`)}
          />
          <AcaoRapida
            icone={IconeDente}
            rotulo="Prontuário"
            cor="hover:border-grafico-3/40 hover:bg-grafico-3/10 hover:text-grafico-3"
            desativado={false}
            aoClicar={() => navegar(`/prontuario?paciente=${paciente.id}`)}
          />
        </div>
      </div>

      {/* ---------- Informações ---------- */}
      <div className="barra-fina flex-1 space-y-3 overflow-y-auto px-6 py-5">
        <BlocoAnamnese paciente={paciente} />
        <BlocoLgpd paciente={paciente} />

        <Bloco icone={IdCard} titulo="Documentos">
          <Info rotulo="CPF" valor={paciente.cpf} aoCopiar={paciente.cpf ? () => copiar(paciente.cpf, "CPF") : undefined} />
          <Info rotulo="RG" valor={paciente.rg} />
          <Info rotulo="Nascimento" valor={paciente.nascimento ? isoParaDataBr(paciente.nascimento) : ""} />
        </Bloco>

        <Bloco icone={Phone} titulo="Contato">
          <Info rotulo="Telefone" valor={paciente.telefone} aoCopiar={paciente.telefone ? () => copiar(paciente.telefone, "Telefone") : undefined} />
          <Info rotulo="E-mail" valor={paciente.email} aoCopiar={paciente.email ? () => copiar(paciente.email, "E-mail") : undefined} />
        </Bloco>

        {(paciente.responsavelNome || paciente.responsavelTelefone) && (
          <Bloco icone={ShieldUser} titulo="Responsável">
            <Info rotulo="Nome" valor={paciente.responsavelNome} />
            <Info rotulo="Telefone" valor={paciente.responsavelTelefone} />
          </Bloco>
        )}

        <Bloco icone={MapPin} titulo="Endereço">
          {enderecoCompleto ? (
            <div className="flex items-start justify-between gap-3 py-1">
              <p className="text-[13px] leading-relaxed">
                {enderecoCompleto}
                {endereco.cep && <span className="block text-xs text-texto-apagado">CEP {endereco.cep}</span>}
              </p>
              <button
                type="button"
                onClick={() =>
                  abrir(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${enderecoCompleto} ${endereco.cep}`)}`)
                }
                className="shrink-0 rounded-lg border border-borda px-2.5 py-1 text-xs font-semibold text-texto-suave transition hover:border-ciano/40 hover:text-ciano"
              >
                Ver no mapa
              </button>
            </div>
          ) : (
            <p className="py-1 text-[13px] text-texto-apagado">Endereço não informado.</p>
          )}
        </Bloco>

        <Bloco icone={NotebookPen} titulo="Observações">
          <p className={cn("py-1 text-[13px] leading-relaxed whitespace-pre-line", !paciente.observacoes && "text-texto-apagado")}>
            {paciente.observacoes || "Nenhuma observação."}
          </p>
        </Bloco>

        {paciente.criadoEm && (
          <p className="pt-1 text-center text-[11.5px] text-texto-apagado">
            Cadastrado em {paciente.criadoEm.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
          </p>
        )}
      </div>

      {/* ---------- Rodapé ---------- */}
      <div className="flex gap-2 border-t border-borda bg-black/15 px-6 py-4">
        <button
          type="button"
          onClick={() => aoEditar(paciente)}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro text-sm font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110"
        >
          <PencilLine className="size-4" /> Editar ficha
        </button>
        <button
          type="button"
          onClick={() => aoAlternarSituacao(paciente)}
          title={paciente.ativo ? "Marcar como inativo" : "Marcar como ativo"}
          aria-label={paciente.ativo ? "Marcar como inativo" : "Marcar como ativo"}
          className="grid size-11 place-items-center rounded-xl border border-borda-forte bg-white/3 text-texto-suave transition hover:text-texto"
        >
          {paciente.ativo ? <UserX className="size-4.5" /> : <UserCheck className="size-4.5" />}
        </button>
        <button
          type="button"
          onClick={() => aoExcluir(paciente)}
          title="Excluir paciente"
          aria-label="Excluir paciente"
          className="grid size-11 place-items-center rounded-xl border border-borda-forte bg-white/3 text-texto-suave transition hover:border-perigo/40 hover:bg-perigo/10 hover:text-perigo"
        >
          <Trash2 className="size-4.5" />
        </button>
      </div>
    </>
  );
}

function AcaoRapida({
  icone: Icone,
  rotulo,
  cor,
  desativado,
  aoClicar,
}: {
  icone: LucideIcon;
  rotulo: string;
  cor: string;
  desativado: boolean;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      disabled={desativado}
      className={cn(
        "flex flex-col items-center gap-1.5 rounded-2xl border border-borda bg-white/3 py-3 text-xs font-semibold text-texto-suave transition disabled:pointer-events-none disabled:opacity-35",
        cor,
      )}
    >
      <Icone className="size-4.5" />
      {rotulo}
    </button>
  );
}

function Bloco({ icone: Icone, titulo, children }: { icone: LucideIcon; titulo: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-borda bg-white/2 px-4 py-3">
      <p className="mb-1 flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
        <Icone className="size-3.5" /> {titulo}
      </p>
      <div className="divide-y divide-borda">{children}</div>
    </section>
  );
}

function Info({ rotulo, valor, aoCopiar }: { rotulo: string; valor: string; aoCopiar?: () => void }) {
  return (
    <div className="group flex items-center justify-between gap-3 py-1.5">
      <span className="text-xs text-texto-apagado">{rotulo}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={cn("truncate text-[13px]", !valor && "text-texto-apagado")}>{valor || "—"}</span>
        {aoCopiar && (
          <button
            type="button"
            onClick={aoCopiar}
            aria-label={`Copiar ${rotulo}`}
            className="grid size-6 place-items-center rounded-md text-texto-apagado opacity-0 transition group-hover:opacity-100 hover:bg-white/8 hover:text-texto focus-visible:opacity-100"
          >
            <Copy className="size-3.5" />
          </button>
        )}
      </span>
    </div>
  );
}

/** Resumo da anamnese do paciente (alertas) com atalho para abrir/preencher. */
function BlocoAnamnese({ paciente }: { paciente: Paciente }) {
  const anamnese = useAnamneses((estado) => estado.porPaciente.get(paciente.id));
  const navegar = useNavigate();
  const abrir = () => navegar(`/anamnese?paciente=${paciente.id}`);

  if (!anamnese) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-dashed border-ciano/30 bg-ciano/5 px-4 py-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ciano/12 text-ciano">
          <ClipboardPlus className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold">Sem anamnese</p>
          <p className="text-xs text-texto-suave">Preencha antes do primeiro atendimento.</p>
        </div>
        <button
          type="button"
          onClick={abrir}
          className="shrink-0 rounded-lg border border-ciano/35 px-3 py-1.5 text-xs font-semibold text-ciano transition hover:bg-ciano/10"
        >
          Preencher
        </button>
      </section>
    );
  }

  const alertas = alertasDe(anamnese.respostas, anamnese.detalhes).filter((alerta) => alerta.nivel !== "info");
  const { respondidas, total } = progressoDe(anamnese.respostas, paciente.sexo);
  const revisar = precisaRevisar(anamnese.atualizadaEm);

  return (
    <section className={cn("rounded-2xl border px-4 py-3", alertas.some((alerta) => alerta.nivel === "critico") ? "border-perigo/30 bg-perigo/4" : "border-borda bg-white/2")}>
      <div className="mb-2 flex items-center gap-2">
        <p className="flex flex-1 items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
          <ClipboardList className="size-3.5" /> Anamnese
        </p>
        <button type="button" onClick={abrir} className="rounded-lg px-2 py-1 text-xs font-semibold text-ouro transition hover:bg-ouro/10">
          {revisar ? "Revisar" : "Abrir"}
        </button>
      </div>
      {alertas.length > 0 ? (
        <ListaAlertas alertas={alertas} compacta />
      ) : (
        <p className="py-1 text-[13px] text-sucesso">Nenhum alerta de saúde registrado.</p>
      )}
      <p className="mt-2.5 text-[11.5px] text-texto-apagado">
        Atualizada {tempoDesde(anamnese.atualizadaEm)}
        {respondidas < total && <span className="text-aviso"> · {total - respondidas} sem resposta</span>}
        {revisar && <span className="text-aviso"> · mais de 6 meses</span>}
      </p>
    </section>
  );
}
