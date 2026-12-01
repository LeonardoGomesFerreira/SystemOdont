//! Login com Google e Facebook no DESKTOP.
//!
//! Por que existe:
//!   A janela do app (webview) não deixa abrir pop-ups, então o
//!   "signInWithPopup" do Firebase não funciona dentro dela.
//!
//! Como funciona:
//!   1. O React chama `login_externo("google" | "facebook")`.
//!   2. O Rust liga um mini servidor só no próprio computador
//!      (http://localhost:PORTA) e abre o navegador padrão nele.
//!   3. A página faz o login com Google/Facebook no navegador
//!      e devolve a "credencial" para o mini servidor.
//!   4. O Rust entrega a credencial ao React, que entra no Firebase
//!      com ela (signInWithCredential) e traz o app para frente.
//!
//! O servidor só aceita conexões do próprio computador, usa um código
//! aleatório (state) para não aceitar respostas de outro lugar e se
//! desliga sozinho no fim (ou em 5 minutos).

use std::io::Read;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use serde_json::Value;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;
use tiny_http::{Header, Method, Request, Response, Server};

/// Tempo máximo esperando a pessoa terminar o login no navegador.
const TEMPO_MAXIMO: Duration = Duration::from_secs(5 * 60);

/// Página que roda no navegador ({{VERSAO}} e {{DADOS}} são trocados antes de enviar).
const PAGINA: &str = include_str!("login_externo.html");

/// Escudo do SystemOdont e foto de fundo mostrados na página.
const LOGO: &[u8] = include_bytes!("../../public/imagens/favicon.png");
const FUNDO: &[u8] = include_bytes!("../../public/imagens/FundoLogin.webp");

/// Permite cancelar a espera pelo botão "Cancelar" do app.
#[derive(Default)]
pub struct EstadoLoginExterno {
    cancelar: AtomicBool,
}

/// Código aleatório de 32 caracteres que identifica ESTE login.
fn gerar_codigo() -> Result<String, String> {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).map_err(|_| "auth/internal-error".to_string())?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

fn cabecalho(nome: &str, valor: &str) -> Header {
    Header::from_bytes(nome.as_bytes(), valor.as_bytes()).expect("cabeçalho válido")
}

/// JSON seguro para colocar dentro de um <script>.
fn json_para_script(valor: &Value) -> String {
    valor.to_string().replace("</", "<\\/")
}

fn responder_html(requisicao: Request, html: String) {
    let resposta = Response::from_string(html)
        .with_header(cabecalho("Content-Type", "text/html; charset=utf-8"))
        .with_header(cabecalho("Cache-Control", "no-store"))
        .with_header(cabecalho("Referrer-Policy", "no-referrer"));
    let _ = requisicao.respond(resposta);
}

fn responder_json(requisicao: Request, status: u16, corpo: &str) {
    let resposta = Response::from_string(corpo.to_string())
        .with_status_code(status)
        .with_header(cabecalho("Content-Type", "application/json"));
    let _ = requisicao.respond(resposta);
}

/// Traz a janela principal do SystemOdont para frente.
fn trazer_app_para_frente(app: &AppHandle) {
    if let Some(janela) = app.get_webview_window("main") {
        let _ = janela.unminimize();
        let _ = janela.show();
        let _ = janela.set_focus();
    }
}

