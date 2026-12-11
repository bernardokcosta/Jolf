JULF — PACOTE DE ASSETS DE MINIGOLFE
===================================
31 imagens PNG originais, sem texto, logotipos ou marcas d’água.
Conteúdo do ZIP: 15 texturas, 13 sprites, 1 panorama de céu, 2 artes de UI e este README (32 arquivos no total).

INVENTÁRIO — ARQUIVO | DIMENSÕES (LARGURA x ALTURA) | FINALIDADE

textures/grass_tile.png | 1024 x 1024 px | Gramado verde vivo para o piso principal.
textures/grass_tile_alt.png | 1024 x 1024 px | Variação mais escura do gramado para faixas e contraste.
textures/sand_tile.png | 1024 x 1024 px | Areia creme de granulação fina para bancos de areia.
textures/water_tile.png | 1024 x 1024 px | Água turquesa com ondulações suaves para superfícies aquáticas.
textures/ice_tile.png | 1024 x 1024 px | Gelo azul-claro com rachaduras finas para zonas escorregadias.
textures/wood_planks.png | 1024 x 1024 px | Tábuas horizontais de madeira para pistas, pontes e plataformas.
textures/stone_wall.png | 1024 x 1024 px | Pedras arredondadas empilhadas para paredes e obstáculos.
textures/pastel_wall.png | 1024 x 1024 px | Superfície cinza-clara neutra para aplicação de cor pelo código.
textures/dirt_side.png | 1024 x 1024 px | Lateral de ilha, terra em estratos com faixa de grama no topo. Repetição horizontal.
textures/metal_ramp.png | 1024 x 1024 px | Chapa metálica cinza-azulada com padrão de losangos para rampas.
textures/tee_mat.png | 1024 x 1024 px | Tapete de saída verde com listras e marca circular branca.
textures/hazard_stripes.png | 1024 x 1024 px | Listras diagonais amarelas e escuras para áreas de perigo.
textures/boost_pad.png | 1024 x 1024 px | Placa de impulso com chevrons ciano apontando para a direita.
textures/ball_texture.png | 2048 x 1024 px | Textura equiretangular branca com covinhas de bola de golfe, sem sombra projetada.
textures/bumper_texture.png | 1024 x 512 px | Textura equiretangular com listras horizontais vermelhas e brancas para bumpers e spinners.
sprites/tree_pine.png | 512 x 512 px | Pinheiro cartoon inteiro para decorar as ilhas.
sprites/tree_round.png | 512 x 512 px | Árvore cartoon de copa arredondada para a vegetação.
sprites/bush.png | 512 x 512 px | Arbusto de folhagem arredondada para decoração.
sprites/flowers.png | 512 x 512 px | Tufinho de flores coloridas para decoração.
sprites/rock.png | 512 x 512 px | Pedra cinza de forma irregular para decoração e obstáculos.
sprites/cloud.png | 512 x 512 px | Nuvem branca fofa para elementos decorativos aéreos.
sprites/fan_blades.png | 512 x 512 px | Hélice de três pás em vista superior, com eixo no centro para rotação.
sprites/wind_streak.png | 512 x 512 px | Faixa horizontal de vento com pontas dissolvidas em transparência.
sprites/wind_swirl.png | 512 x 512 px | Espirais de vento para efeitos de fluxo de ar.
sprites/dust_puff.png | 512 x 512 px | Poeira bege difusa para impactos e movimento.
sprites/splash.png | 512 x 512 px | Respingos turquesa para impactos na água.
sprites/sparkle.png | 512 x 512 px | Estrela de brilho de quatro pontas para efeitos de destaque.
sprites/arrow_chevron.png | 512 x 512 px | Seta dupla branca para indicações de direção.
sky/skybox_day.png | 2048 x 1024 px | Panorama equiretangular 360 graus do céu diurno com nuvens e horizonte claro.
ui/icon.png | 1024 x 1024 px | Ícone de aplicativo com bola de golfe e bandeira de buraco sobre gramado.
ui/cover.png | 1920 x 1080 px | Capa de paisagem com cena tridimensional de minigolfe, ventilador, bola, rampas e bandeira.

OBSERVAÇÕES DE INTEGRAÇÃO
- Texturas quadradas: RGB, padrões construídos para repetição nas duas direções, com bordas opostas conferidas por comparação de pixels.
- dirt_side.png: continuidade apenas no eixo horizontal, conforme a descrição específica; o topo de grama e a base de terra são deliberadamente diferentes.
- ball_texture.png, bumper_texture.png e skybox_day.png: projeção equiretangular, continuidade no eixo horizontal. Use repetição horizontal e ajuste vertical conforme a malha.
- Os 13 sprites são PNG RGBA de 512 x 512; todos têm alfa 0 nos quatro cantos e ao longo de toda a borda. Efeitos suaves possuem transparência parcial intencional.
- A hélice fan_blades.png tem três pás simétricas e o cubo central como pivô para rotação.
- As imagens de interface são artes rasterizadas; não há modelos 3D, arquivos-fonte ou outros formatos no pacote.

CONTROLE DE QUALIDADE
- 31 PNGs reais, decodificáveis, todos com nomes e dimensões exatos.
- 13 sprites com fundo transparente validado por canal alfa. Texturas e artes opacas.
- Continuidade de bordas das texturas e do panorama conferida nos eixos aplicáveis.
- Inspeção visual dos materiais, sprites e artes de interface.
- Todos os 31 itens foram produzidos. Nenhum placeholder ou arquivo faltante.
