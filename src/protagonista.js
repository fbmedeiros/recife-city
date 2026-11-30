// Protagonista com corpo de verdade: esqueleto de 65 ossos, pele com relevo e animações (Quaternius, Universal Base
// Characters + Universal Animation Library, CC0, em public/personagens). O boneco de caixas (models.js) continua
// existindo, invisível: o resto do jogo mexe nas peças dele (passinho, pulo, barco, carro, colisão), e o corpo novo
// é filho dele, então herda posição, giro e visibilidade. A animação sai do estado do jogador (parado, andando,
// correndo, no pique, no ar, dançando, sentado no barco, nadando). ?bonecovelho volta ao boneco de caixas.
// O corpo é afinado para gente normal (roupas.js). A roupa é recortada do próprio corpo pelos ossos e presa no mesmo
// esqueleto: em cima regata, camiseta, camisa de botão, bata ou vestido (lisa, florida, listras ou chita); embaixo
// bermuda, short, calça ou saia comprida; nos pés tênis, sapato, chinelo de dedo ou sandália (cores.roupa).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { prepararCorpo, tDoVertice, uniformsEstampa, ligaEstampa, EST_VERT, EST_VERT_MAIN, EST_FRAG, fazerSaia, fazerSolas, fazerGola, guardaMaos, maosRelaxadas } from './roupas.js';

const ALTURA = 1.75;
// pele: a textura do kit é um moreno médio (média ~#a87450 nos dois corpos). O tom por cima leva a luminância da
// pele à do tom escolhido (razão em linear; a cor do material passa de 1 quando é para clarear): galego claro,
// Dandara retinta. Do matiz, só 25% da diferença: razão cheia por canal subia o azul 3,7× contra 2× do vermelho e
// a pele clara ficava cinzenta; assim fica o calor natural da textura
const PELE_MEDIA = [0.392, 0.174, 0.080], LUM = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const LUM_MEDIA = LUM(...PELE_MEDIA);
const _pele = new THREE.Color();
// o boneco do jogador (o último que recebeu attach): os NPCs de perto viram a cabeça para ele (corpos.js)
let jogador = null;
export const jogadorMesh = () => jogador;

export function tintaPele(hex, alvo) {
  _pele.set(hex);
  // expoente 0,8: comprime os extremos (retinto não vira breu e perde o rosto; o claro não estoura)
  const L = (LUM(_pele.r, _pele.g, _pele.b) / LUM_MEDIA) ** 0.8, m = 0.25;
  const k = (i, v) => L * (1 + m * (v / PELE_MEDIA[i] / L - 1));
  return alvo.setRGB(k(0, _pele.r), k(1, _pele.g), k(2, _pele.b));
}
// o que cada peça cobre: osso principal do vértice e, nos membros, até onde ao longo do osso (0 = começo, 1 = fim)
const TRONCO = /^(spine_0[123]|clavicle_[lr])$/;
// barra: camiseta, camisa e bata descem um pouco no quadril (barra solta por fora da bermuda); y = altura do
// vértice acima do osso do quadril, em fração da altura do corpo
const COBRE = {
  regata: (n) => TRONCO.test(n),
  camiseta: (n, t, y) => TRONCO.test(n) || (/^upperarm_/.test(n) && t < 0.5) || (n === 'pelvis' && y > 0.012),
  bata: (n, t, y) => TRONCO.test(n) || (n === 'pelvis' && y > -0.01) || (/^upperarm_/.test(n) && t < 0.62),
  vestido: (n) => TRONCO.test(n),
  bermuda: (n, t) => /^(pelvis|thigh_[lr])$/.test(n) || (/^calf_/.test(n) && t < 0.06),
  short: (n, t) => n === 'pelvis' || (/^thigh_/.test(n) && t < 0.42),
  calca: (n) => /^(pelvis|thigh_[lr]|calf_[lr])$/.test(n),
  saia: (n) => n === 'pelvis',
  pe: (n) => /^(foot_[lr]|ball_[lr])$/.test(n),
};
COBRE.camisa = COBRE.camiseta;
COBRE.camisa = (n, t, y) => COBRE.camiseta(n, t, y) || (n === 'pelvis' && y > 0.004);
// folga de cada peça (quanto a malha da roupa sai da pele, em metros), por osso e altura no osso: a bermuda abre
// até o joelho (boca larga), a camisa folga mais embaixo e cai solta por cima da bermuda
const INFLA = {
  regata: () => 0.012,
  camiseta: (n) => (n === 'pelvis' ? 0.034 : n === 'spine_01' ? 0.026 : /^upperarm_/.test(n) ? 0.02 : 0.018),
  camisa: (n) => (n === 'pelvis' ? 0.042 : n === 'spine_01' ? 0.034 : n === 'spine_02' ? 0.028 : /^upperarm_/.test(n) ? 0.026 : 0.022),
  bata: (n) => (n === 'pelvis' ? 0.05 : n === 'spine_01' ? 0.04 : 0.028),
  vestido: () => 0.014,
  bermuda: (n, t) => (/^thigh_/.test(n) ? 0.02 + 0.045 * t : /^calf_/.test(n) ? 0.065 : 0.022),
  short: (n, t) => (/^thigh_/.test(n) ? 0.018 + 0.03 * t : 0.02),
  calca: (n, t) => (/^thigh_/.test(n) ? 0.02 + 0.01 * t : /^calf_/.test(n) ? 0.026 : 0.02),
  saia: () => 0.012, pe: () => 0.01,
};

