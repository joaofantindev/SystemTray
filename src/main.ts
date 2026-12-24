import "./style.css";
import "./app.css";
import {
  applyProfile as apiApplyProfile,
  checkPorts as apiCheckPorts,
  getNetworkSnapshot,
  isDesktop,
  measureLatency,
  scanNetwork as apiScanNetwork,
  type DiscoveredDevice,
  type PortCheckResult,
} from "./api";

type ProfileType = "dhcp" | "static";

interface NetworkProfile {
  id: string;
  name: string;
  description: string;
  type: ProfileType;
  ip?: string;
  mask?: string;
  gateway?: string;
  dns: string[];
  color: "sage" | "peach" | "lilac" | "butter";
  active?: boolean;
}

const profiles: NetworkProfile[] = [
  {
    id: "home",
    name: "Casa (DHCP)",
    description: "Rede doméstica automática",
    type: "dhcp",
    dns: ["1.1.1.1", "8.8.8.8"],
    color: "sage",
    active: true,
  },
  {
    id: "lab",
    name: "Lab Estático",
    description: "Bancada de equipamentos",
    type: "static",
    ip: "192.168.10.50",
    mask: "255.255.255.0",
    gateway: "192.168.10.1",
    dns: ["192.168.10.1"],
    color: "peach",
  },
  {
    id: "work",
    name: "Escritório",
    description: "DNS corporativo + gateway local",
    type: "static",
    ip: "10.0.0.42",
    mask: "255.255.255.0",
    gateway: "10.0.0.1",
    dns: ["10.0.0.2", "10.0.0.3"],
    color: "lilac",
  },
  {
    id: "public",
    name: "DNS Público",
    description: "DHCP com DNS seguro",
    type: "dhcp",
    dns: ["9.9.9.9", "149.112.112.112"],
    color: "butter",
  },
];

const defaultPorts: PortCheckResult[] = [
  { port: 22, label: "SSH", state: "closed" },
  { port: 80, label: "HTTP", state: "closed" },
  { port: 443, label: "HTTPS", state: "closed" },
  { port: 5432, label: "Postgres", state: "closed" },
  { port: 3000, label: "Dev", state: "closed" },
  { port: 8080, label: "Alt HTTP", state: "closed" },
];

const state = {
  profiles: profiles.map((p) => ({ ...p })),
  selectedProfileId: "home",
  latency: [18, 22, 19, 24, 21, 28, 20] as number[],
  latencyRunning: true,
  latencyError: "" as string,
  publicIp: "—",
  localIp: "—",
  interfaceName: "detectando...",
  gateway: "—",
  dns: [] as string[],
  connectionState: "conectado",
  devices: [] as DiscoveredDevice[],
  devicesLoaded: false,
  scanning: false,
  ports: defaultPorts.map((p) => ({ ...p })),
  portsLoaded: false,
  lastDiagnostic: "nenhum teste ainda",
  busyApply: false,
  desktop: isDesktop(),
};

