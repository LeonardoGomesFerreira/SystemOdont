/**
 * Caminhos das imagens do sistema.
 * Os arquivos ficam em public/imagens — para trocar uma imagem,
 * substitua o arquivo lá (mesmo nome) ou mude o caminho aqui.
 *
 * Uso: <img src={IMAGENS.logo} alt="" />
 */
const BASE = import.meta.env.BASE_URL;

export const IMAGENS = {
  /** Logo do SystemOdont (escudo dourado com o dente). */
  logo: `${BASE}imagens/Logo.png`,
  /** Foto do consultório com o raio-X (fundo da splash). */
  fundo: `${BASE}imagens/SplashScreen.png`,
  /** Foto do dente dourado no consultório (fundo da tela de login). */
  fundoLogin: `${BASE}imagens/FundoLogin.webp`,
} as const;