// recorta do corpo os triângulos que têm algum vértice com osso principal da peça. Cada vértice diz se é da peça
// (atributo veste, 0 ou 1) e o shader corta a barra onde a interpolação passa de 0,5: linha que passa pelo meio das
// arestas, em vez da escadinha de triângulos inteiros. O osso principal muda meio aos saltos de um vértice para o
// outro (pesos do modelo), então o 0/1 é alisado sobre a malha antes (média com os vizinhos, algumas voltas, com os
// vértices repetidos na costura da textura soldados pela posição): a barra sai numa curva limpa, sem cara de rasgada
function alisa(pos, idx, val, voltas = 10) {
  const id = new Int32Array(pos.count), mapa = new Map(); let n = 0;
  for (let v = 0; v < pos.count; v++) { const k = `${Math.round(pos.getX(v) * 1e4)},${Math.round(pos.getY(v) * 1e4)},${Math.round(pos.getZ(v) * 1e4)}`; let i = mapa.get(k); if (i === undefined) { i = n++; mapa.set(k, i); } id[v] = i; }
  const viz = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) for (let q = 0; q < 3; q++) { const a = id[idx[t + q]], b = id[idx[t + (q + 1) % 3]]; if (a !== b) { viz[a].add(b); viz[b].add(a); } }
  let x = new Float32Array(n); for (let v = 0; v < pos.count; v++) x[id[v]] = Math.max(x[id[v]], val[v]);
  for (let k = 0; k < voltas; k++) { const y = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (const j of viz[i]) s += x[j]; y[i] = viz[i].size ? 0.5 * x[i] + 0.5 * s / viz[i].size : x[i]; } x = y; }
  return Float32Array.from(id, (i) => x[i]);
}
function peca(body, E, tipo, mat) {
  const g = body.geometry, pos = g.attributes.position, nor = g.attributes.normal;
  const idx = g.index.array, main = new Uint8Array(pos.count), cobre = COBRE[tipo], folga = INFLA[tipo] || (() => 0.013);
  const yPel = E.ossos[E.idx.pelvis]?.y ?? 0, infla = new Float32Array(pos.count), esc = 1.75 / E.H; // E em unidades do modelo
  for (let v = 0; v < pos.count; v++) {
    const n = E.nomes[E.dom[v]], t = tDoVertice(E, v);
    main[v] = cobre(n, t, (E.pos[v * 3 + 1] - yPel) / E.H) ? 1 : 0; infla[v] = folga(n, t) / esc;
  }
  const veste = alisa(pos, idx, main), keep = [];
  for (let t = 0; t < idx.length; t += 3) if (veste[idx[t]] >= 0.5 || veste[idx[t + 1]] >= 0.5 || veste[idx[t + 2]] >= 0.5) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  const ng = g.clone(), p = ng.attributes.position;
  ng.setAttribute('veste', new THREE.BufferAttribute(veste, 1));
  comShader(mat, true);
  for (let v = 0; v < p.count; v++) { const d = infla[v]; p.setXYZ(v, p.getX(v) + nor.getX(v) * d, p.getY(v) + nor.getY(v) * d, p.getZ(v) + nor.getZ(v) * d); }
  ng.setIndex(keep);
  const m = new THREE.SkinnedMesh(ng, mat);
  m.bind(body.skeleton, body.bindMatrix);
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  return m;
}
// Cabelo crespo feito aqui (o kit só tem liso): 'cacheado' é uma touca de cachos rente à cabeça, 'black' o black
// power, volumoso. Casca de esfera ajustada à caixa da cabeça, cortada na testa, acima das orelhas e na nuca, com a
// superfície ondulada (cachos) e textura de cachos pintada. 'trancas' é a touca rente (a raiz trançada) mais umas
// quarenta tranças finas caindo dos lados e de trás até o ombro (tubo com gomos, um a um). Presa ao osso Head; o corpo tem de estar na pose de
// descanso (bind) com matrixWorld em dia. cabeca = caixa da cabeça no mundo; frente = direção do rosto (horizontal)
let texCachos = null;
function cachos() {
  if (texCachos) return texCachos;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#8a8a8a'; x.fillRect(0, 0, 128, 128);
  let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 700; i++) {
    const px = r() * 128, py = r() * 128, rr = 1.5 + r() * 3, a0 = r() * 6.3;
    x.lineWidth = 1.2 + r(); x.strokeStyle = r() < 0.55 ? 'rgba(20,20,20,0.75)' : 'rgba(255,255,255,0.5)';
    x.beginPath(); x.arc(px, py, rr, a0, a0 + 3.5 + r() * 2); x.stroke();
  }
  texCachos = new THREE.CanvasTexture(c); texCachos.wrapS = texCachos.wrapT = THREE.RepeatWrapping; texCachos.repeat.set(4, 3); texCachos.colorSpace = THREE.SRGBColorSpace;
  return texCachos;
}
export function cabeloCrespo(tipo, cabeca, frente, head, cor = '#1b1209') {
  const black = tipo === 'black', c = cabeca.getCenter(new THREE.Vector3()), t = cabeca.getSize(new THREE.Vector3());
  const F = new THREE.Vector3(frente.x, 0, frente.z).normalize(), U = new THREE.Vector3(0, 1, 0), L = new THREE.Vector3().crossVectors(U, F);
  const larg = Math.min(t.x, t.z) / 2; // raio do crânio na horizontal (a caixa em x/z pode ter orelha e nariz)
  const rh = larg * (black ? 1.55 : 1.1), rv = (cabeca.max.y - c.y) * (black ? 1.38 : 1.04);
  const o = c.clone().addScaledVector(U, black ? rv * 0.12 : 0).addScaledVector(F, -larg * (black ? 0.12 : 0.06));
  const g = new THREE.SphereGeometry(1, 44, 30).toNonIndexed(), P = g.attributes.position, N = g.attributes.normal;
  // corte: na frente a linha do cabelo fica alta (testa), dos lados acima da orelha, atrás desce até a nuca
  const corte = (y, z) => (z > 0 ? -0.05 + z * (black ? 0.8 : 0.5) : -0.05 + z * 0.55);
  const keep = [];
  for (let t3 = 0; t3 < P.count; t3 += 3) {
    let y = 0, z = 0; for (let q = 0; q < 3; q++) { y += P.getY(t3 + q) / 3; z += P.getZ(t3 + q) / 3; }
    if (y > corte(y, z)) keep.push(t3);
  }
  const pos = new Float32Array(keep.length * 9), nor = new Float32Array(keep.length * 9), uv = new Float32Array(keep.length * 6), v = new THREE.Vector3(), n = new THREE.Vector3();
  const trancas = tipo === 'trancas', amp = black ? 0.07 : trancas ? 0.012 : 0.05;
  keep.forEach((t3, j) => {
    for (let q = 0; q < 3; q++) {
      const i = t3 + q, x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const onda = 1 + amp * Math.sin(x * 23 + 1.3) * Math.sin(y * 21 + 0.7) * Math.sin(z * 19 + 2.1) + amp * 0.5 * Math.sin(x * 47 + y * 43 + z * 41);
      v.copy(o).addScaledVector(L, x * rh * onda).addScaledVector(U, y * rv * onda).addScaledVector(F, z * rh * onda);
      n.set(0, 0, 0).addScaledVector(L, N.getX(i) / rh).addScaledVector(U, N.getY(i) / rv).addScaledVector(F, N.getZ(i) / rh).normalize();
      pos.set([v.x, v.y, v.z], (j * 3 + q) * 3); nor.set([n.x, n.y, n.z], (j * 3 + q) * 3);
      uv.set([Math.atan2(x, z) / Math.PI + 1, y + 1], (j * 3 + q) * 2);
    }
  });
  const partes = [[pos, nor, uv]];
  if (trancas) {
    // tubo-base: cilindro de 5 lados e 12 gomos; cada trança é ele levado para o lugar (raiz na borda da touca,
    // caindo para baixo e um pouco para fora), afinando na ponta
    const tubo = new THREE.CylinderGeometry(1, 1, 1, 5, 12, true).toNonIndexed(), TP = tubo.attributes.position, TU = tubo.attributes.uv;
    let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const raio = rh * 0.075, a = new THREE.Vector3(), b = new THREE.Vector3(), D = new THREE.Vector3(), T = new THREE.Vector3(), w = new THREE.Vector3();
    for (const [fila, passo, sobe] of [[0, 0.16, 0.03], [1, 0.19, 0.2]]) {
      for (let th = 0.95 + fila * 0.08; th < Math.PI * 2 - 0.95; th += passo) {
        const sz = Math.cos(th), sx = Math.sin(th), y0 = Math.min(0.9, corte(0, sz) + sobe), hz = Math.sqrt(1 - y0 * y0);
        T.copy(o).addScaledVector(L, sx * hz * rh).addScaledVector(U, y0 * rv).addScaledVector(F, sz * hz * rh);
        const fora = new THREE.Vector3().addScaledVector(L, sx).addScaledVector(F, sz).normalize();
        D.copy(U).multiplyScalar(-1).addScaledVector(fora, 0.22 + 0.1 * rnd()).normalize();
        a.crossVectors(D, fora).normalize(); b.crossVectors(a, D).normalize();
        const len = rv * (1.55 + 0.45 * rnd()) + (1 - Math.abs(sz)) * 0.02;
        const p2 = new Float32Array(TP.count * 3), n2 = new Float32Array(TP.count * 3), u2 = new Float32Array(TP.count * 2);
        for (let i = 0; i < TP.count; i++) {
          const ss = 0.5 - TP.getY(i), gomo = 0.8 + 0.2 * Math.abs(Math.sin(ss * 12 * Math.PI)), r = raio * gomo * (1 - 0.35 * ss);
          w.set(0, 0, 0).addScaledVector(a, TP.getX(i)).addScaledVector(b, TP.getZ(i));
          p2.set([T.x + D.x * ss * len + w.x * r, T.y + D.y * ss * len + w.y * r, T.z + D.z * ss * len + w.z * r], i * 3);
          w.normalize(); n2.set([w.x, w.y, w.z], i * 3); u2.set([TU.getX(i) * 0.1, ss * 2], i * 2);
        }
        partes.push([p2, n2, u2]);
      }
    }
  }
  const junta = (k, n) => { const out = new Float32Array(partes.reduce((s, p) => s + p[k].length, 0)); let off = 0; for (const p of partes) { out.set(p[k], off); off += p[k].length; } return new THREE.BufferAttribute(out, n); };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', junta(0, 3)); geo.setAttribute('normal', junta(1, 3)); geo.setAttribute('uv', junta(2, 2));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: cachos(), color: cor, roughness: 0.95 }));
  m.name = 'cabelo:' + tipo; m.castShadow = false; m.frustumCulled = false;
  head.attach(m);
  return m;
}
// centro dos olhos (malha 'Eyes' do kit) para saber para onde o rosto aponta
export function frenteDoRosto(raiz, cabeca) {
  const b = new THREE.Box3(), v = new THREE.Vector3();
  raiz.traverse((o) => { if (o.isSkinnedMesh && /eye/i.test(o.name)) for (let i = 0; i < o.geometry.attributes.position.count; i += 7) b.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld)); });
  if (b.isEmpty()) return new THREE.Vector3(0, 0, 1);
  return b.getCenter(v).sub(cabeca.getCenter(new THREE.Vector3())).setY(0).normalize();
}