function activeProfile(): NetworkProfile {
  return state.profiles.find((p) => p.active) || state.profiles[0];
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function icon(name: string): string {
  const icons: Record<string, string> = {
    wifi: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><path d="M12 20h.01"/></svg>`,
    globe: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
    shield: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
    activity: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`,
    scan: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/></svg>`,
    port: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/><path d="M8 8h.01M8 18h.01"/></svg>`,
    clock: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>`,
    check: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m20 6-11 11-5-5"/></svg>`,
    arrow: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
    refresh: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
  };
  return icons[name] || "";
}

function renderLatencyChart(values: number[]): string {
  const w = 520;
  const h = 160;
  const padX = 18;
  const padY = 20;
  const safe = values.length ? values : [0];
  const max = Math.max(...safe, 40);
  const min = Math.min(...safe, 0);
  const range = Math.max(max - min, 1);
  const points = safe.map((v, i) => {
    const x = padX + (i * (w - padX * 2)) / Math.max(safe.length - 1, 1);
    const y = h - padY - ((v - min) / range) * (h - padY * 2);
    return { x, y, v };
  });
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L ${points[points.length - 1].x.toFixed(1)} ${(h - padY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(h - padY).toFixed(1)} Z`;
  const dots = points
    .map(
      (p) =>
        `<g><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#FBF7F1" stroke="#7FAF95" stroke-width="2"/>
        <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="10" fill="#8A857E" font-family="DM Sans, sans-serif">${Math.round(p.v)}</text></g>`
    )
    .join("");
  const grid = [0, 1, 2, 3]
    .map((i) => {
      const y = padY + (i * (h - padY * 2)) / 3;
      return `<line x1="${padX}" y1="${y.toFixed(1)}" x2="${w - padX}" y2="${y.toFixed(1)}" stroke="#EBE2D7" stroke-dasharray="4 4"/>`;
    })
    .join("");
  return `
    <svg class="latency-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="Gráfico de latência">
      <defs>
        <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#A9CBB7" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#A9CBB7" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${grid}
      <path d="${area}" fill="url(#latencyFill)"></path>
      <path d="${line}" fill="none" stroke="#7FAF95" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></path>
      ${dots}
    </svg>
  `;
}

function renderProfileCard(p: NetworkProfile): string {
  const isActive = !!p.active;
  const isSelected = state.selectedProfileId === p.id;
  return `
    <button class="profile-card tone-${p.color} ${isActive ? "is-active" : ""} ${isSelected ? "is-selected" : ""}" data-profile-id="${p.id}" aria-pressed="${isSelected}">
      <div class="profile-card-top">
        <span class="profile-badge">${p.type === "dhcp" ? "DHCP" : "Estático"}</span>
        ${isActive ? `<span class="profile-active-pill">${icon("check")} ativo</span>` : `<span class="profile-idle-pill">perfil</span>`}
      </div>
      <h3 class="profile-name">${esc(p.name)}</h3>
      <p class="profile-desc">${esc(p.description)}</p>
      <div class="profile-meta">
        <span class="profile-meta-row"><span class="meta-label">IP</span><span class="meta-value mono">${esc(p.ip || "automático")}</span></span>
        <span class="profile-meta-row"><span class="meta-label">DNS</span><span class="meta-value mono">${esc(p.dns[0] || "—")}</span></span>
      </div>
      <div class="profile-card-foot">
        <span class="profile-select-hint">${isSelected ? "Selecionado" : "Selecionar"}</span>
        <span class="profile-arrow">${icon("arrow")}</span>
      </div>
    </button>
  `;
}

function renderDeviceRow(d: DiscoveredDevice): string {
  const isSelf = d.note === "este aparelho" || d.ip === state.localIp;
  const name = d.name || "Dispositivo";
  const vendor = d.vendor || "—";
  return `
    <tr class="${isSelf ? "row-self" : ""}">
      <td>
        <div class="device-name">
          <span class="device-dot ${isSelf ? "dot-sage" : "dot-neutral"}"></span>
          <span>
            <span class="device-name-main">${esc(name)}</span>
            <span class="device-vendor">${esc(vendor)}</span>
          </span>
        </div>
      </td>
      <td class="mono">${esc(d.ip)}</td>
      <td class="mono mac-cell">${esc(d.mac || "—")}</td>
      <td><span class="note-tag ${isSelf ? "note-sage" : ""}">${esc(isSelf ? "este aparelho" : d.note || "—")}</span></td>
    </tr>
  `;
}

function renderPortCard(p: PortCheckResult): string {
  const isOpen = p.state === "open";
  return `
    <div class="port-card ${isOpen ? "port-open" : "port-closed"}">
      <div class="port-card-top">
        <span class="port-number mono">${p.port}</span>
        <span class="port-state">${isOpen ? "aberta" : "fechada"}</span>
      </div>
      <span class="port-label">${esc(p.label)}</span>
    </div>
  `;
}

function latencyStats() {
  const values = state.latency.length ? state.latency : [0];
  const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const max = Math.max(...values);
  const min = Math.min(...values);
  return { avg, max, min };
}

function render(): void {
  const active = activeProfile();
  const { avg, max, min } = latencyStats();
  const localSubnet = state.localIp && state.localIp.includes(".")
    ? state.localIp.replace(/\.\d+$/, ".0/24")
    : "—";

  document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <div class="brand-mark" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <circle cx="9" cy="10" r="4.5" stroke="#7FAF95" stroke-width="1.6"/>
              <circle cx="16.5" cy="15.5" r="3.2" stroke="#D89C86" stroke-width="1.6"/>
              <path d="M12.8 12.4l1.6 1.2" stroke="#9A90C2" stroke-width="1.6" stroke-linecap="round"/>
              <path d="M5.5 18.5h13" stroke="#E7D9A8" stroke-width="1.6" stroke-linecap="round"/>
            </svg>
          </div>
          <div class="brand-text">
            <span class="brand-name">Rede<span class="brand-accent">.tray</span></span>
            <span class="brand-tag">gerenciador de perfis & diagnóstico</span>
          </div>
        </div>
        <div class="topbar-right">
          <div class="connection-pill">
            <span class="connection-dot ${state.connectionState.includes("descon") ? "is-off" : ""}"></span>
            <span class="connection-label">${esc(state.connectionState)}</span>
            <span class="connection-name">${esc(state.interfaceName || "—")}</span>
          </div>
          <div class="avatar" aria-hidden="true">
            <span>ft</span>
          </div>
        </div>
      </header>

      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">Painel de rede</p>
          <h1 class="hero-title">Sua rede, <span class="hero-title-soft">sob controle.</span></h1>
          <p class="hero-lead">Troque perfis, monitore latência e diagnostique a rede local sem abrir mil janelas. Tudo num lugar calmo.</p>
        </div>
        <div class="hero-actions">
          <button class="btn-primary" id="btn-apply-profile" ${state.busyApply ? "disabled" : ""}>
            <span class="btn-icon">${icon("check")}</span>
            ${state.busyApply ? "Aplicando..." : "Aplicar perfil selecionado"}
          </button>
          <button class="btn-secondary" id="btn-refresh-ip">
            <span class="btn-icon">${icon("refresh")}</span>
            Atualizar IPs
          </button>
        </div>
      </section>

      <section class="status-grid" aria-label="Status atual">
        <article class="status-card">
          <div class="status-card-head">
            <span class="status-icon tone-sage">${icon("wifi")}</span>
            <span class="status-label">IP local</span>
          </div>
          <p class="status-value mono">${esc(state.localIp || "—")}</p>
          <p class="status-sub">${esc(state.interfaceName || "interface desconhecida")}</p>
        </article>
        <article class="status-card">
          <div class="status-card-head">
            <span class="status-icon tone-peach">${icon("globe")}</span>
            <span class="status-label">IP público</span>
          </div>
          <p class="status-value mono">${esc(state.publicIp || "—")}</p>
          <p class="status-sub">detectado via serviço externo</p>
        </article>
        <article class="status-card">
          <div class="status-card-head">
            <span class="status-icon tone-lilac">${icon("shield")}</span>
            <span class="status-label">Gateway / DNS</span>
          </div>
          <p class="status-value mono">${esc(state.gateway || "—")}</p>
          <p class="status-sub mono">${esc(state.dns.length ? state.dns.join(" · ") : "—")}</p>
        </article>
        <article class="status-card status-card-accent">
          <div class="status-card-head">
            <span class="status-icon tone-butter">${icon("activity")}</span>
            <span class="status-label">Perfil ativo</span>
          </div>
          <p class="status-value status-value-name">${esc(active.name)}</p>
          <p class="status-sub">${active.type === "dhcp" ? "DHCP automático" : "IP estático"}</p>
        </article>
      </section>

      <div class="main-grid">
        <section class="panel panel-profiles">
          <div class="panel-header">
            <div>
              <p class="panel-eyebrow">Perfis salvos</p>
              <h2 class="panel-title">Escolha um perfil de rede</h2>
              <p class="panel-sub">Perfis aplicam IP, máscara, gateway e DNS de uma vez.</p>
            </div>
            <button class="btn-ghost" id="btn-new-profile" title="Adicionar perfil (em breve)">
              <span class="btn-icon">+</span>
              Novo perfil
            </button>
          </div>
          <div class="profiles-grid">
            ${state.profiles.map(renderProfileCard).join("")}
          </div>
          <p class="panel-hint">${state.desktop ? "Aplicação real via NetworkManager (nmcli)." : "Modo demonstração: ações de rede são simuladas no navegador."}</p>
        </section>

        <section class="panel panel-latency">
          <div class="panel-header panel-header-compact">
            <div>
              <p class="panel-eyebrow">Monitoramento</p>
              <h2 class="panel-title">Latência</h2>
              <p class="panel-sub">Ping contínuo para 1.1.1.1</p>
            </div>
            <button class="btn-ghost btn-ghost-small" id="btn-toggle-latency">
              ${state.latencyRunning ? "Pausar" : "Retomar"}
            </button>
          </div>
          <div class="latency-summary">
            <div class="latency-stat">
              <span class="latency-stat-label">Média</span>
              <span class="latency-stat-value mono">${avg}<small>ms</small></span>
            </div>
            <div class="latency-stat">
              <span class="latency-stat-label">Mín.</span>
              <span class="latency-stat-value mono">${min}<small>ms</small></span>
            </div>
            <div class="latency-stat">
              <span class="latency-stat-label">Máx.</span>
              <span class="latency-stat-value mono">${max}<small>ms</small></span>
            </div>
            <div class="latency-live">
              <span class="live-dot ${state.latencyRunning ? "is-live" : ""}"></span>
              <span>${state.latencyRunning ? "ao vivo" : "pausado"}</span>
            </div>
          </div>
          <div class="latency-chart-wrap">
            ${renderLatencyChart(state.latency)}
          </div>
          <div class="latency-footer">
            <span class="latency-footer-note">${icon("clock")} atualização a cada 3s</span>
            <span class="latency-quality ${state.latencyError ? "is-error" : ""}"><span class="quality-dot"></span>${state.latencyError ? esc(state.latencyError) : "conexão estável"}</span>
          </div>
        </section>
      </div>

      <div class="diagnostics-grid">
        <section class="panel panel-devices">
          <div class="panel-header">
            <div>
              <p class="panel-eyebrow">Rede local</p>
              <h2 class="panel-title">Dispositivos encontrados</h2>
              <p class="panel-sub">Vizinhos na rede (tabela ARP) — ${esc(localSubnet)}</p>
            </div>
            <button class="btn-secondary btn-small" id="btn-scan-devices" ${state.scanning ? "disabled" : ""}>
              <span class="btn-icon">${icon("scan")}</span>
              ${state.scanning ? "Varrendo..." : "Varrer rede"}
            </button>
          </div>
          <div class="table-wrap">
            <table class="device-table">
              <thead>
                <tr>
                  <th>Dispositivo</th>
                  <th>IP</th>
                  <th>MAC</th>
                  <th>Nota</th>
                </tr>
              </thead>
              <tbody>
                ${state.devicesLoaded
                  ? (state.devices.length
                      ? state.devices.map(renderDeviceRow).join("")
                      : `<tr><td colspan="4" class="empty-row">Nenhum dispositivo encontrado na tabela ARP.</td></tr>`)
                  : `<tr><td colspan="4" class="empty-row">Clique em "Varrer rede" para listar dispositivos.</td></tr>`}
              </tbody>
            </table>
          </div>
          <div class="panel-footer-note">
            <span>${state.devices.length} dispositivos</span>
            <span class="muted-sep">·</span>
            <span class="muted">${state.devicesLoaded ? "última varredura: agora" : "aguardando varredura"}</span>
          </div>
        </section>

        <section class="panel panel-ports">
          <div class="panel-header panel-header-compact">
            <div>
              <p class="panel-eyebrow">Diagnóstico</p>
              <h2 class="panel-title">Portas</h2>
              <p class="panel-sub">Teste rápido no host local</p>
            </div>
            <button class="btn-ghost btn-ghost-small" id="btn-test-ports">
              <span class="btn-icon">${icon("refresh")}</span>
              Testar
            </button>
          </div>
          <div class="ports-grid">
            ${state.ports.map(renderPortCard).join("")}
          </div>
          <div class="port-target">
            <span class="port-target-label">Alvo</span>
            <span class="port-target-value mono">127.0.0.1</span>
            <span class="port-target-status">${esc(state.lastDiagnostic)}</span>
          </div>
        </section>
      </div>

      <footer class="app-footer">
        <div class="footer-left">
          <span class="footer-brand">rede.tray</span>
          <span class="footer-sep">·</span>
          <span class="footer-note">v0.1.0 — ${state.desktop ? "desktop" : "protótipo web"}</span>
        </div>
        <div class="footer-right">
          <span class="footer-hint">Feito para a bandeja do sistema com Tauri</span>
        </div>
      </footer>
    </div>
  `;

  bindEvents();
}

function bindEvents(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-profile-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.profileId;
      if (id) {
        state.selectedProfileId = id;
        render();
      }
    });
  });

  document.getElementById("btn-apply-profile")?.addEventListener("click", async () => {
    const selected = state.profiles.find((p) => p.id === state.selectedProfileId);
    if (!selected) return;
    state.busyApply = true;
    render();
    try {
      const result = await apiApplyProfile({
        name: selected.name,
        profileType: selected.type,
        interfaceName: state.interfaceName && state.interfaceName !== "detectando..." ? state.interfaceName : undefined,
        ip: selected.ip,
        mask: selected.mask,
        gateway: selected.gateway,
        dns: selected.dns,
      });
      if (result.ok) {
        state.profiles = state.profiles.map((p) => ({ ...p, active: p.id === selected.id }));
        if (state.desktop) {
          // Refresh snapshot to reflect real system state
          await refreshSnapshot(false);
        } else {
          // Demo mode: simulate the applied profile locally
          if (selected.type === "static" && selected.ip) {
            state.localIp = selected.ip;
            state.gateway = selected.gateway || state.gateway;
            state.dns = [...selected.dns];
          } else {
            state.localIp = "192.168.1." + (20 + Math.floor(Math.random() * 80));
            state.gateway = "192.168.1.1";
            state.dns = [...selected.dns];
          }
          state.publicIp = "187.44.210." + (80 + Math.floor(Math.random() * 40));
        }
        showToast(result.message);
      } else {
        showToast(result.message || "Não foi possível aplicar o perfil.");
      }
    } catch (err) {
      showToast("Erro ao aplicar perfil: " + String(err));
    } finally {
      state.busyApply = false;
      render();
    }
  });

  document.getElementById("btn-refresh-ip")?.addEventListener("click", async () => {
    await refreshSnapshot(true);
  });

  document.getElementById("btn-toggle-latency")?.addEventListener("click", () => {
    state.latencyRunning = !state.latencyRunning;
    render();
  });

  document.getElementById("btn-scan-devices")?.addEventListener("click", async () => {
    state.scanning = true;
    render();
    try {
      const devices = await apiScanNetwork();
      state.devices = devices;
      state.devicesLoaded = true;
      // mark self
      for (const d of state.devices) {
        if (d.ip === state.localIp) d.note = "este aparelho";
      }
      showToast(`Varredura concluída. ${state.devices.length} dispositivo(s).`);
    } catch (err) {
      showToast("Falha ao varrer rede: " + String(err));
    } finally {
      state.scanning = false;
      render();
    }
  });

  document.getElementById("btn-test-ports")?.addEventListener("click", async () => {
    try {
      const results = await apiCheckPorts("127.0.0.1");
      state.ports = results;
      state.portsLoaded = true;
      state.lastDiagnostic = "verificado agora";
      showToast("Diagnóstico de portas concluído.");
      render();
    } catch (err) {
      showToast("Falha ao testar portas: " + String(err));
    }
  });

  document.getElementById("btn-new-profile")?.addEventListener("click", () => {
    showToast("Criação de perfil: em breve (protótipo).");
  });
}

