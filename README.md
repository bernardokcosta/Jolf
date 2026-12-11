# JULF

[![CI](https://github.com/bernardokcosta/Jolf/actions/workflows/ci.yml/badge.svg)](https://github.com/bernardokcosta/Jolf/actions/workflows/ci.yml)
[![Pages](https://github.com/bernardokcosta/Jolf/actions/workflows/pages.yml/badge.svg)](https://bernardokcosta.github.io/Jolf/)
[![Release](https://img.shields.io/github/v/release/bernardokcosta/Jolf?color=58cc4c)](https://github.com/bernardokcosta/Jolf/releases)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg)](./LICENSE)

- **Jogar no navegador (solo vs bot):** https://bernardokcosta.github.io/Jolf/
- **Manifest do plugin Veyvox:** `https://raw.githubusercontent.com/bernardokcosta/Jolf/main/manifest.json`

**JULF** é um mini golf **3D** multiplayer (2–6 jogadores) para canais de voz do
[Veyvox](https://github.com/bernardokcosta/veyvox), no espírito do Putt Party do Discord:
um de cada vez, arrasta para mirar, solta para bater — e desvia das armadilhas.

- **Buracos infinitos procedurais:** cada buraco é gerado de uma seed (o servidor sorteia,
  o cliente reconstrói o mesmo campo). Dificuldade cresce a cada buraco.
- **Armadilhas:** areia (freia), gelo (desliza), água (penalidade + volta), ventiladores
  que empurram a bolinha, bumpers, rampas e varredor giratório.
- **Sincronia por simulação determinística:** o servidor valida a tacada (vez, ângulo,
  força) e simula o resultado; cada cliente re-simula localmente e vê o mesmo lance —
  sem streaming de frames.
- **Ranking:** ao encerrar a partida, o resultado entra no ranking/XP do Space
  (buracos fechados contam; abandono e buraco em andamento não).

## Como jogar

1. Entre num canal de voz do Veyvox e abra o JULF (ícone de jogos).
2. Aguarde o anfitrião começar (mínimo de 2 jogadores).
3. Na sua vez, **arraste** em qualquer direção (estilingue), mire pela linha pontilhada
   e **solte** para bater. Mouse e toque funcionam.
4. Emboca em menos tacadas que os outros. Estourou as 10 tacadas do buraco — ou os 30s
   do seu turno — a bolinha é recolhida e o próximo buraco começa automaticamente.

## Instalando num Veyvox

1. Gere o bundle: `pnpm install && pnpm build && pnpm pack:plugin`
   (produz `dist/julf-plugin-<versão>.tar.gz` e regera `manifest.json` com sha256).
2. Publique o `manifest.json` e o tar num lugar acessível pela URL (release do repo,
   por exemplo — o `manifest.json` aponta para `github.com/bernardokcosta/Jolf/releases`;
   se o repo tiver outro nome/endereço, ajuste o script de pack antes de gerar).
3. No Veyvox, como administrador da instância: **Configurações da instância → Jogos →
   Instalar jogo**, cole a URL pública do `manifest.json`.
4. Habilite o JULF no Space desejado e abra uma mesa a partir de qualquer canal de voz.

## Desenvolvimento

Requer Node 22/24/26 e pnpm 10 (mesmas versões do Juno/Veyvox).

```bash
pnpm install
pnpm typecheck   # engine + server-plugin + web
pnpm test        # vitest em todos os pacotes
pnpm build       # engine -> server-plugin (server.mjs) -> web (Vite)
pnpm pack:plugin # tar do bundle + manifest.json com sha256
```

Para brincar na UI sem Veyvox, abra o dev server do web (`pnpm --filter @julf/web dev`)
direto no navegador: sem host-pai o cliente usa um **transporte standalone** (engine
pura no navegador + convidado-bot que joga junto) — modo solo contra o bot.

### GitHub Pages (standalone)

O workflow `.github/workflows/pages.yml` publica a versão standalone no GitHub Pages
a cada push na branch padrão (`main`, build com base `/Jolf/`), ou
manualmente em **Actions → Deploy JULF Standalone to GitHub Pages → Run workflow**.
Para só conferir o build localmente (nada é publicado):

```bash
pnpm --filter @julf/engine build
pnpm --filter @julf/web build:pages   # gera packages/web/dist com base /Jolf/
```

Depois habilite **Settings → Pages → Source: GitHub Actions** no repositório.
Atenção: o build do Pages sobrescreve `packages/web/dist` — antes de gerar o tar
do Veyvox (`pack:plugin`), rode `pnpm build` de novo (build normal); o script de
pack recusa dist com base `/Jolf/` para não empacotar o build errado.
No Pages, o jogo roda **solo contra o bot** (sem servidor — a partida inteira roda
na engine dentro do navegador); multiplayer continua sendo só dentro do Veyvox.

### Estrutura

```text
packages/
  engine/         física determinística, gerador procedural, lógica da partida (@julf/engine)
  server-plugin/  adapter VeyvoxGameServerPlugin -> dist/server.mjs (@julf/server-plugin)
  web/            cliente Three.js (iframe) + bridge + transporte standalone (@julf/web)
assets/           artes-fonte (texturas/sprites/sky/ui) — a cópia servida fica em
                  packages/web/public/assets
manifest.json     manifesto do plugin (gerado pelo pack:plugin)
PROGRESSO.md      checklist e registro de desenvolvimento
```

## Limitações conhecidas (v1)

- Standalone no navegador/GitHub Pages é **solo contra bot**; multiplayer só no Veyvox.
- Sem bots no Veyvox (`capabilities.bots: false` — no standalone você joga contra o bot local), sem mira por teclado, sem colisão entre bolinhas.
- A classificação usa apenas buracos fechados por todos os jogadores.
- O par é estimado por fórmula (comprimento + curvas), não por simulação.

## Licença

AGPL-3.0-only, como o Juno e o Veyvox. As artes em `assets/` foram geradas para este
projeto e seguem a mesma licença.