// shader da peça: corte da barra (veste) e estampa por cima da cor (uniforms em mat.userData.est; roupas.js)
function comShader(mat, veste) {
  const U = mat.userData.est;
  mat.onBeforeCompile = (sh) => {
    if (U) Object.assign(sh.uniforms, U);
    let vs = sh.vertexShader, fs = sh.fragmentShader;
    if (veste) { vs = vs.replace('#include <common>', '#include <common>\nattribute float veste; varying float vVeste;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvVeste = veste;'); fs = fs.replace('#include <common>', '#include <common>\nvarying float vVeste;').replace('#include <map_fragment>', '#include <map_fragment>\n  if (vVeste < 0.5) discard;'); }
    if (U) { vs = vs.replace('#include <common>', '#include <common>\n' + EST_VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + EST_VERT_MAIN); fs = fs.replace('#include <common>', '#include <common>\n' + EST_FRAG).replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = estampa(diffuseColor.rgb, 1.0);'); }
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'peca' + (veste ? '-veste' : '') + (U ? '-est' : '');
}
// tecido: trama fina gerada, para a roupa não ficar com cara de plástico
function tecido(cor, rep = 8) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = cor; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 2) { x.fillStyle = `rgba(0,0,0,${0.05 + 0.03 * Math.sin(i)})`; x.fillRect(0, i, 128, 1); x.fillStyle = 'rgba(255,255,255,0.04)'; x.fillRect(i, 0, 1, 128); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.88, side: THREE.DoubleSide });
}

