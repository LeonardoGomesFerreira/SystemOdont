//! Comandos da splash screen (só existe no desktop).
//!
//! Como funciona:
//! 1. O React termina de carregar e chama `sistema_pronto`.
//! 2. O Rust avisa a janela da splash (evento "splash:pronto").
//! 3. A splash completa os 100%, chama `mostrar_principal`,
//!    faz a animação de saída e chama `fechar_splash`.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, State};

/// Trava de segurança: se o sistema NÃO ficar pronto em 45 s (erro no
/// carregamento), mostra a janela principal assim mesmo.
const TEMPO_SEM_RESPOSTA: Duration = Duration::from_secs(45);
/// Limite absoluto: mesmo com o sistema pronto, a splash nunca passa disso.
const TEMPO_LIMITE: Duration = Duration::from_secs(90);

/// Guarda se o sistema (React) já terminou de carregar.
/// AtomicBool = um "verdadeiro/falso" seguro para ser lido por várias threads.
#[derive(Default)]
pub struct EstadoSplash {
    sistema_pronto: AtomicBool,
}

/// React → Rust: "o sistema terminou de carregar".
/// O Rust guarda isso e avisa a janela da splash.
#[tauri::command]
pub fn sistema_pronto(app: AppHandle, estado: State<'_, EstadoSplash>) {
    estado.sistema_pronto.store(true, Ordering::SeqCst);
    let _ = app.emit_to("splash", "splash:pronto", ());
}

/// Splash → Rust: "o sistema já ficou pronto antes de eu começar a escutar?"
#[tauri::command]
pub fn esta_pronto(estado: State<'_, EstadoSplash>) -> bool {
    estado.sistema_pronto.load(Ordering::SeqCst)
}

/// Splash → Rust: mostra a janela principal já MAXIMIZADA (tela cheia).
/// A splash continua por cima (alwaysOnTop) e sai com animação.
#[tauri::command]
pub fn mostrar_principal(app: AppHandle) {
    if let Some(principal) = app.get_webview_window("main") {
        let _ = principal.maximize();
        let _ = principal.show();
        let _ = principal.set_focus();
    }
}

/// Splash → Rust: a animação de saída terminou, pode fechar a splash.
#[tauri::command]
pub fn fechar_splash(app: AppHandle) {
    if let Some(splash) = app.get_webview_window("splash") {
        let _ = splash.close();
    }
}

/// Trava de segurança, conferida a cada segundo:
/// - se o React já avisou que está pronto, a splash está só terminando a
///   animação dela: NÃO interrompe (ela mesma abre o sistema no 100%);
/// - se o React não respondeu em TEMPO_SEM_RESPOSTA (erro), abre assim mesmo;
/// - em último caso, TEMPO_LIMITE.
///
/// Antes a trava era fixa em 20 s: no `pnpm tauri dev` o Vite pode levar
/// esse tempo compilando, e o sistema abria antes da splash chegar a 100%.
pub fn iniciar_trava_de_seguranca(app: AppHandle) {
    std::thread::spawn(move || {
        let inicio = std::time::Instant::now();
        loop {
            std::thread::sleep(Duration::from_secs(1));
            if app.get_webview_window("splash").is_none() {
                return; // a splash já terminou sozinha
            }
            let pronto = app.state::<EstadoSplash>().sistema_pronto.load(Ordering::SeqCst);
            let passou = inicio.elapsed();
            if (!pronto && passou >= TEMPO_SEM_RESPOSTA) || passou >= TEMPO_LIMITE {
                mostrar_principal(app.clone());
                fechar_splash(app);
                return;
            }
        }
    });
}