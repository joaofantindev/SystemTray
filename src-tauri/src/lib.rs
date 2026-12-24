use serde::{Deserialize, Serialize};
use std::net::{TcpStream, ToSocketAddrs};
use std::process::Command;
use std::time::Duration;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager,
};

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct NetworkSnapshot {
    pub interface_name: String,
    pub local_ip: String,
    pub gateway: String,
    pub dns: Vec<String>,
    pub public_ip: String,
    pub connection_state: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredDevice {
    pub ip: String,
    pub mac: String,
    pub name: String,
    pub vendor: String,
    pub note: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PortCheckResult {
    pub port: u16,
    pub label: String,
    pub state: String,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ApplyProfileInput {
    pub name: String,
    pub profile_type: String, // "dhcp" | "static"
    pub interface_name: Option<String>,
    pub ip: Option<String>,
    pub mask: Option<String>,
    pub gateway: Option<String>,
    pub dns: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CommandOutcome {
    pub ok: bool,
    pub message: String,
}

fn run_cmd(program: &str, args: &[&str]) -> Option<String> {
    let output = Command::new(program).args(args).output().ok()?;
    if !output.status.success() {
        // some commands (like nmcli) still print useful info on stdout; prefer stdout but fall back
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        if !stdout.is_empty() {
            return Some(stdout);
        }
        if !stderr.is_empty() {
            return Some(stderr);
        }
        return None;
    }
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if stdout.is_empty() {
        None
    } else {
        Some(stdout)
    }
}

fn default_interface() -> String {
    // `ip route show default` -> "default via 192.168.1.1 dev wlan0 proto dhcp ..."
    if let Some(out) = run_cmd("ip", &["route", "show", "default"]) {
        for line in out.lines() {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if let Some(pos) = parts.iter().position(|&p| p == "dev") {
                if let Some(dev) = parts.get(pos + 1) {
                    return (*dev).to_string();
                }
            }
        }
    }
    // fallback: first non-lo interface name from `ip -o link show`
    if let Some(out) = run_cmd("ip", &["-o", "link", "show", "up"]) {
        for line in out.lines() {
            // "2: wlan0: <...>"
            if let Some(colon) = line.find(':') {
                let rest = &line[colon + 1..];
                if let Some(name) = rest.split(':').next() {
                    let name = name.trim();
                    if name != "lo" && !name.is_empty() {
                        return name.to_string();
                    }
                }
            }
        }
    }
    "unknown".to_string()
}

fn local_ip_for(interface: &str) -> String {
    if interface == "unknown" {
        return "".to_string();
    }
    if let Some(out) = run_cmd("ip", &["-4", "-o", "addr", "show", "dev", interface]) {
        // "3: wlan0    inet 192.168.1.12/24 brd ..."
        for line in out.lines() {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if let Some(pos) = parts.iter().position(|&p| p == "inet") {
                if let Some(addr) = parts.get(pos + 1) {
                    return addr.split('/').next().unwrap_or(addr).to_string();
                }
            }
        }
    }
    "".to_string()
}

fn default_gateway() -> String {
    if let Some(out) = run_cmd("ip", &["route", "show", "default"]) {
        for line in out.lines() {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if let Some(pos) = parts.iter().position(|&p| p == "via") {
                if let Some(gw) = parts.get(pos + 1) {
                    return (*gw).to_string();
                }
            }
        }
    }
    "".to_string()
}

fn dns_servers() -> Vec<String> {
    // Try resolvectl first (systemd-resolved), then /etc/resolv.conf via `getent` isn't right; read file.
    if let Some(out) = run_cmd("sh", &["-c", "grep -E '^nameserver' /etc/resolv.conf | awk '{print $2}' | head -n 4"]) {
        let list: Vec<String> = out
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect();
        if !list.is_empty() {
            return list;
        }
    }
    vec![]
}

fn public_ip() -> String {
    // Short timeout via curl
    if let Some(out) = run_cmd("curl", &["-4", "-s", "--max-time", "2", "https://api.ipify.org"]) {
        let ip = out.trim().to_string();
        if !ip.is_empty() && ip.len() < 64 {
            return ip;
        }
    }
    "".to_string()
}

fn connection_state() -> String {
    if let Some(out) = run_cmd("nmcli", &["-t", "-f", "STATE", "general"]) {
        let s = out.trim().to_lowercase();
        if s.contains("connected") {
            return "conectado".to_string();
        }
        if s.contains("disconnected") {
            return "desconectado".to_string();
        }
        return s;
    }
    "desconhecido".to_string()
}

#[tauri::command]
fn get_network_snapshot() -> NetworkSnapshot {
    let interface_name = default_interface();
    let local_ip = local_ip_for(&interface_name);
    let gateway = default_gateway();
    let dns = dns_servers();
    let public_ip = public_ip();
    let connection_state = connection_state();
    NetworkSnapshot {
        interface_name,
        local_ip,
        gateway,
        dns,
        public_ip,
        connection_state,
    }
}

#[tauri::command]
fn measure_latency(host: Option<String>) -> Result<f64, String> {
    let target = host.unwrap_or_else(|| "1.1.1.1".to_string());
    // Linux ping: -c 1 -W 2
    let output = Command::new("ping")
        .args(["-c", "1", "-W", "2", &target])
        .output()
        .map_err(|e| format!("Falha ao executar ping: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    // look for "time=XX.X ms"
    for part in stdout.split_whitespace() {
        if let Some(val) = part.strip_prefix("time=") {
            if let Ok(ms) = val.parse::<f64>() {
                return Ok(ms);
            }
        }
        // sometimes "time<1" etc; handle "time=12.3"
    }
    // fallback: parse "time=X ms" with two-token pattern
    if let Some(pos) = stdout.find("time=") {
        let rest = &stdout[pos + 5..];
        let num: String = rest.chars().take_while(|c| c.is_ascii_digit() || *c == '.').collect();
        if let Ok(ms) = num.parse::<f64>() {
            return Ok(ms);
        }
    }
    Err("Não foi possível medir a latência.".to_string())
}

fn nmcli_connection_for_device(device: &str) -> Option<String> {
    // nmcli -t -f NAME,DEVICE connection show --active
    let out = run_cmd("nmcli", &["-t", "-f", "NAME,DEVICE", "connection", "show", "--active"])?;
    for line in out.lines() {
        // NAME:DEVICE (but NAME may contain ':', so split from right)
        if let Some(idx) = line.rfind(':') {
            let (name, dev) = line.split_at(idx);
            let dev = dev.trim_start_matches(':');
            if dev == device {
                return Some(name.to_string());
            }
        }
    }
    // fallback: any active connection
    let out2 = run_cmd("nmcli", &["-t", "-f", "NAME", "connection", "show", "--active"])?;
    out2.lines().next().map(|s| s.to_string())
}

#[tauri::command]
fn apply_profile(input: ApplyProfileInput) -> CommandOutcome {
    let interface = input.interface_name.clone().unwrap_or_else(default_interface);
    let Some(con_name) = nmcli_connection_for_device(&interface) else {
        return CommandOutcome {
            ok: false,
            message: format!("Nenhuma conexão ativa encontrada para a interface '{}'.", interface),
        };
    };

    if input.profile_type == "dhcp" {
        // Set ipv4 to auto, clear manual addresses/gateway/dns
        let r1 = Command::new("nmcli")
            .args(["connection", "modify", &con_name, "ipv4.method", "auto", "ipv4.addresses", "", "ipv4.gateway", "", "ipv4.dns", ""])
            .output();
        match r1 {
            Ok(out) if out.status.success() => {
                // apply dns if provided (dhcp + custom dns)
                if let Some(dns) = &input.dns {
                    if !dns.is_empty() {
                        let dns_str = dns.join(" ");
                        let _ = Command::new("nmcli")
                            .args(["connection", "modify", &con_name, "ipv4.dns", &dns_str, "ipv4.ignore-auto-dns", "yes"])
                            .output();
                    } else {
                        let _ = Command::new("nmcli")
                            .args(["connection", "modify", &con_name, "ipv4.ignore-auto-dns", "no"])
                            .output();
                    }
                } else {
                    let _ = Command::new("nmcli")
                        .args(["connection", "modify", &con_name, "ipv4.ignore-auto-dns", "no"])
                        .output();
                }
                let _ = Command::new("nmcli").args(["connection", "up", &con_name]).output();
                CommandOutcome {
                    ok: true,
                    message: format!("Perfil '{}' aplicado (DHCP) em '{}'.", input.name, con_name),
                }
            }
            Ok(out) => {
                let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                CommandOutcome { ok: false, message: format!("Falha ao aplicar DHCP: {}", err) }
            }
            Err(e) => CommandOutcome { ok: false, message: format!("Erro ao executar nmcli: {e}") },
        }
    } else {
        // static
        let ip = input.ip.unwrap_or_default();
        let mask = input.mask.unwrap_or_else(|| "24".to_string());
        let gateway = input.gateway.unwrap_or_default();
        if ip.is_empty() || gateway.is_empty() {
            return CommandOutcome {
                ok: false,
                message: "Perfil estático requer IP e gateway.".to_string(),
            };
        }
        let prefix = mask_to_prefix(&mask);
        let address = format!("{}/{}", ip, prefix);
        let dns_str = input.dns.clone().unwrap_or_default().join(" ");
        let mut args: Vec<String> = vec![
            "connection".into(), "modify".into(), con_name.clone(),
            "ipv4.method".into(), "manual".into(),
            "ipv4.addresses".into(), address,
            "ipv4.gateway".into(), gateway,
        ];
        if !dns_str.is_empty() {
            args.push("ipv4.dns".into());
            args.push(dns_str);
        }
        let args_ref: Vec<&str> = args.iter().map(|s| s.as_str()).collect();
        let r = Command::new("nmcli").args(&args_ref).output();
        match r {
            Ok(out) if out.status.success() => {
                let _ = Command::new("nmcli").args(["connection", "up", &con_name]).output();
                CommandOutcome {
                    ok: true,
                    message: format!("Perfil '{}' (estático) aplicado em '{}'.", input.name, con_name),
                }
            }
            Ok(out) => {
                let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                CommandOutcome { ok: false, message: format!("Falha ao aplicar perfil estático: {}", err) }
            }
            Err(e) => CommandOutcome { ok: false, message: format!("Erro ao executar nmcli: {e}") },
        }
    }
}

fn mask_to_prefix(mask: &str) -> String {
    // If it's already a number like "24", return it
    if mask.parse::<u8>().is_ok() {
        return mask.to_string();
    }
    // Convert dotted mask to prefix length
    let parts: Vec<u8> = mask.split('.').filter_map(|p| p.parse::<u8>().ok()).collect();
    if parts.len() != 4 {
        return "24".to_string();
    }
    let mut count: u32 = 0;
    for p in parts {
        count += p.count_ones();
    }
    count.to_string()
}

fn parse_arp_line(line: &str) -> Option<DiscoveredDevice> {
    // `ip neigh show` format:
    // 192.168.1.1 dev wlan0 lladdr a4:3e:51:9b:20:11 REACHABLE
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.is_empty() {
        return None;
    }
    let ip = parts[0].to_string();
    if ip.contains(':') {
        // skip ipv6 for the simple view
        return None;
    }
    let mac = if let Some(pos) = parts.iter().position(|&p| p == "lladdr") {
        parts.get(pos + 1).unwrap_or(&"").to_uppercase()
    } else {
        return None; // incomplete entry
    };
    let state = parts.last().unwrap_or(&"").to_string();
    let note = match state.as_str() {
        "REACHABLE" => "ativo".to_string(),
        "STALE" => "visto recentemente".to_string(),
        "DELAY" | "PROBE" => "verificando".to_string(),
        "PERMANENT" => "estático".to_string(),
        _ => state.to_lowercase(),
    };
    Some(DiscoveredDevice {
        ip,
        mac,
        name: "".to_string(),
        vendor: "".to_string(),
        note,
    })
}

#[tauri::command]
fn scan_network() -> Vec<DiscoveredDevice> {
    // Warm up neighbor table with a quick ping sweep of common gateway? (best-effort, non-blocking feel)
    // We'll just read the current neighbor table; it's fast and doesn't require root.
    let mut devices: Vec<DiscoveredDevice> = Vec::new();

    if let Some(out) = run_cmd("ip", &["neigh", "show"]) {
        for line in out.lines() {
            if let Some(dev) = parse_arp_line(line) {
                // skip broadcast-ish incomplete
                devices.push(dev);
            }
        }
    }

    // Try to resolve hostnames (best effort)
    for d in devices.iter_mut() {
        if let Some(name) = run_cmd("getent", &["hosts", &d.ip]) {
            // "192.168.1.1 router.local"
            let parts: Vec<&str> = name.split_whitespace().collect();
            if let Some(host) = parts.get(1) {
                let host = host.trim_end_matches('.').to_string();
                if host != d.ip {
                    d.name = host;
                }
            }
        }
        if d.name.is_empty() {
            d.name = if d.note == "ativo" { "Dispositivo".to_string() } else { "Dispositivo (inativo)".to_string() };
        }
        // Vendor unknown without OUI db; keep empty or generic
        if d.vendor.is_empty() {
            d.vendor = "—".to_string();
        }
    }

    // sort by IP last octet when possible
    devices.sort_by(|a, b| {
        let aa = a.ip.split('.').last().and_then(|x| x.parse::<u16>().ok()).unwrap_or(9999);
        let bb = b.ip.split('.').last().and_then(|x| x.parse::<u16>().ok()).unwrap_or(9999);
        aa.cmp(&bb)
    });

    devices
}

#[tauri::command]
fn check_ports(host: Option<String>, ports: Option<Vec<u16>>) -> Vec<PortCheckResult> {
    let target = host.unwrap_or_else(|| "127.0.0.1".to_string());
    let list: Vec<(u16, &str)> = if let Some(p) = ports {
        p.into_iter().map(|port| (port, port_label(port))).collect()
    } else {
        vec![
            (22, "SSH"),
            (80, "HTTP"),
            (443, "HTTPS"),
            (5432, "Postgres"),
            (3000, "Dev"),
            (8080, "Alt HTTP"),
        ]
    };

    let mut results = Vec::new();
    for (port, label) in list {
        let addr = format!("{}:{}", target, port);
        let state = if let Ok(mut addrs) = addr.to_socket_addrs() {
            if let Some(sock) = addrs.next() {
                match TcpStream::connect_timeout(&sock, Duration::from_millis(350)) {
                    Ok(_) => "open",
                    Err(_) => "closed",
                }
            } else {
                "closed"
            }
        } else {
            "closed"
        };
        results.push(PortCheckResult {
            port,
            label: label.to_string(),
            state: state.to_string(),
        });
    }
    results
}

fn port_label(port: u16) -> &'static str {
    match port {
        22 => "SSH",
        53 => "DNS",
        80 => "HTTP",
        443 => "HTTPS",
        3000 => "Dev",
        3306 => "MySQL",
        5432 => "Postgres",
        6379 => "Redis",
        8080 => "Alt HTTP",
        8443 => "HTTPS Alt",
        _ => "Porta",
    }
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Abrir painel", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;

            let mut builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Rede.tray — Gerenciador de Rede")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                builder = builder.icon(icon.clone());
            }

            let _tray = builder.build(app)?;
            // Keep tray alive by storing in app state is not necessary when returned? builder.build registers it.
            // but to be safe we can leak/forget is not needed; TrayIcon is kept by app.
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_network_snapshot,
            measure_latency,
            apply_profile,
            scan_network,
            check_ports
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
