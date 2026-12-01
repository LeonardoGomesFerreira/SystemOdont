/**
 * Conexão com o Firebase.
 *
 * Este é o ÚNICO arquivo do projeto que inicializa o Firebase.
 * As outras partes do sistema importam daqui:
 *
 *   import { auth, db } from "@/services/firebase/conexao";
 */
import { getApp, getApps, initializeApp, type FirebaseOptions } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

/** Lê uma variável do .env.local e avisa claramente se ela estiver faltando. */
function lerVariavel(nome: keyof ImportMetaEnv): string {
  const valor = import.meta.env[nome];
  if (!valor) {
    throw new Error(
      `Variável ${nome} não encontrada. Confira o arquivo .env.local na raiz do projeto ` +
        `e reinicie o "pnpm tauri dev".`,
    );
  }
  return valor;
}

const configuracao: FirebaseOptions = {
  apiKey: lerVariavel("VITE_FIREBASE_API_KEY"),
  authDomain: lerVariavel("VITE_FIREBASE_AUTH_DOMAIN"),
  projectId: lerVariavel("VITE_FIREBASE_PROJECT_ID"),
  storageBucket: lerVariavel("VITE_FIREBASE_STORAGE_BUCKET"),
  messagingSenderId: lerVariavel("VITE_FIREBASE_MESSAGING_SENDER_ID"),
  appId: lerVariavel("VITE_FIREBASE_APP_ID"),
};

// Se o app já foi iniciado (acontece no "hot reload" do Vite), reaproveita.
export const app = getApps().length > 0 ? getApp() : initializeApp(configuracao);

/**
 * Autenticação (e-mail/senha, Google e Facebook).
 * - persistence: o login fica salvo no computador, o usuário não precisa
 *   entrar de novo toda vez que abrir o SystemOdont.
 * - popupRedirectResolver: necessário para o login com Google e Facebook
 *   (janela de login das redes sociais).
 */
export const auth: Auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});

/**
 * Banco de dados (Firestore) com cache offline.
 * Os dados já carregados ficam guardados no computador:
 * se a internet da clínica cair, o sistema continua mostrando
 * e até salvando, e sincroniza sozinho quando a conexão voltar.
 */
function criarFirestore(): Firestore {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    // Já tinha sido iniciado (hot reload): só pega a instância existente.
    return getFirestore(app);
  }
}

export const db: Firestore = criarFirestore();