use serde::Serialize;
use serde_json::{json, Value};
use std::{
    fs,
    io::{BufRead, BufReader, Write},
    path::PathBuf,
    process::{Child, ChildStdin, ChildStdout, Command, Stdio},
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, State};

const WORKER_SOURCE: &str = include_str!("../../resources/xtts_worker.py");
const KOKORO_WORKER_SOURCE: &str = include_str!("../../resources/kokoro_worker.py");
const KOKORO_INSTALLER_SOURCE: &str = include_str!("../../resources/install_kokoro.py");
const PROFILE_EXTENSIONS: [&str; 5] = ["wav", "mp3", "m4a", "ogg", "flac"];
const MAX_REFERENCE_BYTES: usize = 10 * 1024 * 1024;
const COQUI_PACKAGE: &str = "coqui-tts[cpu,codec]==0.28.0";
const KOKORO_PACKAGE: &str = "kokoro-onnx==0.6.1";
const MODEL_LICENSE_FILE: &str = "xtts-license-accepted";
const KOKORO_MODEL_FILE: &str = "kokoro-v1.0.fp16.onnx";
const KOKORO_VOICE_FILE: &str = "voices-v1.0.bin";

#[derive(Default, Clone)]
pub struct VoiceEngineState {
    worker: Arc<Mutex<Option<VoiceWorker>>>,
    kokoro_worker: Arc<Mutex<Option<KokoroWorker>>>,
}

struct VoiceWorker {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
}

struct KokoroWorker {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
}

#[derive(Serialize)]
pub struct VoiceEngineStatus {
    installed: bool,
}

fn voice_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("voice-engine"))
        .map_err(|error| format!("Could not find Orbit's local data folder: {error}"))
}

fn validate_profile_id(profile_id: &str) -> Result<(), String> {
    if profile_id.is_empty()
        || profile_id.len() > 64
        || !profile_id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || character == '-')
    {
        return Err("Invalid voice profile identifier.".to_string());
    }
    Ok(())
}

fn python_path(app: &AppHandle) -> Result<PathBuf, String> {
    let runtime_dir = voice_data_dir(app)?.join("venv");
    #[cfg(target_os = "windows")]
    let path = runtime_dir.join("Scripts").join("python.exe");
    #[cfg(not(target_os = "windows"))]
    let path = runtime_dir.join("bin").join("python");
    Ok(path)
}

fn kokoro_root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(voice_data_dir(app)?.join("kokoro"))
}

fn kokoro_python_path(app: &AppHandle) -> Result<PathBuf, String> {
    let runtime_dir = kokoro_root(app)?.join("venv");
    #[cfg(target_os = "windows")]
    let path = runtime_dir.join("Scripts").join("python.exe");
    #[cfg(not(target_os = "windows"))]
    let path = runtime_dir.join("bin").join("python");
    Ok(path)
}

fn hide_console_window(command: &mut Command) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
}

fn run_process(command: &mut Command, action: &str) -> Result<(), String> {
    hide_console_window(command);
    let output = command
        .output()
        .map_err(|error| format!("{action} failed to start: {error}"))?;
    if output.status.success() {
        return Ok(());
    }

    let details = String::from_utf8_lossy(&output.stderr);
    let details = details.trim();
    let details = if details.is_empty() {
        String::from_utf8_lossy(&output.stdout).trim().to_string()
    } else {
        details.to_string()
    };
    let details: String = details
        .chars()
        .rev()
        .take(3000)
        .collect::<String>()
        .chars()
        .rev()
        .collect();
    Err(if details.is_empty() {
        format!("{action} failed with status {}.", output.status)
    } else {
        format!("{action} failed: {details}")
    })
}

fn find_python_312() -> Result<(String, Vec<String>), String> {
    let candidates = [
        ("py", vec!["-3.12".to_string()]),
        ("python", Vec::new()),
    ];
    for (program, prefix) in candidates {
        let mut command = Command::new(program);
        command.args(&prefix).arg("--version");
        hide_console_window(&mut command);
        let output = match command.output() {
            Ok(output) if output.status.success() => output,
            _ => continue,
        };
        let version = String::from_utf8_lossy(&output.stdout).to_string()
            + &String::from_utf8_lossy(&output.stderr);
        if version.contains("Python 3.12.") {
            return Ok((program.to_string(), prefix));
        }
    }
    Err(
        "Python 3.12 is required to install Orbit's local voice engine. Install Python 3.12 and try again."
            .to_string(),
    )
}