/// Roda o mini servidor até chegar a resposta, cancelar ou acabar o tempo.
fn esperar_login(
    app: &AppHandle,
    provedor: &str,
    configuracao: &Value,
    versao: &str,
) -> Result<Value, String> {
    let servidor = Server::http("127.0.0.1:0").map_err(|_| "auth/internal-error".to_string())?;
    let porta = servidor
        .server_addr()
        .to_ip()
        .map(|endereco| endereco.port())
        .ok_or_else(|| "auth/internal-error".to_string())?;
    let codigo = gerar_codigo()?;

    let dados = serde_json::json!({
        "config": configuracao,
        "provedor": provedor,
        "codigo": codigo,
    });
    let pagina = PAGINA
        .replace("{{VERSAO}}", versao)
        .replace("{{DADOS}}", &json_para_script(&dados));

    // "localhost" (e não 127.0.0.1): é o endereço que o Firebase já autoriza.
    let endereco = format!("http://localhost:{porta}/entrar?codigo={codigo}");
    app.opener()
        .open_url(endereco, None::<&str>)
        .map_err(|_| "auth/navegador-nao-abriu".to_string())?;

    let estado = app.state::<EstadoLoginExterno>();
    estado.cancelar.store(false, Ordering::SeqCst);
    let inicio = Instant::now();

    loop {
        if estado.cancelar.swap(false, Ordering::SeqCst) {
            return Err("auth/user-cancelled".into());
        }
        if inicio.elapsed() > TEMPO_MAXIMO {
            return Err("auth/tempo-esgotado".into());
        }

        // Espera uma requisição por até meio segundo e volta a conferir o cancelamento.
        let mut requisicao = match servidor.recv_timeout(Duration::from_millis(500)) {
            Ok(Some(requisicao)) => requisicao,
            Ok(None) => continue,
            Err(_) => return Err("auth/internal-error".into()),
        };

        let url = requisicao.url().to_string();
        let caminho = url.split('?').next().unwrap_or("");

        match (requisicao.method(), caminho) {
            // A página de login (só abre com o código certo)
            (Method::Get, "/entrar") if url.ends_with(&format!("codigo={codigo}")) => {
                responder_html(requisicao, pagina.clone());
            }

            // A página devolvendo o resultado
            (Method::Post, "/retorno") => {
                let mut corpo = String::new();
                if requisicao.as_reader().take(64 * 1024).read_to_string(&mut corpo).is_err() {
                    responder_json(requisicao, 400, r#"{"ok":false}"#);
                    continue;
                }
                let dados: Value = match serde_json::from_str(&corpo) {
                    Ok(dados) => dados,
                    Err(_) => {
                        responder_json(requisicao, 400, r#"{"ok":false}"#);
                        continue;
                    }
                };
                if dados.get("codigo").and_then(Value::as_str) != Some(codigo.as_str()) {
                    responder_json(requisicao, 403, r#"{"ok":false}"#);
                    continue;
                }

                responder_json(requisicao, 200, r#"{"ok":true}"#);
                trazer_app_para_frente(app);

                if let Some(erro) = dados.get("erro").and_then(Value::as_str) {
                    return Err(erro.to_string());
                }
                return dados
                    .get("credencial")
                    .cloned()
                    .ok_or_else(|| "auth/internal-error".to_string());
            }

            (Method::Get, "/logo.png") => {
                let resposta = Response::from_data(LOGO).with_header(cabecalho("Content-Type", "image/png"));
                let _ = requisicao.respond(resposta);
            }

            (Method::Get, "/fundo.webp") => {
                let resposta = Response::from_data(FUNDO).with_header(cabecalho("Content-Type", "image/webp"));
                let _ = requisicao.respond(resposta);
            }

            _ => {
                let _ = requisicao.respond(Response::empty(404));
            }
        }
    }
}

/// Abre o navegador para entrar com Google ou Facebook e devolve a credencial.
/// Em caso de erro, devolve um código no formato do Firebase (ex.: "auth/user-cancelled").
#[tauri::command]
pub async fn login_externo(
    app: AppHandle,
    provedor: String,
    configuracao: Value,
    versao: String,
) -> Result<Value, String> {
    if provedor != "google" && provedor != "facebook" {
        return Err("auth/operation-not-allowed".into());
    }
    // A versão vai dentro de um endereço: só aceita números e pontos.
    if versao.is_empty() || !versao.chars().all(|c| c.is_ascii_digit() || c == '.') {
        return Err("auth/internal-error".into());
    }

    tauri::async_runtime::spawn_blocking(move || esperar_login(&app, &provedor, &configuracao, &versao))
        .await
        .map_err(|_| "auth/internal-error".to_string())?
}

/// Botão "Cancelar" do app: para de esperar o login no navegador.
#[tauri::command]
pub fn cancelar_login_externo(estado: State<'_, EstadoLoginExterno>) {
    estado.cancelar.store(true, Ordering::SeqCst);
}