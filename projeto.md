
# Gerenciador de Perfis de Rede e Diagnóstico (System Tray)

• O problema: Trocar configurações de rede manualmente (alternar entre IP estático para testar equipamentos e DHCP, mudar servidores DNS rapidamente, limpar cache ou testar portas) exige abrir várias janelas do sistema ou digitar comandos repetitivos no terminal.
---

• Sua solução: Um aplicativo que mora na bandeja do sistema (System Tray). Com dois cliques, o usuário aplica perfis de rede pré-configurados, vê o IP local/público atual, testa latência em tempo real e roda diagnósticos de portas abertas ou dispositivos na rede local (ARP scan).
• Por que combina com Tauri/NSH: O frontend em TypeScript exibe os gráficos e botões limpos, enquanto o backend nativo (Rust no Tauri ou APIs do sistema no NSH) executa comandos privilegiados de rede, lê interfaces e gerencia o ícone da bandeja sem pesar no sistema.