fn run_python_setup(app: &AppHandle, state: &VoiceEngineState) -> Result<(), String> {
    let root = voice_data_dir(app)?;
    let runtime = root.join("venv");
    fs::create_dir_all(&root)
        .map_err(|error| format!("Could not create the local voice-engine folder: {error}"))?;

    let python = python_path(app)?;
    if !python.exists() {
        let (program, prefix) = find_python_312()?;
        let mut command = Command::new(program);
        command.args(prefix).arg("-m").arg("venv").arg(&runtime);
        run_process(&mut command, "Creating the local Python environment")?;
    }

    let mut pip = Command::new(&python);
    pip.args(["-m", "pip", "install", "--upgrade", COQUI_PACKAGE]);
    run_process(&mut pip, "Installing the local XTTS voice engine")?;

    let license_path = root.join(MODEL_LICENSE_FILE);
    fs::write(&license_path, b"accepted")
        .map_err(|error| format!("Could not save the model license acceptance: {error}"))?;

    let mut worker = state
        .worker
        .lock()
        .map_err(|_| "The voice engine is unavailable because its state lock failed.".to_string())?;
    *worker = None;
    ensure_worker(app, &mut worker)?;
    Ok(())
}

fn run_kokoro_setup(app: &AppHandle, state: &VoiceEngineState) -> Result<(), String> {
    let root = kokoro_root(app)?;
    let runtime = root.join("venv");
    fs::create_dir_all(&root)
        .map_err(|error| format!("Could not create the Warm Friendly voice folder: {error}"))?;

    let python = kokoro_python_path(app)?;
    if !python.exists() {
        let (program, prefix) = find_python_312()?;
        let mut command = Command::new(program);
        command.args(prefix).arg("-m").arg("venv").arg(&runtime);
        run_process(&mut command, "Creating the local Kokoro Python environment")?;
    }

    let mut pip = Command::new(&python);
    pip.args([
        "-m",
        "pip",
        "install",
        "--upgrade",
        KOKORO_PACKAGE,
        "soundfile>=0.13,<0.14",
    ]);
    run_process(&mut pip, "Installing the local Warm Friendly voice runtime")?;

    let installer_path = root.join("install_kokoro.py");
    fs::write(&installer_path, KOKORO_INSTALLER_SOURCE)
        .map_err(|error| format!("Could not prepare the voice-model installer: {error}"))?;
    let mut installer = Command::new(&python);
    installer.arg(installer_path).arg(&root);
    run_process(&mut installer, "Downloading the Warm Friendly voice model")?;

    let mut worker = state
        .kokoro_worker
        .lock()
        .map_err(|_| "The local voice engine is unavailable because its state lock failed.".to_string())?;
    worker.take();
    ensure_kokoro_worker(app, &mut worker)?;
    Ok(())
}

