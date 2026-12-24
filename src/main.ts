import "./style.css";
import "./app.css";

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

interface Device {
  ip: string;
  mac: string;
  name: string;
  vendor: string;
  note: string;
}

interface PortResult {
  port: number;
  label: string;
  state: "open" | "closed";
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

const devices: Device[] = [
  { ip: "192.168.1.1", mac: "A4:3E:51:9B:20:11", name: "Roteador", vendor: "TP-Link", note: "gateway" },
  { ip: "192.168.1.12", mac: "3C:22:FB:77:10:4A", name: "Notebook", vendor: "Dell", note: "este aparelho" },
  { ip: "192.168.1.18", mac: "B8:27:EB:44:92:0C", name: "Raspberry Pi", vendor: "Raspberry Pi", note: "servidor local" },
  { ip: "192.168.1.25", mac: "F0:99:BF:10:8C:33", name: "Impressora", vendor: "HP", note: "idle" },
  { ip: "192.168.1.37", mac: "6C:56:97:AA:2D:90", name: "Celular", vendor: "Samsung", note: "wifi" },
];

const portResults: PortResult[] = [
  { port: 22, label: "SSH", state: "closed" },
  { port: 80, label: "HTTP", state: "open" },
  { port: 443, label: "HTTPS", state: "open" },
  { port: 5432, label: "Postgres", state: "closed" },
  { port: 3000, label: "Dev", state: "open" },
  { port: 8080, label: "Alt HTTP", state: "closed" },
];

const latencySeed = [18, 22, 19, 24, 21, 28, 20];

const state = {
  profiles: profiles.map((p) => ({ ...p })),
  selectedProfileId: "home",
  latency: [...latencySeed],
  latencyRunning: true,
  publicIp: "187.44.210.93",
  localIp: "192.168.1.12",
  interfaceName: "Wi-Fi (wlan0)",
  gateway: "192.168.1.1",
  dns: ["1.1.1.1", "8.8.8.8"],
  devicesVisible: true,
  lastDiagnostic: "Portas verificadas há 2 min",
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
    dot: `<svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor"><circle cx="4" cy="4" r="4"/></svg>`,
  };
  return icons[name] || "";
}

