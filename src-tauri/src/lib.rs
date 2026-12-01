//! Monta o aplicativo: registra os plugins, o estado e os comandos.
//!
//! Cada assunto do Rust fica no seu próprio arquivo (módulo):
//!   splash.rs        → comandos da splash screen
//!   login_externo.rs → login com Google/Facebook pelo navegador

mod login_externo;
mod splash;

#[cfg(desktop)]
use tauri::Manager;
#[cfg(desktop)]
use tauri_plugin_window_state::StateFlags;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // ---------- Plugins só do desktop (Windows, macOS, Linux) ----------
    // O single-instance PRECISA ser o primeiro plugin registrado.
    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                // Se tentarem abrir o app de novo, traz para frente a janela já aberta.
                if let Some(janela) = app.get_webview_window("main") {
                    let _ = janela.unminimize();
                    let _ = janela.show();
                    let _ = janela.set_focus();
                }
            }))
            .plugin(
                tauri_plugin_window_state::Builder::new()
                    // A splash nunca tem tamanho/posição salvos.
                    .with_denylist(&["splash"])
                    // Restaura tamanho e posição, mas NÃO a visibilidade:
                    // quem decide quando a janela principal aparece é a splash.
                    .with_state_flags(StateFlags::all() & !StateFlags::VISIBLE)
                    .build(),
            )
            .plugin(tauri_plugin_updater::Builder::new().build())
            .plugin(tauri_plugin_process::init());
    }

    // ---------- Plugins de todas as plataformas ----------
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        // ---------- Estado compartilhado ----------
        .manage(splash::EstadoSplash::default())
        .manage(login_externo::EstadoLoginExterno::default())
        // ---------- Ao iniciar o app ----------
        .setup(|app| {
            splash::iniciar_trava_de_seguranca(app.handle().clone());
            Ok(())
        })
        // ---------- Comandos que o React e a splash podem chamar ----------
        .invoke_handler(tauri::generate_handler![
            splash::sistema_pronto,
            splash::esta_pronto,
            splash::mostrar_principal,
            splash::fechar_splash,
            login_externo::login_externo,
            login_externo::cancelar_login_externo
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o SystemOdont");
}