fn ensure_worker<'a>(
    app: &AppHandle,
    worker: &'a mut Option<VoiceWorker>,
) -> Result<&'a mut VoiceWorker, String> {
    let running_check = match worker.as_mut() {
        Some(current) => current
            .child
            .try_wait()
            .map(|status| status.is_none())
            .map_err(|error| format!("Could not check the local voice engine: {error}")),
        None => Ok(false),
    };
    let is_running = running_check?;
    if is_running {
        return worker
            .as_mut()
            .ok_or_else(|| "The local voice engine did not start.".to_string());
    }
    worker.take();

    let root = voice_data_dir(app)?;
    if !root.join(MODEL_LICENSE_FILE).exists() {
        return Err(
            "Accept the XTTS model license in Voice & Speech settings before installing the voice engine."
                .to_string(),
        );
    }
    let python = python_path(app)?;
    if !python.exists() {
        return Err("The local XTTS voice engine is not installed yet. Install it in Voice & Speech settings.".to_string());
    }

    let worker_path = root.join("xtts_worker.py");
    fs::write(&worker_path, WORKER_SOURCE)
        .map_err(|error| format!("Could not prepare the local voice worker: {error}"))?;
    let cache_dir = root.join("model-cache");
    fs::create_dir_all(&cache_dir)
        .map_err(|error| format!("Could not create the local model cache: {error}"))?;

    let mut child_command = Command::new(python);
    child_command
        .arg(worker_path)
        .env("COQUI_TOS_AGREED", "1")
        .env("TTS_HOME", &cache_dir)
        .env("HF_HOME", cache_dir.join("huggingface"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    hide_console_window(&mut child_command);
    let mut child = child_command
        .spawn()
        .map_err(|error| format!("Could not start the local XTTS engine: {error}"))?;
    let stdin = child.stdin.take().ok_or_else(|| {
        let _ = child.kill();
        "Could not open the local voice-engine input.".to_string()
    })?;
    let stdout = child.stdout.take().ok_or_else(|| {
        let _ = child.kill();
        "Could not open the local voice-engine output.".to_string()
    })?;
    let mut stdout = BufReader::new(stdout);
    let ready = read_worker_response(&mut stdout)?;
    if ready.get("ok").and_then(Value::as_bool) != Some(true) {
        let _ = child.kill();
        let detail = ready
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("The XTTS model could not start.");
        return Err(format!("Local XTTS initialization failed: {detail}"));
    }

    *worker = Some(VoiceWorker {
        child,
        stdin,
        stdout,
    });
    worker
        .as_mut()
        .ok_or_else(|| "The local voice engine did not start.".to_string())
}

fn ensure_kokoro_worker<'a>(
    app: &AppHandle,
    worker: &'a mut Option<KokoroWorker>,
) -> Result<&'a mut KokoroWorker, String> {
    let running_check = match worker.as_mut() {
        Some(current) => current
            .child
            .try_wait()
            .map(|status| status.is_none())
            .map_err(|error| format!("Could not check the Warm Friendly voice engine: {error}")),
        None => Ok(false),
    };
    if running_check? {
        return worker
            .as_mut()
            .ok_or_else(|| "The Warm Friendly voice engine did not start.".to_string());
    }
    worker.take();

    let root = kokoro_root(app)?;
    let model_path = root.join(KOKORO_MODEL_FILE);
    let voices_path = root.join(KOKORO_VOICE_FILE);
    if !model_path.is_file() || !voices_path.is_file() {
        return Err(
            "The Warm Friendly voice is not installed yet. Install it in Voice & Speech settings."
                .to_string(),
        );
    }
    let python = kokoro_python_path(app)?;
    if !python.is_file() {
        return Err(
            "The Warm Friendly voice runtime is not installed yet. Install it in Voice & Speech settings."
                .to_string(),
        );
    }

    let worker_path = root.join("kokoro_worker.py");
    fs::write(&worker_path, KOKORO_WORKER_SOURCE)
        .map_err(|error| format!("Could not prepare the Warm Friendly voice worker: {error}"))?;
    let mut child_command = Command::new(python);
    child_command
        .arg(worker_path)
        .arg(model_path)
        .arg(voices_path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    hide_console_window(&mut child_command);
    let mut child = child_command
        .spawn()
        .map_err(|error| format!("Could not start the Warm Friendly voice engine: {error}"))?;
    let stdin = child.stdin.take().ok_or_else(|| {
        let _ = child.kill();
        "Could not open the Warm Friendly voice-engine input.".to_string()
    })?;
    let stdout = child.stdout.take().ok_or_else(|| {
        let _ = child.kill();
        "Could not open the Warm Friendly voice-engine output.".to_string()
    })?;
    let mut stdout = BufReader::new(stdout);
    let ready = read_worker_response(&mut stdout)?;
    if ready.get("ok").and_then(Value::as_bool) != Some(true) {
        let _ = child.kill();
        let detail = ready
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("The voice model could not start.");
        return Err(format!("Warm Friendly voice initialization failed: {detail}"));
    }

    *worker = Some(KokoroWorker {
        child,
        stdin,
        stdout,
    });
    worker
        .as_mut()
        .ok_or_else(|| "The Warm Friendly voice engine did not start.".to_string())
}

fn read_worker_response(reader: &mut impl BufRead) -> Result<Value, String> {
    let mut line = String::new();
    reader
        .read_line(&mut line)
        .map_err(|error| format!("Could not read the local voice-engine response: {error}"))?;
    if line.is_empty() {
        return Err("The local voice engine stopped before responding.".to_string());
    }
    serde_json::from_str(&line)
        .map_err(|error| format!("The local voice engine returned an invalid response: {error}"))
}

fn profile_sample_path(app: &AppHandle, profile_id: &str) -> Result<PathBuf, String> {
    validate_profile_id(profile_id)?;
    let directory = voice_data_dir(app)?.join("profiles");
    for extension in PROFILE_EXTENSIONS {
        let path = directory.join(format!("{profile_id}.{extension}"));
        if path.is_file() {
            return Ok(path);
        }
    }
    Err("That custom voice sample is missing. Remove and add the voice again.".to_string())
}

