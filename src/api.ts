import { invoke } from "@tauri-apps/api/core";

export interface NetworkSnapshot {
  interfaceName: string;
  localIp: string;
  gateway: string;
  dns: string[];
  publicIp: string;
  connectionState: string;
}

export interface DiscoveredDevice {
  ip: string;
  mac: string;
  name: string;
  vendor: string;
  note: string;
}

export interface PortCheckResult {
  port: number;
  label: string;
  state: "open" | "closed" | string;
}

export interface ApplyProfileInput {
  name: string;
  profileType: "dhcp" | "static";
  interfaceName?: string;
  ip?: string;
  mask?: string;
  gateway?: string;
  dns?: string[];
}

export interface CommandOutcome {
  ok: boolean;
  message: string;
}

function hasTauri(): boolean {
  return typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);
}

export function isDesktop(): boolean {
  return hasTauri();
}

const mockSnapshot: NetworkSnapshot = {
  interfaceName: "Wi-Fi (wlan0)",
  localIp: "192.168.1.12",
  gateway: "192.168.1.1",
  dns: ["1.1.1.1", "8.8.8.8"],
  publicIp: "187.44.210.93",
  connectionState: "conectado",
};

const mockDevices: DiscoveredDevice[] = [
  { ip: "192.168.1.1", mac: "A4:3E:51:9B:20:11", name: "roteador.local", vendor: "—", note: "ativo" },
  { ip: "192.168.1.12", mac: "3C:22:FB:77:10:4A", name: "este-aparelho.local", vendor: "—", note: "este aparelho" },
  { ip: "192.168.1.18", mac: "B8:27:EB:44:92:0C", name: "raspberrypi.local", vendor: "—", note: "ativo" },
  { ip: "192.168.1.25", mac: "F0:99:BF:10:8C:33", name: "impressora.local", vendor: "—", note: "visto recentemente" },
  { ip: "192.168.1.37", mac: "6C:56:97:AA:2D:90", name: "celular.local", vendor: "—", note: "ativo" },
];

const mockPorts: PortCheckResult[] = [
  { port: 22, label: "SSH", state: "closed" },
  { port: 80, label: "HTTP", state: "open" },
  { port: 443, label: "HTTPS", state: "open" },
  { port: 5432, label: "Postgres", state: "closed" },
  { port: 3000, label: "Dev", state: "open" },
  { port: 8080, label: "Alt HTTP", state: "closed" },
];

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getNetworkSnapshot(): Promise<NetworkSnapshot> {
  if (!hasTauri()) {
    await delay(120);
    return { ...mockSnapshot, dns: [...mockSnapshot.dns] };
  }
  return invoke<NetworkSnapshot>("get_network_snapshot");
}

export async function measureLatency(host?: string): Promise<number> {
  if (!hasTauri()) {
    await delay(80);
    const base = 18 + Math.random() * 16;
    return Math.round(base * 10) / 10;
  }
  return invoke<number>("measure_latency", { host: host ?? null });
}

export async function applyProfile(input: ApplyProfileInput): Promise<CommandOutcome> {
  if (!hasTauri()) {
    await delay(350);
    return { ok: true, message: `Perfil "${input.name}" aplicado (modo demonstração).` };
  }
  return invoke<CommandOutcome>("apply_profile", { input });
}

export async function scanNetwork(): Promise<DiscoveredDevice[]> {
  if (!hasTauri()) {
    await delay(700);
    return mockDevices.map((d) => ({ ...d }));
  }
  return invoke<DiscoveredDevice[]>("scan_network");
}

export async function checkPorts(host?: string, ports?: number[]): Promise<PortCheckResult[]> {
  if (!hasTauri()) {
    await delay(500);
    // small random flip for life
    return mockPorts.map((p) => ({
      ...p,
      state: Math.random() > 0.85 ? (p.state === "open" ? "closed" : "open") : p.state,
    }));
  }
  return invoke<PortCheckResult[]>("check_ports", { host: host ?? null, ports: ports ?? null });
}