let toastTimer: number | undefined;
function showToast(message: string): void {
  let el = document.querySelector<HTMLDivElement>(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el?.classList.remove("is-visible"), 2600);
}

async function refreshSnapshot(notify: boolean): Promise<void> {
  try {
    const snap = await getNetworkSnapshot();
    state.interfaceName = snap.interfaceName || state.interfaceName;
    state.localIp = snap.localIp || state.localIp;
    state.gateway = snap.gateway || state.gateway;
    state.dns = snap.dns && snap.dns.length ? snap.dns : state.dns;
    state.publicIp = snap.publicIp || state.publicIp;
    state.connectionState = snap.connectionState || state.connectionState;
    if (notify) showToast("IPs atualizados.");
  } catch (err) {
    if (notify) showToast("Não foi possível atualizar: " + String(err));
  } finally {
    render();
  }
}

async function tickLatency(): Promise<void> {
  if (!state.latencyRunning) return;
  try {
    const ms = await measureLatency("1.1.1.1");
    const value = Math.max(1, Math.round(ms));
    state.latency = [...state.latency.slice(-6), value];
    state.latencyError = "";
  } catch {
    // fallback: small random walk so the UI still feels alive in demo/offline
    const last = state.latency[state.latency.length - 1] || 20;
    let next = last + Math.round((Math.random() - 0.5) * 10);
    next = Math.max(8, Math.min(80, next));
    state.latency = [...state.latency.slice(-6), next];
    state.latencyError = "sem resposta (simulado)";
  }
  updateLatencyPanel();
}