// carrega e veste o corpo. cores: { regata, bermuda, tenis, cabelo }. Devolve { raiz, mixer, acoes, tri }
// corte da barbearia (barbearia.js / save.outfit.hair) → cabelo do kit. O kit só tem liso: cacheado e black power
// e tranças ('@…') são feitos por cabeloCrespo; careca fica sem
// Corpo feminino (avatar.js). Os dois arquivos de corpo já trazem olhos e sobrancelhas
const CABELOS = {
  m: { short: 'Hair_SimpleParted.gltf', buzz: 'Hair_Buzzed.gltf', curly: '@cacheado', afro: '@black', trancas: '@trancas', longo: 'Hair_SimpleParted.gltf', careca: null },
  f: { short: 'Hair_Long.gltf', curly: 'Hair_Long.gltf', afro: '@black', longo: 'Hair_Long.gltf', trancas: '@trancas', buzz: 'Hair_BuzzedFemale.gltf', careca: null },
};
const CORPO = {
  m: { arq: 'Superhero_Male_FullBody.gltf', sobrancelha: null, altura: ALTURA },
  f: { arq: 'Superhero_Female_FullBody.gltf', sobrancelha: null, altura: 1.66 },
};
// cores: { regata, bermuda, tenis, cabelo, corte, sexo: 'm'|'f', pele: '#hex', barba: bool }
export async function carregarCorpo(cores = {}, anim = 'animacoes-jogo.glb') {
  const loader = new GLTFLoader().setPath('/personagens/');
  const load = (f) => (f ? new Promise((res, rej) => loader.load(f, res, undefined, rej)) : Promise.resolve(null));
  const sexo = cores.sexo === 'f' ? 'f' : 'm', K = CORPO[sexo], tab = CABELOS[sexo];
  const corte = cores.corte in tab ? tab[cores.corte] : sexo === 'f' ? 'Hair_Long.gltf' : 'Hair_Buzzed.gltf';
  const barbaArq = sexo === 'm' && cores.barba ? 'Hair_Beard.gltf' : null;
  const crespo = corte?.startsWith('@') ? corte.slice(1) : null; // feito aqui (cabeloCrespo), não vem de arquivo
  const [corpo, cabelo, barba, sobrancelha, anims] = await Promise.all([K.arq, crespo ? null : corte, barbaArq, K.sobrancelha, anim].map(load));
  const raiz = corpo.scene;
  let body = null;
  raiz.traverse((o) => { if (o.isSkinnedMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count) body = o; } });
  // cabelo, barba e sobrancelha vêm presos ao osso da cabeça de outro esqueleto: liga aos ossos do corpo pelo nome
  const porNome = {}; body.skeleton.bones.forEach((b) => (porNome[b.name] = b));
  for (const extra of [cabelo, barba, sobrancelha].filter(Boolean)) {
    const ms = []; extra.scene.traverse((o) => { if (o.isSkinnedMesh) ms.push(o); });
    for (const m of ms) {
      const sk = new THREE.Skeleton(m.skeleton.bones.map((b) => porNome[b.name] || b), m.skeleton.boneInverses);
      m.removeFromParent(); body.parent.add(m); m.bind(sk, m.bindMatrix); m.castShadow = true; m.frustumCulled = false;
      // a textura do cabelo vem cinza (o kit tinge no shader)
      for (const mt of [m.material].flat()) { mt.color?.set(cores.cabelo || '#3a2a20'); if (mt.transparent) mt.alphaTest = 0.4; }
    }
  }
  // pele no tom escolhido (igual aos NPCs em corpos.js)
  if (cores.pele) tintaPele(cores.pele, body.material.color);
  // corpo de gente normal (afinado; morphs magro e barriga ficam em 0 no protagonista)
  const E = prepararCorpo(body, sexo);
  raiz.updateMatrixWorld(true); body.skeleton.update();
  // roupa: cores.roupa = { top, estampa, bottom, pes, cor2 }; sem ela, regata, bermuda e tênis
  const R = { top: 'regata', estampa: null, bottom: 'bermuda', pes: 'tenis', cor2: null, ...(cores.roupa || {}) };
  const cor = { top: cores.regata || '#f4f1ea', bottom: cores.bermuda || '#2f4f7a', pes: cores.tenis || '#eeeeea' };
  const veste = (tipo, c, opts = {}) => {
    const m = tecido(c, opts.rep || 8);
    if (opts.rough) m.roughness = opts.rough;
    if (opts.est) { m.userData.est = uniformsEstampa(E); ligaEstampa(m.userData.est, R.estampa, R.cor2, R.top === 'camisa'); }
    if (opts.saia) { comShader(m, false); const s = new THREE.SkinnedMesh(fazerSaia(body, opts.longa), m); s.bind(body.skeleton, body.bindMatrix); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; s.name = tipo; body.parent.add(s); return s; }
    const r = peca(body, E, tipo, m); r.name = tipo; body.parent.add(r); return r;
  };
  const top = COBRE[R.top] ? R.top : 'regata';
  veste(top, cor.top, { est: true });
  if (top === 'vestido') veste('vestido-saia', cor.top, { est: true, saia: true });
  else if (R.bottom === 'saia') { veste('saia', cor.bottom); veste('saia-longa', cor.bottom, { saia: true, longa: true }); }
  else veste(COBRE[R.bottom] ? R.bottom : 'bermuda', cor.bottom);
  if (R.pes === 'chinelo' || R.pes === 'sandalia') fazerSolas(body, R.pes, cor.pes);
  else { veste('pe', cor.pes, R.pes === 'sapato' ? { rep: 4, rough: 0.42 } : { rep: 4 }); fazerSolas(body, R.pes === 'sapato' ? 'sapato' : 'tenis', cor.pes); } // pé pintado na cor do calçado + casca com forma em volta
  if (top === 'camisa') fazerGola(body, tecido(cor.top));
  const maos = guardaMaos(body.skeleton.bones); // pose do modelo (mão aberta), antes de qualquer animação
  const box = new THREE.Box3().setFromObject(raiz);
  raiz.scale.setScalar(K.altura / (box.max.y - box.min.y));
  const mixer = new THREE.AnimationMixer(raiz), acoes = {};
  for (const c of anims.animations) acoes[c.name] = mixer.clipAction(c);
  let tri = 0; raiz.traverse((o) => { if (o.isMesh) tri += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  // pose de descanso guardada para prender acessórios: matriz de cada osso e a caixa da cabeça, no espaço do pai da
  // raiz (a raiz ainda está solta na origem, então o espaço do mundo é esse)
  raiz.updateMatrixWorld(true);
  const ossoRest = {}; for (const b of body.skeleton.bones) ossoRest[b.name] = b.matrixWorld.clone();
  const cabeca = new THREE.Box3(), v = new THREE.Vector3(), si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight;
  const iHead = body.skeleton.bones.findIndex((b) => b.name === 'Head');
  for (let i = 0; i < si.count; i++) {
    let b = 0, w = -1; for (let k = 0; k < 4; k++) { const ww = sw.getComponent(i, k); if (ww > w) { w = ww; b = si.getComponent(i, k); } }
    if (b === iHead) cabeca.expandByPoint(body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld));
  }
  if (crespo) cabeloCrespo(crespo, cabeca, frenteDoRosto(raiz, cabeca), body.skeleton.bones[iHead], cores.cabelo || '#3a2a20');
  const bones = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b]));
  // mão solta (as animações fecham em punho): chamar depois de mixer.update
  const relaxa = (k) => maosRelaxadas(bones, maos, k);
  return { raiz, mixer, acoes, tri, ossos: body.skeleton.bones.length, bones, ossoRest, cabeca, relaxa };
}

