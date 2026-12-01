import { getApp, type FirebaseApp } from "firebase/app";
import {
  CACHE_SIZE_UNLIMITED,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
  type FirestoreSettings,
} from "firebase/firestore";

/**
 * Cria o banco do Firestore com o MODO OFFLINE ligado.
 *
 * Como funciona:
 * - Tudo que o sistema lê ou grava fica também num banco local do computador
 *   (IndexedDB, dentro do app).
 * - Com internet: grava no computador e na nuvem ao mesmo tempo.
 * - Sem internet: continua gravando no computador. As telas mostram tudo
 *   normalmente (inclusive o que acabou de ser salvo).
 * - Quando a internet volta: o Firestore envia sozinho tudo que ficou
 *   pendente, na ordem em que foi feito — mesmo que o app tenha sido
 *   fechado e aberto de novo nesse meio tempo.
 */
export function criarBancoOffline(app: FirebaseApp = getApp(), opcoes: FirestoreSettings = {}): Firestore {
  try {
    return initializeFirestore(app, {
      ...opcoes,
      localCache: persistentLocalCache({
        // Duas janelas abertas usam o mesmo banco local sem brigar
        tabManager: persistentMultipleTabManager(),
        // Sem limite: nada da clínica é apagado do computador para liberar espaço
        cacheSizeBytes: CACHE_SIZE_UNLIMITED,
      }),
    });
  } catch {
    // Já tinha sido criado (acontece ao salvar um arquivo com o app aberto no modo dev)
    return getFirestore(app);
  }
}
