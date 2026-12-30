use std::{env, fs, path::PathBuf, process::{Command, Stdio}, thread, time::{Duration, Instant}};

// An external Gecko rendering probe, NOT a desktop embedding implementation.
fn run() -> Result<(), Box<dyn std::error::Error>> {
    let binary = PathBuf::from(env::var_os("VOID_GECKO_BINARY").ok_or("Set VOID_GECKO_BINARY to a trusted Firefox/VOID Gecko executable")?).canonicalize()?;
    if !binary.is_file() { return Err("Engine is not a file".into()); }
    let root = PathBuf::from(env::var_os("VOID_PROBE_ROOT").ok_or("Set VOID_PROBE_ROOT to a NEW directory outside user profiles")?);
    fs::create_dir(&root)?; // Refuse to reuse or overwrite any existing directory.
    let root = root.canonicalize()?;
    // Gecko command-line paths do not accept Rust's Windows verbatim prefix.
    #[cfg(windows)]
    let root = PathBuf::from(root.to_string_lossy().trim_start_matches(r"\\?\"));
    let profile = root.join("profile");
    fs::create_dir(&profile)?;
    // Local fixture exercises layout, JavaScript and DOM without sending user data.
    let fixture = root.join("fixture.html");
    fs::write(&fixture, "<!doctype html><meta charset=utf-8><title>VOID Gecko probe</title><style>body{background:#102030;color:white;font:32px sans-serif}</style><h1 id=result>JavaScript failed</h1><script>document.getElementById('result').textContent='VOID Gecko: '+(6*7)</script>")?;
    let output = root.join("gecko.png");
    let mut child = Command::new(&binary)
        .arg("--headless").arg("--no-remote").arg("--profile").arg(&profile)
        .arg("--window-size").arg("800,600").arg("--screenshot").arg(&output)
        .arg(format!("file:///{}", fixture.to_string_lossy().replace('\\', "/")))
        .stdin(Stdio::null()).stdout(Stdio::null())
        .stderr(Stdio::from(fs::File::create(root.join("engine-stderr.log"))?)).spawn()?;
    let start = Instant::now();
    loop {
        if let Some(status) = child.try_wait()? {
            if !status.success() { return Err(format!("Gecko exited with {status}").into()); }
            break;
        }
        if start.elapsed() > Duration::from_secs(60) {
            let _ = child.kill(); let _ = child.wait();
            return Err("Gecko probe timed out".into());
        }
        thread::sleep(Duration::from_millis(100));
    }
    let bytes = fs::read(&output)?;
    if bytes.len() < 24 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" { return Err("Missing or invalid PNG".into()); }
    let width = u32::from_be_bytes(bytes[16..20].try_into()?);
    let height = u32::from_be_bytes(bytes[20..24].try_into()?);
    if (width, height) != (800, 600) { return Err("Unexpected screenshot dimensions".into()); }
    println!("External engine probe succeeded: {} ({} bytes). Inspect the image for VOID Gecko: 42.", output.display(), bytes.len());
    println!("This does not prove embedding, native UI, extension support or a production VOID build.");
    Ok(())
}
fn main() {
    if let Err(error) = run() {
        eprintln!("Gecko probe failed: {error}");
        std::process::exit(1);
    }
}