// Boné/chapéu, óculos e sombrinha da loja: o boneco de caixas (models.js) já os desenha como filhos do tronco dele,
// depois da cabeça. Aqui cada peça é copiada (mesma geometria e cor) e presa num osso do corpo novo: chapéu e óculos
// na cabeça (com a posição e o tamanho ajustados da cabeça de caixa para a cabeça nova), a sombrinha no peito, do
// lado direito, onde o boneco a carrega. Refeito a cada troca na loja.
const _T = new THREE.Matrix4(), _S = new THREE.Matrix4(), _A = new THREE.Matrix4();
export function acessorios(C, host) {
  for (const a of C.acess || []) a.removeFromParent();
  for (const o of C.acessOrig || []) o.visible = true; // os originais (no boneco de caixas) voltam a aparecer
  C.acess = []; C.acessOrig = [];
  const u = host?.userData; if (!u?.upper || !u.head) return;
  // acessórios: o que foi pendurado no tronco depois da cabeça, e o que foi posto na própria cabeça depois do
  // rosto e do cabelo (capacete, véu, moicano: estes vão sempre para o osso da cabeça)
  const fixos = u.head.userData.fixos ?? u.head.children.length;
  const daCabeca = new Set(u.head.children.slice(fixos));
  const itens = [...u.upper.children.slice(u.upper.children.indexOf(u.head) + 1), ...daCabeca];
  if (!itens.length) return;
  // matriz da peça no espaço do tronco
  // (a cabeça de caixa entra em descanso: só a posição e a escala, sem o giro de olhar em volta daquele quadro)
  const cabecaRest = new THREE.Matrix4().compose(u.head.position, new THREE.Quaternion(), u.head.scale);
  const noTronco = (o) => { const m = new THREE.Matrix4(); let p = o; while (p && p !== u.upper) { p.updateMatrix(); m.premultiply(p === u.head ? cabecaRest : p.matrix); p = p.parent; } return m; };
  // cabeça de caixa no espaço do tronco (em descanso o tronco coincide com o boneco)
  const hb = new THREE.Box3(), tmp = new THREE.Box3();
  for (const f of u.head.children.slice(0, fixos)) f.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); o.updateMatrix(); tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrix).applyMatrix4(cabecaRest); hb.union(tmp); } });
  // alinha as duas cabeças pelo topo e pela frente do rosto (a de caixa inclui pescoço e cabelo, então o centro
  // dela fica em outro lugar), com a escala pela largura
  const bc = hb.getCenter(new THREE.Vector3()), nc = C.cabeca.getCenter(new THREE.Vector3());
  const s = (C.cabeca.max.x - C.cabeca.min.x) / Math.max(0.05, hb.max.x - hb.min.x);
  for (const o of itens) {
    o.updateMatrix();
    // altura da peça no espaço do tronco: tudo acima de 1,6 m é de cabeça (chapéu, óculos); senão, do peito (sombrinha)
    const lb = new THREE.Box3(); o.traverse((q) => { if (q.isMesh) { q.geometry.computeBoundingBox(); tmp.copy(q.geometry.boundingBox); lb.union(tmp.applyMatrix4(noTronco(q))); } });
    const naCabeca = daCabeca.has(o) || lb.min.y > 1.6; // o cabo da sombrinha começa no ombro (~1,4 m)
    const osso = naCabeca ? 'Head' : 'spine_03';
    if (!C.bones[osso]) continue;
    // T: da cabeça de caixa para a cabeça nova (no peito, só a escala da altura)
    // chapéu (peça toda acima de 1,73 m) sobe a altura de um cabelo: a cabeça de caixa mede com o cabelo, a nova não
    if (naCabeca) _T.makeTranslation(nc.x, C.cabeca.max.y + (!daCabeca.has(o) && lb.min.y > 1.73 ? 0.04 : 0), C.cabeca.max.z).multiply(_S.makeScale(s, s, s)).multiply(_A.makeTranslation(-bc.x, -hb.max.y, -hb.max.z));
    else _T.makeScale(0.95, 0.95, 0.95);
    const W = new THREE.Group();
    W.matrixAutoUpdate = false;
    W.matrix.copy(C.ossoRest[osso]).invert().multiply(_T).multiply(noTronco(o));
    const c = o.clone(); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1); c.visible = true;
    c.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.visible = true; } });
    W.add(c); C.bones[osso].add(W); C.acess.push(W);
    o.visible = false; C.acessOrig.push(o); // a cópia vai na cabeça/peito do corpo novo; o original some
  }
}

