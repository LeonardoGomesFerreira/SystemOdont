import { Component, type ErrorInfo, type ReactNode } from "react";
import TelaErro from "@/pages/erros/components/TelaErro";

interface PropsLimiteDeErro {
  children: ReactNode;
}

interface EstadoLimiteDeErro {
  erro: unknown;
}

/**
 * Rede de segurança do app inteiro: se algum erro escapar de todas as telas,
 * mostra "Algo deu errado" em vez de deixar a janela em branco.
 * (Erros dentro das páginas são tratados antes, pela ErroRotaPage.)
 */
export default class LimiteDeErro extends Component<PropsLimiteDeErro, EstadoLimiteDeErro> {
  state: EstadoLimiteDeErro = { erro: null };

  static getDerivedStateFromError(erro: unknown): EstadoLimiteDeErro {
    return { erro: erro ?? new Error("Erro desconhecido") };
  }

  componentDidCatch(erro: unknown, info: ErrorInfo) {
    console.error("[SystemOdont] Erro não tratado:", erro, info.componentStack);
  }

  private tentarDeNovo = () => this.setState({ erro: null });

  render() {
    if (this.state.erro) return <TelaErro erro={this.state.erro} aoTentarDeNovo={this.tentarDeNovo} telaCheia />;
    return this.props.children;
  }
}