function updateLatencyPanel(): void {
  const chartWrap = document.querySelector(".latency-chart-wrap");
  const summary = document.querySelector(".latency-summary");
  const footerQuality = document.querySelector(".latency-quality");
  const live = document.querySelector(".latency-live");
  if (chartWrap) chartWrap.innerHTML = renderLatencyChart(state.latency);
  const { avg, max, min } = latencyStats();
  if (summary) {
    summary.innerHTML = `
      <div class="latency-stat">
        <span class="latency-stat-label">Média</span>
        <span class="latency-stat-value mono">${avg}<small>ms</small></span>
      </div>
      <div class="latency-stat">
        <span class="latency-stat-label">Mín.</span>
        <span class="latency-stat-value mono">${min}<small>ms</small></span>
      </div>
      <div class="latency-stat">
        <span class="latency-stat-label">Máx.</span>
        <span class="latency-stat-value mono">${max}<small>ms</small></span>
      </div>
      <div class="latency-live">
        <span class="live-dot ${state.latencyRunning ? "is-live" : ""}"></span>
        <span>${state.latencyRunning ? "ao vivo" : "pausado"}</span>
      </div>
    `;
  }
  if (footerQuality) {
    footerQuality.innerHTML = `<span class="quality-dot"></span>${state.latencyError ? esc(state.latencyError) : "conexão estável"}`;
  }
  if (live) {
    live.innerHTML = `<span class="live-dot ${state.latencyRunning ? "is-live" : ""}"></span><span>${state.latencyRunning ? "ao vivo" : "pausado"}</span>`;
  }
}

async function init(): Promise<void> {
  render();
  await refreshSnapshot(false);
  // initial data
  try {
    const ports = await apiCheckPorts("127.0.0.1");
    state.ports = ports;
    state.portsLoaded = true;
    state.lastDiagnostic = "verificado na inicialização";
  } catch {
    // keep defaults
  }
  render();
  window.setInterval(() => {
    void tickLatency();
  }, 3000);
}

void init();
