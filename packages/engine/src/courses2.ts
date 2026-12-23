import type { CourseBlueprint } from './courses.js';

/** Portão vertical padrão que varre um corredor horizontal de 1 célula. */
const gateV = (
  cx: number,
  cz: number,
  speed: number,
  phase = 0,
): [number, number, number, number, number, number, number, number] => [
  cx, cz, 0.21, Math.PI / 2, 0, 0.21, speed, phase,
];

/**
 * Fases 21..40 (9 médias e 11 difíceis, alternadas).
 * Introduzem relevo de verdade: terraços (`plateaus`) e rampas avulsas
 * (`slopes`). A lateral é sólida para quem está embaixo e livre para cair.
 */
export const COURSES_21_40: readonly CourseBlueprint[] = [
  // 21 — Médio · Morro largo no centro: por cima é direto, mas uma hélice varre o topo;
  // os desvios norte (lago) e sul (areia + vento contra) são planos.
  {
    id: 21,
    name: 'O Morro do Mirante',
    theme: 'meadow',
    archetype: 'ridge',
    par: 4,
    grid: ['.#######.', 'T########', '#########', '########C', '.#######.'],
    chamfers: [[1, 0, 'NW'], [7, 0, 'NE'], [1, 4, 'SW'], [7, 4, 'SE']],
    slopes: [
      [3, 1, 1, 0, 0, 1], [3, 2, 1, 0, 0, 1], [3, 3, 1, 0, 0, 1],
      [5, 1, 1, 0, 1, 0], [5, 2, 1, 0, 1, 0], [5, 3, 1, 0, 1, 0],
    ],
    plateaus: [[4, 1, 1], [4, 2, 1], [4, 3, 1]],
    sweepers: [[4, 2, 1.9, 1, 4]],
    walls: [[8, 3.12, 8, 4]],
    bumpers: [[7.3, 2.2, 0.42], [4.5, 1.35, 0.42], [4.5, 3.65, 0.42]],
    surfaces: [[4, 0, 'water', 0.7], [6, 0, 'sand', 0.5], [5, 4, 'sand', 0.5]],
    fans: [[3, 4, -1, 0, 7.5]],
  },

  // 22 — Médio · Espiral de caramelo: chanfros em todas as curvas premiam a
  // tacada forte; gelo e portão guardam o miolo.
  {
    id: 22,
    name: 'O Caracol de Caramelo',
    theme: 'candy',
    archetype: 'dogleg',
    par: 6,
    grid: ['T######', '......#', '#####.#', '#.C##.#', '#.....#', '#######'],
    chamfers: [
      [6, 0, 'NE'], [6, 5, 'SE'], [0, 5, 'SW'], [0, 2, 'NW'], [4, 2, 'NE'], [4, 3, 'SE'],
    ],
    boosts: [[2, 0, 1, 0, 14], [6, 2, 0, 1, 14]],
    movingWalls: [gateV(3.5, 5.5, 1.5)],
    surfaces: [[0, 4, 'sand', 0.9], [2, 2, 'ice', 0.18], [3, 2, 'ice', 0.18]],
  },

  // 23 — Médio · Rio com duas pontes: norte com comporta, sul com turbo e vento
  // empurrando para a água; hélice vigia a chegada.
  {
    id: 23,
    name: 'As Pontes do Entardecer',
    theme: 'sunset',
    archetype: 'arena',
    par: 4,
    grid: ['.#########.', '###########', 'T#########C', '###########', '.#########.'],
    chamfers: [[1, 0, 'NW'], [9, 0, 'NE'], [1, 4, 'SW'], [9, 4, 'SE']],
    surfaces: [
      [5, 0, 'water', 0], [5, 2, 'water', 0], [5, 4, 'water', 0],
      [9, 1, 'sand', 0.55], [9, 3, 'sand', 0.55],
    ],
    movingWalls: [[5.5, 1.5, 0.22, Math.PI / 2, 0, 0.26, 1.4, 0]],
    boosts: [[4, 3, 1, 0, 13.5]],
    fans: [[6, 3, 0, -1, 6.5]],
    sweepers: [[7, 2, 2.6, 0.9, 2]],
    walls: [[9.95, 1.7, 9.95, 3.3]],
    bumpers: [[3.2, 2.5, 0.5], [5.5, 3.5, 0.5]],
  },

  // 24 — Difícil · Três câmaras em S: salão de entrada, câmara da hélice e a
  // rampa do sarcófago voltando para o oeste.
  {
    id: 24,
    name: 'O Desfiladeiro das Múmias',
    theme: 'desert',
    archetype: 'dogleg',
    par: 6,
    grid: ['T###.....', '####.....', '..##.####', '..#######', '..##.####', '.......##', '...#C####'],
    chamfers: [[3, 0, 'NE'], [8, 2, 'NE'], [8, 6, 'SE'], [2, 4, 'SW'], [3, 6, 'SW']],
    movingWalls: [gateV(4.5, 3.5, 1.55)],
    sweepers: [[6, 3, 2.3, -0.95, 2]],
    ramps: [[7, 6, -1, 0, 0.95]],
    walls: [[0, 1, 1.4, 1]],
    surfaces: [
      [2, 4, 'sand', 0.5], [3, 1, 'sand', 0.9], [5, 4, 'water', 0.6], [8, 2, 'water', 0.8],
      [3, 6, 'sand', 0.5],
    ],
    bumpers: [[8.4, 4.6, 0.42]],
  },

  // 25 — Médio · Salão espelhado: quase tudo é gelo, então o jogo é calcular a
  // tabela nos espelhos neon e parar na única faixa de areia.
  {
    id: 25,
    name: 'Os Espelhos de Gelo',
    theme: 'glacier',
    archetype: 'pinball',
    par: 4,
    grid: ['.######.', 'T######.', '########', '.######C', '.######.'],
    chamfers: [[1, 0, 'NW'], [6, 0, 'NE'], [1, 4, 'SW'], [6, 4, 'SE']],
    superWalls: [[2.5, 1.25, 3.2, 0.55], [3.0, 3.85, 3.8, 3.05], [5.2, 1.0, 5.2, 2.4], [6.95, 3.06, 6.95, 4]],
    surfaces: [
      [1, 1, 'ice', 0.1], [2, 1, 'ice', 0.1], [3, 1, 'ice', 0.1], [4, 1, 'ice', 0.1],
      [2, 2, 'ice', 0.1], [3, 2, 'ice', 0.1], [5, 2, 'ice', 0.1],
      [2, 3, 'ice', 0.1], [3, 3, 'ice', 0.1], [4, 3, 'ice', 0.1], [5, 3, 'ice', 0.1],
      [4, 2, 'water', 0.9], [6, 3, 'sand', 0.35],
    ],
    bumpers: [[2.0, 3.0, 0.45], [6.3, 1.5, 0.45]],
  },

  // 26 — Difícil · Escadaria em dois lances em volta do pátio: sobe pelo oeste,
  // dobra no norte e salta do terraço mais alto para dentro do pátio.
  {
    id: 26,
    name: 'A Escadaria do Templo',
    theme: 'desert',
    archetype: 'ridge',
    par: 5,
    grid: ['#####', '#####', '#####', '#C###', '###T.'],
    chamfers: [[0, 4, 'SW'], [0, 0, 'NW'], [4, 0, 'NE'], [4, 3, 'SE']],
    walls: [[1, 1, 1, 4], [1, 4, 4, 4], [1, 1, 2.5, 1]],
    slopes: [[0, 3, 0, -1, 0, 0.7], [1, 0, 1, 0, 0.7, 1.4]],
    plateaus: [
      [0, 2, 0.7], [0, 1, 0.7], [0, 0, 0.7],
      [2, 0, 1.4], [3, 0, 1.4], [4, 0, 1.4],
    ],
    surfaces: [[2, 2, 'water', 0.75], [2, 3, 'sand', 0.6], [4, 3, 'sand', 0.6]],
    bumpers: [[3.35, 2.75, 0.45]],
  },

  // 27 — Médio · Uma única roda gigante de 4 pás domina o salão; um escudo na
  // frente do buraco obriga a chegar pelas diagonais.
  {
    id: 27,
    name: 'A Roda da Fortuna',
    theme: 'sunset',
    archetype: 'arena',
    par: 4,
    grid: ['..#####..', '.#######.', 'T#######C', '.#######.', '..#####..'],
    chamfers: [
      [2, 0, 'NW'], [6, 0, 'NE'], [2, 4, 'SW'], [6, 4, 'SE'],
      [1, 1, 'NW'], [7, 1, 'NE'], [1, 3, 'SW'], [7, 3, 'SE'],
    ],
    sweepers: [[4, 2, 5.2, 0.55, 4]],
    walls: [[7.45, 2.12, 7.45, 2.88]],
    surfaces: [[4, 0, 'water', 0.6], [4, 4, 'water', 0.6], [6, 1, 'sand', 0.8], [6, 3, 'sand', 0.8]],
    bumpers: [[2.3, 1.2, 0.42], [2.3, 3.8, 0.42]],
  },

  // 28 — Difícil · Quatro ilhas e dois caminhos de portais: a norte passa pelo
  // poço gravitacional, a sul pelo gelo com hélice.
  {
    id: 28,
    name: 'A Órbita Dupla',
    theme: 'night',
    archetype: 'island',
    par: 5,
    grid: ['T##..####', '###..####', '###..####', '.........', '####.####', '####.###C', '####.####'],
    chamfers: [[8, 0, 'NE'], [0, 2, 'SW'], [0, 6, 'SW'], [8, 4, 'NE'], [8, 6, 'SE']],
    walls: [[1.4, 1, 3, 1], [7.95, 5.1, 7.95, 5.9]],
    portals: [
      [2.6, 0.5, 5.4, 0.5, 0x00e5ff],
      [2.5, 2.45, 0.5, 4.5, 0xff40ff],
      [8.5, 2.45, 5.5, 4.45, 0xffe600],
      [3.5, 6.45, 5.5, 6.5, 0x4dff88],
    ],
    magnets: [[7.0, 1.6, 2.8, 10], [7.2, 5.5, 2.0, -9]],
    sweepers: [[2, 4.5, 2.1, 1.0, 2]],
    surfaces: [
      [1, 5, 'ice', 0.1], [2, 5, 'ice', 0.1], [1, 6, 'ice', 0.1], [2, 6, 'ice', 0.1],
      [3, 4, 'water', 0.8], [8, 4, 'sand', 0.5], [8, 6, 'sand', 0.5],
    ],
  },

  // 29 — Médio · Passarela elevada estreita com hélice no meio. Errou, cai para
  // as galerias laterais: dá para seguir por baixo, só que entre água e areia.
  {
    id: 29,
    name: 'A Crista Gelada',
    theme: 'glacier',
    archetype: 'ridge',
    par: 3,
    grid: ['.########.', 'T########C', '.########.'],
    chamfers: [[1, 0, 'NW'], [8, 0, 'NE'], [1, 2, 'SW'], [8, 2, 'SE']],
    slopes: [[1, 1, 1, 0, 0, 1], [7, 1, 1, 0, 1, 0]],
    plateaus: [[2, 1, 1], [3, 1, 1], [4, 1, 1], [5, 1, 1], [6, 1, 1]],
    sweepers: [[4, 1, 1.55, 1.05, 2]],
    surfaces: [
      [2, 0, 'ice', 0.15], [3, 0, 'ice', 0.15], [5, 0, 'water', 0.85], [7, 0, 'sand', 0.5],
      [3, 2, 'water', 0.85], [5, 2, 'ice', 0.15], [6, 2, 'ice', 0.15], [8, 2, 'sand', 0.6],
    ],
    bumpers: [[8.75, 1.2, 0.4]],
  },

  // 30 — Difícil · Bifurcação: jardim suspenso (turbo + morro íngreme) ou canal
  // baixo (margem do lago + comporta). Chafariz de 4 pás antes do buraco.
  {
    id: 30,
    name: 'O Jardim Suspenso',
    theme: 'meadow',
    archetype: 'fork',
    par: 5,
    grid: ['...#####...', 'T###...###.', '####...###C', '...#####...'],
    chamfers: [[3, 0, 'NW'], [7, 0, 'NE'], [3, 3, 'SW'], [7, 3, 'SE'], [9, 1, 'NE']],
    boosts: [[3, 0, 1, 0, 14]],
    ramps: [[4, 0, 1, 0, 1.2]],
    surfaces: [[4, 3, 'water', 1.2], [2, 1, 'sand', 0.9], [9, 1, 'sand', 0.6], [0, 2, 'sand', 0.6]],
    movingWalls: [gateV(6.2, 3.5, 1.6, 0.6)],
    sweepers: [[8, 1.5, 2.5, 0.8, 4]],
    bumpers: [[2.9, 2.1, 0.45]],
  },

  // 31 — Médio · Montanha-russa: dois morros na ida, retorno em U com chanfros
  // e mais um morro na volta com portão antes do buraco.
  {
    id: 31,
    name: 'A Montanha-Russa de Açúcar',
    theme: 'candy',
    archetype: 'ridge',
    par: 5,
    grid: ['T########', '........#', 'C########'],
    chamfers: [[8, 0, 'NE'], [8, 2, 'SE']],
    ramps: [[1, 0, 1, 0, 0.8], [4, 0, 1, 0, 1.1], [6, 2, -1, 0, 1]],
    boosts: [[7, 2, -1, 0, 14]],
    movingWalls: [gateV(2.5, 2.5, 1.5)],
    surfaces: [[7, 0, 'sand', 1.1], [1, 2, 'sand', 0.9]],
  },

  // 32 — Difícil · Castelo cercado por fosso com quatro pontes: oeste com portão,
  // norte com vento cruzado, sul com turbo e leste livre (a mais longe do tee).
  {
    id: 32,
    name: 'O Fosso do Castelo',
    theme: 'night',
    archetype: 'arena',
    par: 4,
    grid: ['.#######.', '#########', '#########', 'T###C####', '#########', '#########', '.#######.'],
    chamfers: [[1, 0, 'NW'], [7, 0, 'NE'], [1, 6, 'SW'], [7, 6, 'SE']],
    surfaces: [
      [2, 1, 'water', 0], [3, 1, 'water', 0], [5, 1, 'water', 0], [6, 1, 'water', 0],
      [2, 2, 'water', 0], [6, 2, 'water', 0], [2, 4, 'water', 0], [6, 4, 'water', 0],
      [2, 5, 'water', 0], [3, 5, 'water', 0], [5, 5, 'water', 0], [6, 5, 'water', 0],
      [5, 2, 'sand', 0.6], [3, 4, 'sand', 0.6],
    ],
    movingWalls: [[2.5, 3.5, 0.3, Math.PI / 2, 0, 0.18, 1.7, 0]],
    walls: [[3.4, 3.15, 3.4, 3.85]],
    fans: [[4, 1, 1, 0, 6]],
    boosts: [[4, 5, 0, -1, 11]],
    bumpers: [[1.4, 2.0, 0.5], [1.4, 5.0, 0.5], [7.6, 3.5, 0.5]],
  },

  // 33 — Difícil · O buraco fica dentro da cratera: contorne o vulcão, ache uma
  // das três rampas e suba com força suficiente para cair dentro dela.
  {
    id: 33,
    name: 'O Vulcão Adormecido',
    theme: 'desert',
    archetype: 'arena',
    par: 5,
    grid: ['.#####.', '#######', '#######', 'T##C###', '#######', '#######', '.#####.'],
    chamfers: [[1, 0, 'NW'], [5, 0, 'NE'], [1, 6, 'SW'], [5, 6, 'SE']],
    slopes: [[3, 1, 0, 1, 0, 1.1], [3, 5, 0, -1, 0, 1.1], [5, 3, -1, 0, 0, 1.1]],
    plateaus: [
      [2, 2, 1.1], [3, 2, 1.1], [4, 2, 1.1], [2, 3, 1.1],
      [4, 3, 1.1], [2, 4, 1.1], [3, 4, 1.1], [4, 4, 1.1],
    ],
    bumpers: [[2.5, 2.5, 0.42], [4.5, 4.5, 0.42], [1.5, 1.35, 0.45]],
    surfaces: [[1, 5, 'water', 0.8], [5, 1, 'water', 0.8], [5, 5, 'sand', 0.5], [1, 2, 'sand', 0.8]],
  },

  // 34 — Difícil · Pista de bobsled: corredor de gelo em S com chanfros. A bola
  // quase não para, então a força certa vale mais que a mira.
  {
    id: 34,
    name: 'A Pista de Bobsled',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 6,
    grid: ['T#####...', '.....#...', '.#####...', '.#.......', '.########', '........#', '.....C###'],
    chamfers: [
      [5, 0, 'NE'], [5, 2, 'SE'], [1, 2, 'NW'], [1, 4, 'SW'], [8, 4, 'NE'], [8, 6, 'SE'],
    ],
    surfaces: [
      [1, 0, 'ice', 0.12], [2, 0, 'ice', 0.12], [3, 0, 'ice', 0.12], [4, 0, 'ice', 0.12],
      [4, 2, 'ice', 0.12], [3, 2, 'ice', 0.12], [2, 2, 'ice', 0.12],
      [2, 4, 'ice', 0.12], [3, 4, 'ice', 0.12], [5, 4, 'ice', 0.12], [6, 4, 'ice', 0.12],
      [7, 4, 'ice', 0.12], [4, 4, 'water', 1.25], [6, 6, 'sand', 0.6],
    ],
    movingWalls: [gateV(3, 2.5, 1.35)],
    boosts: [[8, 5, 0, 1, 11]],
  },

  // 35 — Médio · Ampulheta: tudo passa pelo gargalo elevado com portão no topo.
  // Do outro lado, um espelho neon protege o buraco.
  {
    id: 35,
    name: 'A Ampulheta do Deserto',
    theme: 'desert',
    archetype: 'arena',
    par: 4,
    grid: ['##.......##', '####...####', 'T#########C', '####...####', '##.......##'],
    chamfers: [
      [1, 0, 'NE'], [3, 1, 'NE'], [1, 4, 'SE'], [3, 3, 'SE'],
      [9, 0, 'NW'], [7, 1, 'NW'], [9, 4, 'SW'], [7, 3, 'SW'],
    ],
    ramps: [[4, 2, 1, 0, 0.95]],
    movingWalls: [gateV(5.5, 2.5, 1.45)],
    superWalls: [[9.3, 2.05, 9.3, 2.95]],
    surfaces: [
      [7, 1, 'sand', 0.6], [7, 3, 'sand', 0.6], [10, 0, 'water', 0.8], [10, 4, 'water', 0.8],
    ],
    bumpers: [[2.4, 2.5, 0.5]],
  },

  // 36 — Difícil · Mesa de bolhas: onze bumpers de tamanhos diferentes, duas
  // esteiras deslizantes e um ímã que ajuda quem passa pela borda certa.
  {
    id: 36,
    name: 'A Fábrica de Bolhas',
    theme: 'candy',
    archetype: 'pinball',
    par: 4,
    grid: ['.#######.', '#########', 'T########', '########C', '#########', '.#######.'],
    chamfers: [[1, 0, 'NW'], [7, 0, 'NE'], [1, 5, 'SW'], [7, 5, 'SE']],
    bumpers: [
      [2.2, 2.2, 0.6], [2.5, 4.0, 0.7], [3.4, 0.9, 0.5], [3.7, 2.9, 0.55], [4.4, 4.9, 0.6],
      [5.0, 1.8, 0.75], [5.4, 3.6, 0.5], [6.4, 0.9, 0.5], [6.6, 2.6, 0.55], [6.9, 4.5, 0.65],
      [8.1, 2.4, 0.42],
    ],
    movingWalls: [
      [4.3, 2.2, 0.3, Math.PI / 2, 0, 0.7, 1.2, 0],
      [7.4, 3.6, 0.28, Math.PI / 2, 0, 0.55, 1.45, 1.4],
    ],
    magnets: [[7.6, 1.3, 2.0, 8.5]],
    walls: [[7.95, 3.08, 7.95, 4]],
    surfaces: [[8, 1, 'sand', 0.6], [8, 4, 'sand', 0.6]],
  },

  // 37 — Difícil · Suba ao platô, contorne a nascente e despenque da cachoeira
  // sem cair na lagoa logo abaixo.
  {
    id: 37,
    name: 'O Salto da Cachoeira',
    theme: 'meadow',
    archetype: 'ridge',
    par: 4,
    grid: ['.......#C', '...######', 'T########', '...######', '.......##'],
    chamfers: [[3, 1, 'NW'], [3, 3, 'SW'], [8, 4, 'SE'], [7, 0, 'NW'], [7, 4, 'SW']],
    slopes: [[2, 2, 1, 0, 0, 1.2]],
    plateaus: [
      [3, 1, 1.2], [4, 1, 1.2], [5, 1, 1.2], [3, 2, 1.2], [4, 2, 1.2],
      [5, 2, 1.2], [3, 3, 1.2], [4, 3, 1.2], [5, 3, 1.2],
    ],
    surfaces: [
      [4, 2, 'water', 0.8], [5, 2, 'water', 0.8], [6, 2, 'water', 0.35],
      [8, 1, 'sand', 0.7], [6, 3, 'sand', 0.6],
    ],
    walls: [[8, 0, 8, 1]],
    fans: [[5, 1, 0, 1, 8]],
    sweepers: [[7, 2, 2.4, -0.85, 2]],
    bumpers: [[3.6, 2.5, 0.42]],
  },

  // 38 — Difícil · Cinturão de asteroides: repulsores entortam toda linha reta.
  // O poço gravitacional ao norte serve de estilingue.
  {
    id: 38,
    name: 'O Cinturão de Asteroides',
    theme: 'night',
    archetype: 'pinball',
    par: 4,
    grid: ['.########.', '##########', 'T#########', '#########C', '##########', '.########.'],
    chamfers: [[1, 0, 'NW'], [8, 0, 'NE'], [1, 5, 'SW'], [8, 5, 'SE']],
    magnets: [
      [2.7, 2.4, 2.2, -8.5], [4.6, 1.4, 1.9, -8.5], [4.7, 4.1, 2.3, -8.5],
      [7.0, 2.8, 2.5, -9.5], [6.5, 0.9, 2.1, 9],
    ],
    walls: [[3.6, 1.7, 3.6, 3.2], [6.1, 3.3, 6.1, 5], [8.95, 2.7, 8.95, 4.2]],
    bumpers: [[3.5, 4.9, 0.6], [5.8, 2.7, 0.5], [8.2, 1.6, 0.6], [8.3, 4.6, 0.5]],
    surfaces: [[9, 1, 'sand', 0.6], [6, 5, 'water', 0.6], [2, 0, 'water', 0.8]],
  },

  // 39 — Difícil · Três trilhos paralelos: três portões em sequência no meio,
  // turbo + morro ao norte, ou o túnel sul com um portal secreto.
  {
    id: 39,
    name: 'O Trem Fantasma',
    theme: 'night',
    archetype: 'fork',
    par: 5,
    grid: ['.########..', '.#......#..', 'T#########C', '.#......#..', '.########..'],
    chamfers: [[1, 0, 'NW'], [8, 0, 'NE'], [1, 4, 'SW'], [8, 4, 'SE']],
    movingWalls: [gateV(3.2, 2.5, 1.3), gateV(5, 2.5, 1.6, 1.5), gateV(6.8, 2.5, 1.9, 3)],
    boosts: [[2, 0, 1, 0, 14.5]],
    ramps: [[3, 0, 1, 0, 1.25]],
    fans: [[4, 4, -1, 0, 8]],
    portals: [[7.4, 4.7, 9.5, 2.5, 0xff40ff]],
    surfaces: [[3, 4, 'ice', 0.15], [5, 4, 'ice', 0.15], [6, 4, 'water', 1.2], [8, 1, 'sand', 0.7]],
  },

  // 40 — Difícil · Final em três atos: salão do portão (com portal arriscado),
  // corredor das hélices gêmeas e o trono, com o buraco dentro do pódio.
  {
    id: 40,
    name: 'O Trono de Jolf',
    theme: 'sunset',
    archetype: 'arena',
    par: 6,
    grid: [
      'T####...#####',
      '#####...#####',
      '#####...##C##',
      '..#.....#####',
      '..#.....#####',
      '..########...',
      '..########...',
    ],
    chamfers: [
      [4, 0, 'NE'], [0, 2, 'SW'], [4, 2, 'SE'], [2, 6, 'SW'], [9, 6, 'SE'],
      [8, 0, 'NW'], [12, 0, 'NE'], [12, 4, 'SE'],
    ],
    walls: [[3.5, 0, 3.5, 0.95]],
    movingWalls: [[3.5, 1.5, 0.24, Math.PI / 2, 0, 0.22, 1.6, 0]],
    portals: [[4.4, 0.55, 8.5, 0.55, 0xffe600]],
    boosts: [[2, 3, 0, 1, 12.5]],
    sweepers: [[4, 5.5, 2.6, 0.9, 2], [7, 5.5, 2.6, -0.9, 2]],
    slopes: [[9, 2, 1, 0, 0, 1], [10, 3, 0, -1, 0, 1]],
    plateaus: [
      [9, 1, 1], [10, 1, 1], [11, 1, 1], [11, 2, 1], [9, 3, 1], [11, 3, 1],
    ],
    surfaces: [
      [1, 1, 'water', 0.9], [2, 6, 'sand', 0.6], [9, 6, 'sand', 0.6],
      [12, 3, 'water', 0.8], [12, 0, 'sand', 0.6],
    ],
    bumpers: [[9.5, 1.5, 0.4], [11.5, 3.5, 0.4]],
  },
];
