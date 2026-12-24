# JOLF

[![CI](https://github.com/bernardokcosta/Jolf/actions/workflows/ci.yml/badge.svg)](https://github.com/bernardokcosta/Jolf/actions/workflows/ci.yml)
[![Pages](https://github.com/bernardokcosta/Jolf/actions/workflows/pages.yml/badge.svg)](https://bernardokcosta.github.io/Jolf/)
[![Release](https://img.shields.io/github/v/release/bernardokcosta/Jolf?color=58cc4c)](https://github.com/bernardokcosta/Jolf/releases)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg)](./LICENSE)

- **Jogar no navegador (solo vs bot):** https://bernardokcosta.github.io/Jolf/
- **Manifest do plugin Veyvox:** `https://raw.githubusercontent.com/bernardokcosta/Jolf/main/manifest.json`

**JOLF** é um mini golf **3D** multiplayer (2–6 jogadores) para canais de voz do
[Veyvox](https://github.com/bernardokcosta/veyvox), no espírito do Putt Party do Discord:
um de cada vez, arrasta para mirar, solta para bater — e desvia das armadilhas.

- **40 fases feitas à mão:** de médio a difícil; a seed da partida embaralha o baralho de
  fases (o servidor sorteia, o cliente reconstrói o mesmo campo).
- **Leve em PCs simples:** o cenário estático é desenhado em poucas chamadas e a qualidade
  gráfica se ajusta sozinha à máquina (ou fixe em Configurações → Gráficos).
- **Armadilhas:** areia (freia), gelo (desliza), água (penalidade + volta), ventiladores
  que empurram a bolinha, bumpers, rampas e varredor giratório.
- **Sincronia por simulação determinística:** o servidor valida a tacada (vez, ângulo,
  força) e simula o resultado; cada cliente re-simula localmente e vê o mesmo lance —
  sem streaming de frames.
- **Ranking:** ao encerrar a partida, o resultado entra no ranking/XP do Space
  (buracos fechados contam; abandono e buraco em andamento não).

## Como jogar

1. Entre num canal de voz do Veyvox e abra o JOLF (ícone de jogos).
2. Aguarde o anfitrião começar (mínimo de 2 jogadores).
3. Na sua vez, **arraste** em qualquer direção (estilingue), mire pela linha pontilhada
   e **solte** para bater. Voltar ao ponto inicial antes de soltar cancela.
   - **Celular e tablet:** um dedo mira; dois dedos giram a câmera (ou segure os botões ⟲ ⟳)
     e a pinça dá zoom. Encostar o segundo dedo cancela a mira. Funciona em pé e deitado.
   - **Computador:** botão direito ou Q/E giram a câmera, scroll dá zoom e Tab mostra a fase toda.
4. Emboca em menos tacadas que os outros. Cada buraco tem um limite de tacadas (par + 6,
   mínimo 10): quem chega nele sem embocar tem a bolinha recolhida e leva +3. Deixar os 30s do turno acabarem custa
   +1 tacada; duas vezes seguidas também recolhe, com a mesma punição. O próximo buraco começa quando todos
   embocaram ou tiveram a bolinha recolhida.

## Instalando num Veyvox

1. Gere o bundle: `pnpm install && pnpm build && pnpm pack:plugin`
   (produz `dist/jolf-plugin-<versão>.tar.gz` e regera `manifest.json` com sha256).
2. Publique o `manifest.json` e o tar num lugar acessível pela URL (release do repo,
   por exemplo — o `manifest.json` aponta para `github.com/bernardokcosta/Jolf/releases`;
   se o repo tiver outro nome/endereço, ajuste o script de pack antes de gerar).
3. No Veyvox, como administrador da instância: **Configurações da instância → Jogos →
   Instalar jogo**, cole a URL pública do `manifest.json`.
4. Habilite o JOLF no Space desejado e abra uma mesa a partir de qualquer canal de voz.

Compatível com o Veyvox 1.18 (processo isolado e permissões declaradas) e com o 1.17. O jogo
pede três permissões: presença na voz, perfis dos jogadores e gravação do ranking.

A partir do Veyvox 1.18.4, no celular o jogo ocupa a tela inteira e não deixa ela apagar, a
partida continua depois de uma queda da chamada, o apertar-para-falar funciona com o teclado no
jogo, e um som avisa a sua vez quando o jogo está minimizado.

## Desenvolvimento

Requer Node 22/24/26 e pnpm 10 (mesmas versões do Juno/Veyvox).

```bash
pnpm install
pnpm typecheck   # engine + server-plugin + web
pnpm test        # vitest em todos os pacotes
pnpm build       # engine -> server-plugin (server.mjs) -> web (Vite)
pnpm pack:plugin # tar do bundle + manifest.json com sha256
```

Para brincar na UI sem Veyvox, abra o dev server do web (`pnpm --filter @jolf/web dev`)
direto no navegador: sem host-pai o cliente usa um **transporte standalone** (engine
pura no navegador + convidado-bot que joga junto) — modo solo contra o bot.

### GitHub Pages (standalone)

O workflow `.github/workflows/pages.yml` publica a versão standalone no GitHub Pages
a cada push na branch padrão (`main`, build com base `/Jolf/`), ou
manualmente em **Actions → Deploy JOLF Standalone to GitHub Pages → Run workflow**.
Para só conferir o build localmente (nada é publicado):

```bash
pnpm --filter @jolf/engine build
pnpm --filter @jolf/web build:pages   # gera packages/web/dist com base /Jolf/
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
  engine/         física determinística, gerador procedural, lógica da partida (@jolf/engine)
  server-plugin/  adapter VeyvoxGameServerPlugin -> dist/server.mjs (@jolf/server-plugin)
  web/            cliente Three.js (iframe) + bridge + transporte standalone (@jolf/web)
assets/           artes-fonte (texturas/sprites/sky/ui) — a cópia servida fica em
                  packages/web/public/assets
manifest.json     manifesto do plugin (gerado pelo pack:plugin)
PROGRESSO.md      checklist e registro de desenvolvimento
```

## Limitações conhecidas (v1)

- Standalone no navegador/GitHub Pages é **solo contra bot**; multiplayer só no Veyvox.
- Sem mira por teclado.
- A classificação usa apenas buracos fechados por todos os jogadores.
- O par é estimado por fórmula (comprimento + curvas), não por simulação.

## Licença

AGPL-3.0-only, como o Juno e o Veyvox. As artes em `assets/` foram geradas para este
projeto e seguem a mesma licença.