#[tauri::command]
pub async fn custom_voice_engine_status(app: AppHandle) -> Result<VoiceEngineStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let python = python_path(&app)?;
        if !python.is_file() {
            return Ok(VoiceEngineStatus { installed: false });
        }
        let mut command = Command::new(python);
        command.args(["-m", "pip", "show", "coqui-tts"]);
        hide_console_window(&mut command);
        let output = command
            .output()
            .map_err(|error| format!("Could not check the local voice engine: {error}"))?;
        Ok(VoiceEngineStatus {
            installed: output.status.success(),
        })
    })
    .await
    .map_err(|error| format!("Could not check the local voice engine: {error}"))?
}

#[tauri::command]
pub async fn kokoro_voice_engine_status(app: AppHandle) -> Result<VoiceEngineStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = kokoro_root(&app)?;
        let python = kokoro_python_path(&app)?;
        if !python.is_file()
            || !root.join(KOKORO_MODEL_FILE).is_file()
            || !root.join(KOKORO_VOICE_FILE).is_file()
        {
            return Ok(VoiceEngineStatus { installed: false });
        }
        let mut command = Command::new(python);
        command.args(["-m", "pip", "show", "kokoro-onnx"]);
        hide_console_window(&mut command);
        let output = command
            .output()
            .map_err(|error| format!("Could not check the Warm Friendly voice: {error}"))?;
        Ok(VoiceEngineStatus {
            installed: output.status.success(),
        })
    })
    .await
    .map_err(|error| format!("Could not check the Warm Friendly voice: {error}"))?
}

#[tauri::command]
pub async fn install_custom_voice_engine(
    app: AppHandle,
    state: State<'_, VoiceEngineState>,
    license_accepted: bool,
) -> Result<(), String> {
    if !license_accepted {
        return Err(
            "Accept the XTTS model license before installing the local voice engine.".to_string(),
        );
    }
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || run_python_setup(&app, &state))
        .await
        .map_err(|error| format!("Local voice-engine installation failed: {error}"))?
}

#[tauri::command]
pub async fn install_kokoro_voice_engine(
    app: AppHandle,
    state: State<'_, VoiceEngineState>,
) -> Result<(), String> {
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || run_kokoro_setup(&app, &state))
        .await
        .map_err(|error| format!("Warm Friendly voice installation failed: {error}"))?
}

#[tauri::command]
pub async fn warmup_kokoro_voice_engine(
    app: AppHandle,
    state: State<'_, VoiceEngineState>,
) -> Result<(), String> {
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut worker = state
            .kokoro_worker
            .lock()
            .map_err(|_| "The Warm Friendly voice is unavailable because its state lock failed.".to_string())?;
        ensure_kokoro_worker(&app, &mut worker).map(|_| ())
    })
    .await
    .map_err(|error| format!("Warm Friendly voice startup failed: {error}"))?
}

#[tauri::command]
pub fn save_custom_voice_sample(
    app: AppHandle,
    profile_id: String,
    extension: String,
    bytes: Vec<u8>,
) -> Result<(), String> {
    validate_profile_id(&profile_id)?;
    let extension = extension.to_ascii_lowercase();
    if !PROFILE_EXTENSIONS.contains(&extension.as_str()) {
        return Err("Use a WAV, MP3, M4A, OGG, or FLAC audio sample.".to_string());
    }
    if bytes.is_empty() || bytes.len() > MAX_REFERENCE_BYTES {
        return Err("Voice samples must be between 1 byte and 10 MB.".to_string());
    }

    let directory = voice_data_dir(&app)?.join("profiles");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Could not create the custom voice folder: {error}"))?;
    fs::write(directory.join(format!("{profile_id}.{extension}")), bytes)
        .map_err(|error| format!("Could not save the custom voice sample: {error}"))
}

