# Rede.tray — Gerenciador de Perfis de Rede e Diagnóstico

Aplicativo de bandeja do sistema para gerenciar perfis de rede e rodar diagnósticos rápidos, com interface em cores pastel.

## O que o app faz

- **Perfis de rede (1 clique):** alterna entre configurações pré-definidas (DHCP / IP estático, gateway, DNS).
- **Status em tempo real:** mostra IP local, IP público, gateway, DNS e perfil ativo.
- **Latência:** gráfico simples de ping contínuo para acompanhar a qualidade da conexão.
- **Diagnóstico local:** varredura de dispositivos na rede (ARP) e teste rápido de portas.

## Stack

- **Frontend:** TypeScript + Vite (UI leve, sem framework).
- **Desktop/Tray:** Tauri v2 (Rust) para ícone na bandeja e comandos nativos de rede.
- **Design:** paleta pastel quente (sálvia, pêssego, lavanda, manteiga) com tipografia Fraunces + DM Sans.

## Estrutura

```text
.
├── index.html
├── src/                # UI (TypeScript)
│   ├── main.ts
│   ├── style.css
│   └── app.css
├── src-tauri/          # Backend Tauri (Rust)
│   ├── src/
│   ├── Cargo.toml
│   └── tauri.conf.json
└── projeto.md
```

## Rodando (frontend)

```bash
npm install
npm run dev
```

Build:

```bash
npm run build
```

## Rodando (app desktop Tauri)

Requer toolchain Rust e dependências do Tauri para o seu sistema.

```bash
npm install
npm run tauri dev
```

> Nota: as ações de rede (aplicar perfil, ARP scan, teste de portas) exigem permissões do sistema e implementação por plataforma. A UI atual inclui simulação para desenvolvimento e fallback quando o backend não está disponível.