// controle do protagonista no jogo
export function protagonista() {
  const desligado = typeof location !== 'undefined' && /bonecovelho/.test(location.search);
  let C = null, host = null, atual = null, cores = null, carregando = null;
  const esconderCaixas = (m) => { for (const o of m.children) if (o !== C?.raiz) o.visible = false; };
  const mostrarCaixas = (m) => { for (const o of m.children) if (o !== C?.raiz) o.visible = true; };
  const tocar = (nome, ts = 1, fade = 0.2) => {
    const a = C.acoes[nome]; if (!a) return;
    a.timeScale = ts;
    if (a === atual) return;
    a.reset().fadeIn(fade).play(); atual?.fadeOut(fade); atual = a;
  };
  const api = {
    // prende o corpo no boneco (de novo a cada troca de roupa na barbearia/loja)
    attach(mesh, outfit = {}) {
      host = mesh; jogador = mesh;
      if (desligado) return;
      const novas = { regata: outfit.stripes || outfit.shirt, bermuda: outfit.pants, tenis: outfit.shoes, cabelo: outfit.hairColor, corte: outfit.hair, sexo: outfit.sexo, pele: outfit.skin, barba: !!outfit.barba, roupa: outfit.roupa || null };
      const mudou = JSON.stringify(novas) !== JSON.stringify(cores);
      cores = novas;
      if (C && !mudou) { mesh.add(C.raiz); esconderCaixas(mesh); acessorios(C, mesh); return; }
      const pedido = (carregando = carregarCorpo(cores).then((c) => {
        if (pedido !== carregando) return; // chegou outra troca de roupa no meio
        if (C) { C.raiz.removeFromParent(); C.mixer.stopAllAction(); }
        C = c; atual = null;
        host.add(C.raiz); esconderCaixas(host); acessorios(C, host);
        if (typeof window !== 'undefined') window.protagonista = { tri: C.tri, ossos: C.ossos, anims: Object.keys(C.acoes) };
      }).catch((e) => { console.warn('protagonista: fica o boneco de caixas', e); if (host) mostrarCaixas(host); }));
    },
    // e: { speed, air, dancing, boat, swim, driving }
    update(dt, e) {
      if (!C || !host) return;
      if (C.raiz.parent !== host) { host.add(C.raiz); esconderCaixas(host); }
      // o resto do jogo mexe na pose do boneco de caixas (ex.: sentado no barco); o corpo novo não herda isso,
      // só posição e giro, então desfaz a escala/pose estranha que a raiz possa ter herdado
      if (e.driving) tocar('Driving_Loop');
      else if (e.boat) tocar('Sitting_Idle_Loop');
      else if (e.swim) e.speed > 0.3 ? tocar('Swim_Fwd_Loop') : tocar('Swim_Idle_Loop');
      else if (e.air) tocar('Jump_Loop', 1, 0.12);
      else if (e.dancing) tocar('Dance_Loop');
      else if (e.speed < 0.3) tocar('Idle_Loop', 1, 0.25);
      else if (e.speed < 5) tocar('Walk_Loop', Math.max(0.6, e.speed / 1.6), 0.2);   // passada acompanha a velocidade
      else if (e.speed < 7) tocar('Jog_Fwd_Loop', e.speed / 4.2, 0.2);
      else tocar('Sprint_Loop', e.speed / 8, 0.2);
      C.mixer.update(dt); C.relaxa?.();
    },
  };
  return api;
}