function renderLatencyChart(values: number[]): string {
  const w = 520;
  const h = 160;
  const padX = 18;
  const padY = 20;
  const max = Math.max(...values, 40);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const points = values.map((v, i) => {
    const x = padX + (i * (w - padX * 2)) / Math.max(values.length - 1, 1);
    const y = h - padY - ((v - min) / range) * (h - padY * 2);
    return { x, y, v };
  });
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L ${points[points.length - 1].x.toFixed(1)} ${(h - padY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(h - padY).toFixed(1)} Z`;
  const dots = points
    .map(
      (p) =>
        `<g><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#FBF7F1" stroke="#7FAF95" stroke-width="2"/>
        <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="10" fill="#8A857E" font-family="DM Sans, sans-serif">${p.v}</text></g>`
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
  const isActive = p.active;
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
        <span class="profile-meta-row"><span class="meta-label">DNS</span><span class="meta-value mono">${esc(p.dns[0])}</span></span>
      </div>
      <div class="profile-card-foot">
        <span class="profile-select-hint">${isSelected ? "Selecionado" : "Selecionar"}</span>
        <span class="profile-arrow">${icon("arrow")}</span>
      </div>
    </button>
  `;
}

function renderDeviceRow(d: Device): string {
  const isSelf = d.note === "este aparelho";
  return `
    <tr class="${isSelf ? "row-self" : ""}">
      <td>
        <div class="device-name">
          <span class="device-dot ${isSelf ? "dot-sage" : "dot-neutral"}"></span>
          <span>
            <span class="device-name-main">${esc(d.name)}</span>
            <span class="device-vendor">${esc(d.vendor)}</span>
          </span>
        </div>
      </td>
      <td class="mono">${esc(d.ip)}</td>
      <td class="mono mac-cell">${esc(d.mac)}</td>
      <td><span class="note-tag ${isSelf ? "note-sage" : ""}">${esc(d.note)}</span></td>
    </tr>
  `;
}

function renderPortCard(p: PortResult): string {
  return `
    <div class="port-card ${p.state === "open" ? "port-open" : "port-closed"}">
      <div class="port-card-top">
        <span class="port-number mono">${p.port}</span>
        <span class="port-state">${p.state === "open" ? "aberta" : "fechada"}</span>
      </div>
      <span class="port-label">${esc(p.label)}</span>
    </div>
  `;
}

function render(): void {
  const active = activeProfile();
  const avg = Math.round(state.latency.reduce((a, b) => a + b, 0) / state.latency.length);
  const max = Math.max(...state.latency);
  const min = Math.min(...state.latency);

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
            <span class="connection-dot"></span>
            <span class="connection-label">Conectado</span>
            <span class="connection-name">${esc(state.interfaceName)}</span>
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
          <button class="btn-primary" id="btn-apply-profile">
            <span class="btn-icon">${icon("check")}</span>
            Aplicar perfil selecionado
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
          <p class="status-value mono">${esc(state.localIp)}</p>
          <p class="status-sub">${esc(state.interfaceName)}</p>
        </article>
        <article class="status-card">
          <div class="status-card-head">
            <span class="status-icon tone-peach">${icon("globe")}</span>
            <span class="status-label">IP público</span>
          </div>
          <p class="status-value mono">${esc(state.publicIp)}</p>
          <p class="status-sub">detectado via gateway</p>
        </article>
        <article class="status-card">
          <div class="status-card-head">
            <span class="status-icon tone-lilac">${icon("shield")}</span>
            <span class="status-label">Gateway / DNS</span>
          </div>
          <p class="status-value mono">${esc(state.gateway)}</p>
          <p class="status-sub mono">${esc(state.dns.join(" · "))}</p>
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
            <span class="latency-quality"><span class="quality-dot"></span>conexão estável</span>
          </div>
        </section>
      </div>

      <div class="diagnostics-grid">
        <section class="panel panel-devices">
          <div class="panel-header">
            <div>
              <p class="panel-eyebrow">Rede local</p>
              <h2 class="panel-title">Dispositivos encontrados</h2>
              <p class="panel-sub">Varredura ARP na sub-rede ${esc(state.localIp.replace(/\.\d+$/, ".0/24"))}</p>
            </div>
            <button class="btn-secondary btn-small" id="btn-scan-devices">
              <span class="btn-icon">${icon("scan")}</span>
              Varrer rede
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
                ${state.devicesVisible ? devices.map(renderDeviceRow).join("") : `<tr><td colspan="4" class="empty-row">Nenhum dispositivo. Clique em "Varrer rede".</td></tr>`}
              </tbody>
            </table>
          </div>
          <div class="panel-footer-note">
            <span>${devices.length} dispositivos</span>
            <span class="muted-sep">·</span>
            <span class="muted">última varredura: agora</span>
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
            ${portResults.map(renderPortCard).join("")}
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
          <span class="footer-note">v0.1.0 — protótipo de interface</span>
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

  document.getElementById("btn-apply-profile")?.addEventListener("click", () => {
    state.profiles = state.profiles.map((p) => ({
      ...p,
      active: p.id === state.selectedProfileId,
    }));
    const active = activeProfile();
    if (active.type === "static" && active.ip) {
      state.localIp = active.ip;
      state.gateway = active.gateway || state.gateway;
      state.dns = [...active.dns];
    } else {
      // simulate DHCP assignment
      state.localIp = "192.168.1." + (20 + Math.floor(Math.random() * 80));
      state.gateway = "192.168.1.1";
      state.dns = [...active.dns];
    }
    showToast(`Perfil "${active.name}" aplicado.`);
    render();
  });

  document.getElementById("btn-refresh-ip")?.addEventListener("click", () => {
    const lastOctet = 80 + Math.floor(Math.random() * 40);
    state.publicIp = `187.44.210.${lastOctet}`;
    pulseValue();
    showToast("IPs atualizados.");
    render();
  });

  document.getElementById("btn-toggle-latency")?.addEventListener("click", () => {
    state.latencyRunning = !state.latencyRunning;
    render();
  });

  document.getElementById("btn-scan-devices")?.addEventListener("click", (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    btn.classList.add("is-busy");
    btn.innerHTML = `<span class="btn-icon">${icon("refresh")}</span> Varrendo...`;
    setTimeout(() => {
      state.devicesVisible = true;
      showToast("Varredura concluída. 5 dispositivos encontrados.");
      render();
    }, 900);
  });

  document.getElementById("btn-test-ports")?.addEventListener("click", () => {
    state.lastDiagnostic = "Portas verificadas agora";
    // flip a random port for a bit of life
    const idx = Math.floor(Math.random() * portResults.length);
    portResults[idx].state = portResults[idx].state === "open" ? "closed" : "open";
    showToast("Diagnóstico de portas concluído.");
    render();
  });

  document.getElementById("btn-new-profile")?.addEventListener("click", () => {
    showToast("Criação de perfil: em breve (protótipo).");
  });
}

function pulseValue(): void {
  // handled by re-render; placeholder for future animation hook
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
  toastTimer = window.setTimeout(() => el?.classList.remove("is-visible"), 2400);
}

function tickLatency(): void {
  if (!state.latencyRunning) return;
  const last = state.latency[state.latency.length - 1];
  // small random walk
  let next = last + Math.round((Math.random() - 0.5) * 10);
  next = Math.max(8, Math.min(60, next));
  state.latency = [...state.latency.slice(1), next];
  // update only the latency panel to avoid losing focus/state
  const chartWrap = document.querySelector(".latency-chart-wrap");
  const summary = document.querySelector(".latency-summary");
  if (chartWrap && summary) {
    const avg = Math.round(state.latency.reduce((a, b) => a + b, 0) / state.latency.length);
    const max = Math.max(...state.latency);
    const min = Math.min(...state.latency);
    chartWrap.innerHTML = renderLatencyChart(state.latency);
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
  } else {
    render();
  }
}

render();
window.setInterval(tickLatency, 3000);