#[tauri::command]
pub fn delete_custom_voice_sample(app: AppHandle, profile_id: String) -> Result<(), String> {
    validate_profile_id(&profile_id)?;
    let directory = voice_data_dir(&app)?.join("profiles");
    for extension in PROFILE_EXTENSIONS {
        let path = directory.join(format!("{profile_id}.{extension}"));
        if path.exists() {
            fs::remove_file(path)
                .map_err(|error| format!("Could not remove the custom voice sample: {error}"))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn synthesize_custom_voice(
    app: AppHandle,
    state: State<'_, VoiceEngineState>,
    profile_id: String,
    text: String,
    speed: f32,
) -> Result<Vec<u8>, String> {
    if text.trim().is_empty() || text.chars().count() > 5000 {
        return Err("Speech text must contain between 1 and 5,000 characters.".to_string());
    }
    if !speed.is_finite() || !(0.5..=2.0).contains(&speed) {
        return Err("Speech speed must be between 0.5x and 2x.".to_string());
    }
    let sample_path = profile_sample_path(&app, &profile_id)?;
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut worker_state = state
            .worker
            .lock()
            .map_err(|_| "The voice engine is unavailable because its state lock failed.".to_string())?;
        let worker = ensure_worker(&app, &mut worker_state)?;
        let output_path = voice_data_dir(&app)?.join(format!(
            "speech-{}.wav",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_err(|error| format!("System clock error: {error}"))?
                .as_nanos()
        ));
        let request = json!({
            "text": text,
            "speaker_wav": sample_path,
            "output_path": output_path,
            "language": "en",
            "speed": speed,
        });
        serde_json::to_writer(&mut worker.stdin, &request)
            .map_err(|error| format!("Could not send text to the local voice engine: {error}"))?;
        worker
            .stdin
            .write_all(b"\n")
            .map_err(|error| format!("Could not send text to the local voice engine: {error}"))?;
        worker
            .stdin
            .flush()
            .map_err(|error| format!("Could not send text to the local voice engine: {error}"))?;
        let response = match read_worker_response(&mut worker.stdout) {
            Ok(response) => response,
            Err(error) => {
                let _ = fs::remove_file(&output_path);
                return Err(error);
            }
        };
        if response.get("ok").and_then(Value::as_bool) != Some(true) {
            let detail = response
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("Speech generation failed.");
            let _ = fs::remove_file(&output_path);
            return Err(format!("Local XTTS synthesis failed: {detail}"));
        }
        let audio = fs::read(&output_path)
            .map_err(|error| format!("Could not read synthesized speech: {error}"));
        let _ = fs::remove_file(output_path);
        audio
    })
    .await
    .map_err(|error| format!("Local speech synthesis failed: {error}"))?
}

#[tauri::command]
pub async fn synthesize_kokoro_voice(
    app: AppHandle,
    state: State<'_, VoiceEngineState>,
    text: String,
    speed: f32,
) -> Result<Vec<u8>, String> {
    if text.trim().is_empty() || text.chars().count() > 5000 {
        return Err("Speech text must contain between 1 and 5,000 characters.".to_string());
    }
    if !speed.is_finite() || !(0.5..=2.0).contains(&speed) {
        return Err("Speech speed must be between 0.5x and 2.0x.".to_string());
    }

    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut worker_state = state
            .kokoro_worker
            .lock()
            .map_err(|_| "The Warm Friendly voice is unavailable because its state lock failed.".to_string())?;
        let worker = ensure_kokoro_worker(&app, &mut worker_state)?;
        let output_path = kokoro_root(&app)?.join(format!(
            "speech-{}.wav",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_err(|error| format!("System clock error: {error}"))?
                .as_nanos()
        ));
        let request = json!({
            "text": text,
            "output_path": output_path,
            "speed": speed,
        });
        serde_json::to_writer(&mut worker.stdin, &request)
            .map_err(|error| format!("Could not send text to the Warm Friendly voice: {error}"))?;
        worker
            .stdin
            .write_all(b"\n")
            .map_err(|error| format!("Could not send text to the Warm Friendly voice: {error}"))?;
        worker
            .stdin
            .flush()
            .map_err(|error| format!("Could not send text to the Warm Friendly voice: {error}"))?;
        let response = match read_worker_response(&mut worker.stdout) {
            Ok(response) => response,
            Err(error) => {
                let _ = fs::remove_file(&output_path);
                return Err(error);
            }
        };
        if response.get("ok").and_then(Value::as_bool) != Some(true) {
            let detail = response
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("Speech generation failed.");
            let _ = fs::remove_file(&output_path);
            return Err(format!("Warm Friendly voice synthesis failed: {detail}"));
        }
        let audio = fs::read(&output_path)
            .map_err(|error| format!("Could not read the generated voice audio: {error}"));
        let _ = fs::remove_file(output_path);
        audio
    })
    .await
    .map_err(|error| format!("Warm Friendly voice synthesis failed: {error}"))?
}

