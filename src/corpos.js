// Corpo com esqueleto para os NPCs de perto. Cada pessoa continua sendo o boneco de caixas de models.js: os módulos
// posam as juntas dele (userData.legL, armR, upper, head…) e chamam animatePerson como sempre. Quem está a até ~35 m
// da câmera (no máximo 16 pessoas) ganha um corpo humano com esqueleto (Quaternius, CC0, public/personagens), tirado
// de um conjunto reaproveitado: as peças de caixa somem e, a cada quadro, a pose das juntas de caixa é copiada para os
// ossos (coxa, canela, braço, antebraço, tronco, cabeça). Dança, dominó, capoeira e o resto continuam valendo.
// O que os módulos penduram depois no boneco (pandeiro, véu) continua visível, preso na junta de caixa.
// A roupa é uma malha só por pessoa, com uma cor por região do corpo (tronco, braço, antebraço, quadril/coxa,
// canela, pé), ligada ou desligada conforme o visual (camisa, regata, manga, vestido, calça, bermuda, saia, chinelo).
// O corpo é de gente normal (roupas.js: afinado, e cada pessoa magra, normal ou com barriguinha), com estampa na
// parte de cima (florida, listras, chita), saia comprida, chinelo de dedo, sandália e sapato.
// ?semgentereal desliga.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkel } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { acessorios, tintaPele, jogadorMesh, cabeloCrespo, frenteDoRosto } from './protagonista.js';
import { prepararCorpo, tDoVertice, porteNaMalha, uniformsEstampa, ligaEstampa, EST_VERT, EST_VERT_MAIN, EST_FRAG, fazerSaia, fazerSolas } from './roupas.js';
// peças penduradas no tronco e na cabeça: se o número muda (um módulo pôs chapéu, véu...), recopia os acessórios
const nPecas = (u) => (u.upper?.children.length || 0) + (u.head?.children.length || 0) * 1000;

const RAIO = 35, RAIO_SAI = 42, MAX = 16;
const DESLIGADO = typeof location !== 'undefined' && /semgentereal/.test(location.search);
const PESSOAS = new Set();
// animatePerson (models.js) avisa que a pessoa está só andando neste quadro: o corpo novo usa a animação de verdade
// (parado, andar, trote) em vez de copiar o passo do boneco. Guarda o que ele pôs nos braços: se o módulo mexer nos
// braços depois (celular, sacola), os braços continuam copiados do boneco.
export function marcarAndar(u, speed) {
  u.__andarQ = quadro; u.__vel = speed;
  u.__aL = u.armL.rotation.x; u.__aR = u.armR.rotation.x; u.__eL = u.elbowL.rotation.x; u.__eR = u.elbowR.rotation.x;
}
export function registrarPessoa(g) { if (!DESLIGADO && !g.userData.look?.player) PESSOAS.add(g); }

// regiões da roupa pelo osso principal do vértice e, no braço e na coxa, pela altura no osso (manga curta, short):
// 0 tronco, 1 braço de cima, 2 braço de baixo, 3 antebraço, 4 quadril e coxa de cima, 5 coxa de baixo, 6 canela,
// 7 pé; 8 = fora (mão, pescoço, cabeça). As 4 primeiras são "de cima" (recebem a estampa)
const NREG = 9, FORA = 8;
function regiaoDe(nome, t) {
  if (/^(spine_0[123]|clavicle_[lr])$/.test(nome)) return 0;
  if (/^upperarm_/.test(nome)) return t < 0.5 ? 1 : 2;
  if (/^lowerarm_/.test(nome)) return 3;
  if (nome === 'pelvis') return 4;
  if (/^thigh_/.test(nome)) return t < 0.42 ? 4 : 5;
  if (/^calf_/.test(nome)) return 6;
  if (/^(foot|ball)_/.test(nome)) return 7;
  return -1;
}
const BASE = {
  m: { corpo: 'Superhero_Male_FullBody.gltf', altura: 1.74, cabelos: { curto: 'Hair_SimpleParted.gltf', raspado: 'Hair_Buzzed.gltf', barba: 'Hair_Beard.gltf' } },
  f: { corpo: 'Superhero_Female_FullBody.gltf', altura: 1.64, cabelos: { longo: 'Hair_Long.gltf', coque: 'Hair_Buns.gltf', raspado: 'Hair_BuzzedFemale.gltf' } },
};
// estilo de cabelo do boneco de caixas → cabelo do kit
const CABELO = {
  m: { short: 'curto', buzz: 'raspado', curly: 'cacheado', afro: 'black', careca: null, long: 'curto', longo: 'curto', bun: 'curto', rabo: 'curto', trancas: 'trancas' },
  f: { long: 'longo', longo: 'longo', bun: 'coque', rabo: 'longo', trancas: 'trancas', afro: 'black', curly: 'longo', short: 'raspado', buzz: 'raspado', careca: null },
};

const loader = new GLTFLoader().setPath('/personagens/');
const load = (f) => new Promise((res, rej) => loader.load(f, res, undefined, rej));
let modelos = null; // { m, f } quando carregados

// trama de tecido branca: a cor vem da região
let trama = null;
function texTrama() {
  if (trama) return trama;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(0,0,0,${0.06 + 0.03 * Math.sin(i)})`; x.fillRect(0, i, 64, 1); }
  trama = new THREE.CanvasTexture(c); trama.wrapS = trama.wrapT = THREE.RepeatWrapping; trama.repeat.set(10, 10); trama.colorSpace = THREE.SRGBColorSpace;
  return trama;
}
function materialRoupa() {
  const m = new THREE.MeshStandardMaterial({ map: texTrama(), roughness: 0.9, side: THREE.DoubleSide });
  m.userData.cores = { value: Array.from({ length: NREG }, () => new THREE.Vector4(0, 0, 0, 0)) }; // a última = fora das regiões: nunca vestida
  m.onBeforeCompile = (sh) => {
    sh.uniforms.cores = m.userData.cores;
    if (m.userData.est) Object.assign(sh.uniforms, m.userData.est);
    // cada vértice sabe se a região dele está vestida; o valor é interpolado no triângulo e a barra corta em 0,5, que
    // passa pelo meio das arestas: linha quase reta em vez da escadinha de triângulos inteiros
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float regiao; attribute float regiaoT; uniform vec4 cores[9]; varying vec4 vRoupa; varying vec4 vCorT; varying float vRegT;\n' + EST_VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoupa = cores[int(regiao + 0.5)]; vCorT = cores[int(regiaoT + 0.5)]; vRegT = regiaoT;\n' + EST_VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRoupa; varying vec4 vCorT; varying float vRegT;\n' + EST_FRAG)
      // cor do triângulo (camisa x bermuda: linha firme); na barra, a da peça vizinha; estampa só na parte de cima
      .replace('#include <map_fragment>', '#include <map_fragment>\n  { if (vRoupa.a < 0.5) discard; diffuseColor.rgb *= vCorT.a > 0.5 ? vCorT.rgb : vRoupa.rgb / vRoupa.a; diffuseColor.rgb = estampa(diffuseColor.rgb, vRegT < 3.5 ? 1.0 : 0.0); }');
  };
  m.customProgramCacheKey = () => 'roupa-regioes-est';
  return m;
}
// saia/vestido: cor lisa e, no vestido, a mesma estampa da parte de cima
function materialSaia(E) {
  const m = new THREE.MeshStandardMaterial({ map: texTrama(), roughness: 0.9, side: THREE.DoubleSide });
  m.userData.est = uniformsEstampa(E);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.est);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + EST_VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + EST_VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + EST_FRAG).replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = estampa(diffuseColor.rgb, 1.0);');
  };
  m.customProgramCacheKey = () => 'saia-est';
  return m;
}

// o osso principal muda aos saltos de um vértice para o outro (pesos do modelo) e a barra saía com cara de rasgada:
// cada vértice fica com a região mais comum entre ele e os vizinhos (voto da maioria, algumas voltas; os vértices
// repetidos na costura da textura são soldados pela posição)
function suavizaRegioes(pos, idx, reg, voltas = 4) {
  const id = new Int32Array(pos.count), mapa = new Map(); let n = 0;
  for (let v = 0; v < pos.count; v++) { const k = `${Math.round(pos.getX(v) * 1e4)},${Math.round(pos.getY(v) * 1e4)},${Math.round(pos.getZ(v) * 1e4)}`; let i = mapa.get(k); if (i === undefined) { i = n++; mapa.set(k, i); } id[v] = i; }
  const viz = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) for (let q = 0; q < 3; q++) { const a = id[idx[t + q]], b = id[idx[t + (q + 1) % 3]]; if (a !== b) { viz[a].add(b); viz[b].add(a); } }
  let r = new Int8Array(n); for (let v = 0; v < pos.count; v++) r[id[v]] = reg[v];
  const conta = new Int16Array(NREG + 1);
  for (let k = 0; k < voltas; k++) {
    const r2 = r.slice();
    for (let i = 0; i < n; i++) {
      conta.fill(0); conta[r[i] + 1] += 2; for (const j of viz[i]) conta[r[j] + 1]++;
      let best = r[i] + 1; for (let c = 0; c <= NREG; c++) if (conta[c] > conta[best]) best = c;
      r2[i] = best - 1;
    }
    r = r2;
  }
  for (let v = 0; v < pos.count; v++) reg[v] = r[id[v]];
}

// monta o modelo de um sexo: corpo, cabelos (presos nos ossos do corpo), roupa por região e a pose de referência
async function montarModelo(k, anims) {
  const B = BASE[k];
  const nomes = Object.entries(B.cabelos);
  const [base, ...extras] = await Promise.all([B.corpo, ...nomes.map(([, f]) => f)].map(load));
  const raiz = base.scene;
  let body = null;
  raiz.traverse((o) => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false; if (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count) body = o; } });
  // sombra só do corpo: roupa, cabelo, olhos e sobrancelhas ficam dentro do contorno dele e só dobravam o custo
  body.castShadow = true;
  const porNome = {}; body.skeleton.bones.forEach((b) => (porNome[b.name] = b));
  // cabelos
  nomes.forEach(([nome], i) => {
    const ms = []; extras[i].scene.traverse((o) => { if (o.isSkinnedMesh) ms.push(o); }); // junta antes: tirar da cena no meio da varredura quebra a varredura
    ms.forEach((m) => {
      const sk = new THREE.Skeleton(m.skeleton.bones.map((b) => porNome[b.name] || b), m.skeleton.boneInverses);
      m.removeFromParent(); body.parent.add(m); m.bind(sk, m.bindMatrix); m.frustumCulled = false; m.castShadow = false; m.name = 'cabelo:' + nome; m.visible = false;
      for (const mt of [m.material].flat()) if (mt.transparent) mt.alphaTest = 0.4;
    });
  });
  // corpo de gente normal (roupas.js): afina e grava os morphs magro e barriga, que a roupa herda
  const E = prepararCorpo(body, k);
  // roupa: triângulos do corpo com a região do osso principal (malha sem índice, região constante no triângulo)
  const g = body.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = body.skeleton.bones;
  const regV = new Int8Array(si.count);
  for (let v = 0; v < si.count; v++) regV[v] = regiaoDe(E.nomes[E.dom[v]], tDoVertice(E, v));
  suavizaRegioes(g.attributes.position, g.index.array, regV);
  const idx = g.index.array, keep = [], regT = [], regCorpo = new Int8Array(idx.length / 3).fill(-1);
  for (let t = 0; t < idx.length; t += 3) {
    const r = [regV[idx[t]], regV[idx[t + 1]], regV[idx[t + 2]]].filter((x) => x >= 0);
    if (r.length >= 2) { keep.push(t / 3); regT.push(r.sort((a, b) => a - b)[r.length >> 1]); regCorpo[t / 3] = regT.at(-1); }
  }
  const ni = g.toNonIndexed(), out = new THREE.BufferGeometry();
  for (const [nome, at] of Object.entries(ni.attributes)) {
    const n = at.itemSize, arr = new at.array.constructor(keep.length * 3 * n);
    keep.forEach((t, j) => arr.set(at.array.subarray(t * 3 * n, t * 3 * n + 3 * n), j * 3 * n));
    out.setAttribute(nome, new THREE.BufferAttribute(arr, n, at.normalized));
  }
  // morphs (magro, barriga) acompanham a roupa
  if (ni.morphAttributes.position) {
    out.morphAttributes.position = ni.morphAttributes.position.map((at) => { const arr = new Float32Array(keep.length * 9); keep.forEach((t, j) => arr.set(at.array.subarray(t * 9, t * 9 + 9), j * 9)); return new THREE.BufferAttribute(arr, 3); });
    out.morphTargetsRelative = true;
  }
  const reg = new Float32Array(keep.length * 3);
  keep.forEach((t, j) => { for (let q = 0; q < 3; q++) { const r = regV[idx[t * 3 + q]]; reg[j * 3 + q] = r >= 0 ? r : FORA; } });
  out.setAttribute('regiao', new THREE.BufferAttribute(reg, 1));
  const regTri = new Float32Array(keep.length * 3); regT.forEach((r, j) => regTri.fill(r, j * 3, j * 3 + 3));
  out.setAttribute('regiaoT', new THREE.BufferAttribute(regTri, 1));
  const p = out.attributes.position, nr = out.attributes.normal;
  // folga por vértice (metros → unidades do modelo): camisa folgada, mais solta na cintura; bermuda/calça abrindo
  // até o joelho (boca larga); pé justo
  const esc = B.altura / E.H, folga = (vo) => {
    const n = E.nomes[E.dom[vo]], t = tDoVertice(E, vo), r = regV[vo];
    if (r === 0) return n === 'spine_01' ? 0.026 : n === 'spine_02' ? 0.022 : 0.018;
    if (r === 1 || r === 2) return 0.018;
    if (r === 3) return 0.015;
    if (r === 4) return n === 'pelvis' ? 0.022 : 0.022 + 0.02 * t;
    if (r === 5) return 0.022 + 0.04 * t;
    if (r === 6) return 0.024;
    if (r === 7) return 0.01;
    return 0.013;
  };
  keep.forEach((tri, j) => { for (let q = 0; q < 3; q++) { const v = j * 3 + q, d = folga(idx[tri * 3 + q]) / esc; p.setXYZ(v, p.getX(v) + nr.getX(v) * d, p.getY(v) + nr.getY(v) * d, p.getZ(v) + nr.getZ(v) * d); } });
  const roupa = new THREE.SkinnedMesh(out, materialRoupa()); roupa.name = 'roupa';
  roupa.bind(body.skeleton, body.bindMatrix); roupa.frustumCulled = false; roupa.castShadow = false; roupa.receiveShadow = true;
  body.parent.add(roupa);
  body.name = 'corpo';
  // altura
  const box = new THREE.Box3().setFromObject(raiz);
  raiz.scale.setScalar(B.altura / (box.max.y - box.min.y));
  raiz.updateMatrixWorld(true);
  // descanso (bind) para os acessórios, e cabeça
  const ossoRest = {}; for (const b of bones) ossoRest[b.name] = b.matrixWorld.clone();
  const cabeca = new THREE.Box3(), v3 = new THREE.Vector3(), iHead = bones.findIndex((b) => b.name === 'Head');
  for (let i = 0; i < si.count; i++) {
    let b = 0, w = -1; for (let q = 0; q < 4; q++) { const ww = sw.getComponent(i, q); if (ww > w) { w = ww; b = si.getComponent(i, q); } }
    if (b === iHead) cabeca.expandByPoint(body.getVertexPosition(i, v3).applyMatrix4(body.matrixWorld));
  }
  // crespos (o kit só tem liso): cacheado e black power feitos à mão, presos no osso da cabeça (protagonista.js)
  { const fr = frenteDoRosto(raiz, cabeca); for (const tipo of k === 'm' ? ['cacheado', 'black', 'trancas'] : ['black', 'trancas']) cabeloCrespo(tipo, cabeca, fr, bones[iHead]).visible = false; }
  // saia/vestido (cone preso no quadril; a comprida vai até o tornozelo) e chinelo, sandália e solas dos calçados,
  // presos nos ossos do pé (roupas.js). Cada pessoa liga o que veste
  body.skeleton.update();
  for (const [nome, longa] of [['saia', false], ['saiaLonga', true]]) {
    const sa = new THREE.SkinnedMesh(fazerSaia(body, longa), materialSaia(E));
    sa.name = nome; sa.bind(body.skeleton, body.bindMatrix); sa.frustumCulled = false; sa.castShadow = sa.receiveShadow = true; sa.visible = false;
    body.parent.add(sa);
  }
  for (const tipo of ['chinelo', 'sandalia', 'tenis', 'sapato']) for (const m of fazerSolas(body, tipo)) m.visible = false;
  // pose de referência = primeiro quadro de "parado" (braço caído, perna reta), que corresponde ao boneco em descanso
  const bindLocal = {}; for (const b of bones) bindLocal[b.name] = b.quaternion.clone(); // mão aberta (o aceno abre os dedos)
  const mixer = new THREE.AnimationMixer(raiz), idle = anims.animations.find((a) => a.name === 'Idle_Loop');
  if (idle) { mixer.clipAction(idle).play(); mixer.update(0); }
  raiz.updateMatrixWorld(true);
  const refLocal = {}, refWorld = {}, q = new THREE.Quaternion();
  for (const b of bones) { refLocal[b.name] = b.quaternion.clone(); refWorld[b.name] = b.getWorldQuaternion(q).clone(); }
  mixer.stopAllAction();
  // lado: a junta "L" do boneco de caixas fica em x < 0; usa o osso que está desse lado
  const x = (n) => new THREE.Vector3().setFromMatrixPosition(porNome[n].matrixWorld).x;
  const ladoL = x('thigh_l') < 0 ? 'l' : 'r', ladoR = ladoL === 'l' ? 'r' : 'l';
  const MAPA = [
    ['spine_01', ['upper']], ['Head', ['upper', 'head']],
    ['thigh_' + ladoL, ['legL']], ['calf_' + ladoL, ['legL', 'kneeL']], ['thigh_' + ladoR, ['legR']], ['calf_' + ladoR, ['legR', 'kneeR']],
    ['upperarm_' + ladoL, ['upper', 'armL']], ['lowerarm_' + ladoL, ['upper', 'armL', 'elbowL']],
    ['upperarm_' + ladoR, ['upper', 'armR']], ['lowerarm_' + ladoR, ['upper', 'armR', 'elbowR']],
  ];
  const dedos = Object.keys(bindLocal).filter((n) => /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/.test(n));
  return { k, raiz, E, dedos, refLocal, refWorld, ossoRest, bindLocal, ladoR, cabeca, MAPA, escala: raiz.scale.x,
    corte: { idxCorpo: idx.slice(), regCorpo, regRoupa: Int8Array.from(regT), regVR: Int8Array.from(reg), nV: si.count, cache: new Map() } };
}

function carregarModelos() {
  if (carregar.p) return carregar.p;
  carregar.p = load('animacoes-jogo.glb').then((anims) => Promise.all([montarModelo('m', anims), montarModelo('f', anims)]).then(([m, f]) => { modelos = { m, f, clips: Object.fromEntries(anims.animations.map((a) => [a.name, a])) }; }))
    .catch((e) => { console.warn('corpos: NPCs continuam de caixas', e); modelos = false; });
  return carregar.p;
}
function carregar() {}

// um corpo do conjunto (clone do modelo, com materiais próprios para cor de pele, cabelo e roupa)
// geometria própria (para trocar o índice) com os mesmos atributos do modelo: nada de vértice duplicado na memória
function partilha(src) {
  const g = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
  if (src.index) g.setIndex(src.index);
  if (src.morphAttributes.position) { g.morphAttributes.position = src.morphAttributes.position; g.morphTargetsRelative = src.morphTargetsRelative; }
  g.boundingBox = src.boundingBox; g.boundingSphere = src.boundingSphere;
  return g;
}
// pele coberta não é desenhada: para cada combinação de regiões vestidas (bit 0 tronco ... 5 pé), o corpo fica só
// com o que aparece mais uma fileira de triângulos por baixo da borda da roupa (a roupa é inflada 1 cm e, sem essa
// folga, a costura mostraria o vão), e a roupa só com as regiões vestidas. Índices guardados por combinação
function cortes(M, mask) {
  const K = M.corte;
  let c = K.cache.get(mask); if (c) return c;
  const { idxCorpo, regCorpo, regRoupa, regVR, nV } = K, nT = regCorpo.length;
  const coberto = (r) => r >= 0 && (mask >> r) & 1;
  const aberto = new Uint8Array(nV); // vértice que encosta em algum triângulo à mostra
  for (let t = 0; t < nT; t++) if (!coberto(regCorpo[t])) { aberto[idxCorpo[t * 3]] = 1; aberto[idxCorpo[t * 3 + 1]] = 1; aberto[idxCorpo[t * 3 + 2]] = 1; }
  const corpo = [];
  for (let t = 0; t < nT; t++) { const a = idxCorpo[t * 3], b = idxCorpo[t * 3 + 1], d = idxCorpo[t * 3 + 2]; if (!coberto(regCorpo[t]) || aberto[a] || aberto[b] || aberto[d]) corpo.push(a, b, d); }
  const roupa = [];
  // triângulo com algum vértice vestido (o shader corta a barra no meio dele)
  for (let t = 0; t < regRoupa.length; t++) if (coberto(regVR[t * 3]) || coberto(regVR[t * 3 + 1]) || coberto(regVR[t * 3 + 2])) roupa.push(t * 3, t * 3 + 1, t * 3 + 2);
  const Arr = nV > 65535 ? Uint32Array : Uint16Array;
  c = { corpo: new THREE.BufferAttribute(Arr.from(corpo), 1), roupa: new THREE.BufferAttribute((regRoupa.length * 3 > 65535 ? Uint32Array : Uint16Array).from(roupa), 1) };
  K.cache.set(mask, c);
  return c;
}

function novoCorpo(M) {
  const raiz = cloneSkel(M.raiz);
  const I = { k: M.k, M, raiz, bones: {}, cabelos: {}, solas: {}, dono: null, acess: [] };
  raiz.traverse((o) => {
    if (o.isBone) I.bones[o.name] = o;
    if (o.isMesh && o.name.startsWith('sola:')) { const t = o.name.slice(5); o.material = o.material.clone(); (I.solas[t] ||= []).push(o); return; }
    if (o.isMesh && !o.isSkinnedMesh && o.name.startsWith('cabelo:')) { o.material = o.material.clone(); I.cabelos[o.name.slice(7)] = o; return; } // crespo (preso no osso)
    if (!o.isSkinnedMesh) return;
    o.frustumCulled = false;
    if (o.name === 'corpo') { o.material = o.material.clone(); o.geometry = partilha(o.geometry); o.updateMorphTargets(); I.corpo = o; }
    else if (o.name === 'roupa') { const m = materialRoupa(); m.userData.est = uniformsEstampa(M.E); o.material = m; o.geometry = partilha(o.geometry); o.updateMorphTargets(); I.roupa = m; I.roupaM = o; }
    else if (o.name === 'saia' || o.name === 'saiaLonga') { const m = materialSaia(M.E); o.material = m; I[o.name] = o; }
    else if (o.name.startsWith('cabelo:')) { o.material = [o.material].flat().map((x) => x.clone()); if (o.material.length === 1) o.material = o.material[0]; I.cabelos[o.name.slice(7)] = o; }
  });
  I.ossoRest = M.ossoRest; I.cabeca = M.cabeca;
  I.mixer = new THREE.AnimationMixer(raiz); I.acoes = {};
  for (const n of ['Idle_Loop', 'Idle_Talking_Loop', 'Walk_Loop', 'Jog_Fwd_Loop']) if (modelos.clips[n]) { const a = I.mixer.clipAction(modelos.clips[n]); a.play(); a.setEffectiveWeight(0); a.time = Math.random() * a.getClip().duration; I.acoes[n] = a; }
  return I;
}

const _c = new THREE.Color();
function vestir(I, look, g) {
  // pele no tom do boneco (tintaPele, protagonista.js: razão entre o tom e a média da textura)
  tintaPele(look.pele, I.corpo.material.color);
  // roupa por região (regiaoDe): 0 tronco, 1-2 braço (cima, baixo), 3 antebraço, 4 quadril e coxa de cima,
  // 5 coxa de baixo, 6 canela, 7 pé
  const C = I.roupa.userData.cores.value, set = (i, cor) => { if (cor) { _c.set(cor); C[i].set(_c.r, _c.g, _c.b, 1); } else C[i].set(0, 0, 0, 0); }; // sem roupa = zero: a cor interpolada até a barra fica pré-multiplicada
  for (let i = 0; i < NREG; i++) C[i].set(0, 0, 0, 0);
  const top = look.top, bot = look.bottom, cam = look.camisa;
  const manga = top === 'manga' || look.longSleeve, curta = !manga && top !== 'regata' && top !== 'vestido';
  set(0, cam); set(1, manga || curta ? cam : null); set(2, manga ? cam : null); set(3, manga ? cam : null);
  // estampa (florida, listras, chita; camisa de time = listras nas cores do time) e carcela da camisa de botão
  ligaEstampa(I.roupa.userData.est, look.estampa || (top === 'time' ? 'listras' : null), look.cor2, top === 'botao');
  // vestido e saia: a saia de verdade (cone; a comprida até o tornozelo) e a perna de fora por baixo
  const saia = bot === 'vestido' ? cam : bot === 'saia' ? look.saia : null, longa = !!saia && bot === 'saia' && !!look.saiaLonga;
  for (const [S, on] of [[I.saia, !!saia && !longa], [I.saiaLonga, longa]]) {
    if (!S) continue; S.visible = on;
    if (on) { S.material.color.set(saia); ligaEstampa(S.material.userData.est, bot === 'vestido' ? look.estampa : null, look.cor2); }
  }
  if (!saia) { set(4, look.calca); if (bot === 'calca' || bot === 'bermuda') set(5, look.calca); if (bot === 'calca') set(6, look.calca); }
  // pés: tênis e sapato pintam o pé e ganham sola; chinelo e sandália deixam o pé de fora
  const pes = look.pes || (look.sapato ? 'tenis' : 'chinelo');
  // (o calçado é uma casca em volta do pé, na cor do sapato, com o pé pintado da mesma cor por dentro)
  if (pes === 'tenis' || pes === 'sapato') set(7, look.sapato || '#f2f2f0');
  for (const [t, ms] of Object.entries(I.solas)) for (const m of ms) {
    m.visible = t === pes; if (!m.visible) continue;
    if (t === 'chinelo') m.material.color.set(look.corPes || '#1d5fa8');
    else if (m.userData.calcado) m.material.color.set(look.sapato || '#f2f2f0');
  }
  let mask = 0; for (let i = 0; i < NREG - 1; i++) if (C[i].w > 0) mask |= 1 << i;
  const ct = cortes(I.M, mask);
  I.corpo.geometry.setIndex(ct.corpo); I.roupaM.geometry.setIndex(ct.roupa); I.roupaM.visible = mask !== 0;
  // porte: gente normal (o corpo já vem afinado); cada pessoa sorteia magro, normal ou com barriguinha (morphs)
  const h = ((g.id * 2654435761) >>> 0) % 100, fem = I.k === 'f', idoso = look.tipo === 'idoso';
  I.porte = idoso ? (h < 10 ? 'magro' : h < 55 ? 'normal' : 'barriga') : h < (fem ? 35 : 30) ? 'magro' : h < (fem ? 80 : 72) ? 'normal' : 'barriga';
  porteNaMalha(I.corpo, I.porte); porteNaMalha(I.roupaM, I.porte);
  // parado, um terço do povo fica de conversa (gesticula) em vez de só esperar
  I.parado = ((g.id * 40503) >>> 0) % 100 < 35 && I.acoes.Idle_Talking_Loop ? 'Idle_Talking_Loop' : 'Idle_Loop';
  const e = I.M.escala, t = I.porte === 'barriga' ? 1.03 : 1;
  I.raiz.scale.set(e * t, e, e * t);
  // cabelo
  const estilo = CABELO[I.k][look.cabelo] ?? null;
  for (const [nome, m] of Object.entries(I.cabelos)) {
    const on = nome === estilo || (nome === 'barba' && !look.fem && look.tipo !== 'mulher' && ((g.id * 7919) % 100) < 22);
    m.visible = on;
    if (on) for (const mt of [m.material].flat()) mt.color.set(look.corCabelo || '#1b1209');
  }
}

const ativos = new Map(); // pessoa → corpo
const livres = { m: [], f: [] };
let criados = 0;
const visivel = (o) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };

function soltar(g) {
  const I = ativos.get(g); if (!I) return;
  ativos.delete(g);
  for (const a of I.acess) a.removeFromParent(); I.acess = [];
  for (const o of I.acessOrig || []) o.visible = true; I.acessOrig = [];
  I.raiz.removeFromParent(); I.dono = null;
  for (const m of g.userData.caixas || []) m.visible = true;
  for (const m of g.userData.acessorios || []) m.visible = true;
  livres[I.k].push(I);
}
function prender(g) {
  const look = g.userData.look, k = look.fem ? 'f' : 'm';
  let I = livres[k].pop();
  if (!I) { if (criados >= MAX + 4) return false; I = novoCorpo(modelos[k]); criados++; }
  vestir(I, look, g); I.yaw = I.pitch = 0;
  g.add(I.raiz); I.dono = g; I.raiz.visible = true;
  for (const m of g.userData.caixas || []) m.visible = false;
  acessorios(I, g); I.nUpper = nPecas(g.userData);
  for (const m of g.userData.acessorios || []) m.visible = false;
  ativos.set(g, I);
  return true;
}

// copia a pose das juntas de caixa para os ossos
const _gq = new THREE.Quaternion(), _d = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _w = new THREE.Quaternion();
// braço e coxa mais finos na espessura (o osso cresce em y); mão e pé voltam ao tamanho
const MEMBROS = ['upperarm_l', 'upperarm_r', 'thigh_l', 'thigh_r'], PONTAS = ['hand_l', 'hand_r', 'foot_l', 'foot_r'];
function aplicarPorte(I) {
  const k = 1; // o porte agora é na malha (morphs magro/barriga, roupas.js); os ossos ficam no tamanho
  for (const n of MEMBROS) I.bones[n]?.scale.set(k, 1, k);
  for (const n of PONTAS) I.bones[n]?.scale.set(1 / k, 1, 1 / k);
}
function posar(g, I, dt) {
  const u = g.userData, M = I.M;
  // o módulo pendurou ou tirou alguma peça do tronco (chapéu de palha, sombrinha): refaz as cópias nos ossos
  if (u.upper && nPecas(u) !== I.nUpper) { acessorios(I, g); I.nUpper = nPecas(u); }
  // em pé e quieto (tronco e pernas do boneco sem giro há meio segundo): também usa a animação de verdade (espera ou
  // conversa), e só os braços que o módulo mexeu continuam copiados. Antes, quem só esperava parecia manequim
  const zero = (j) => !j || Math.abs(j.rotation.x) + Math.abs(j.rotation.y) + Math.abs(j.rotation.z) < 1e-3;
  const marcado = u.__andarQ === quadro - 1;
  u.__quieto = !marcado && !u.seated && zero(u.upper) && zero(u.legL) && zero(u.legR) && zero(u.kneeL) && zero(u.kneeR) ? (u.__quieto || 0) + dt : 0;
  const andando = (marcado || u.__quieto > 0.5) && !u.seated && I.mixer;
  g.getWorldQuaternion(_gq);
  let mapa = M.MAPA;
  if (andando) {
    // animação de verdade: parado, andar ou trote pela velocidade, com troca suave
    const v = marcado ? u.__vel || 0 : 0, alvo = v < 0.3 ? I.parado || 'Idle_Loop' : v < 4.8 ? 'Walk_Loop' : 'Jog_Fwd_Loop';
    for (const [n, a] of Object.entries(I.acoes)) {
      const w = a.getEffectiveWeight(), t = n === alvo ? 1 : 0;
      a.setEffectiveWeight(w + (t - w) * Math.min(1, dt * 8));
      a.timeScale = n === 'Walk_Loop' ? Math.min(1.7, Math.max(0.5, v / 1.4)) : n === 'Jog_Fwd_Loop' ? Math.min(1.8, Math.max(0.7, v / 4.2)) : 1;
    }
    I.mixer.update(dt);
    aplicarPorte(I);
    I.raiz.updateMatrixWorld(true);
    // braços mexidos pelo módulo depois do passo: continuam copiados do boneco
    const aL = marcado ? u.__aL : 0, eL = marcado ? u.__eL : 0, aR = marcado ? u.__aR : 0, eR = marcado ? u.__eR : 0;
    const mexL = Math.abs(u.armL.rotation.x - aL) > 1e-3 || Math.abs(u.elbowL.rotation.x - eL) > 1e-3 || Math.abs(u.armL.rotation.z + 0.07) > 0.03 || u.armL.rotation.y !== 0;
    const mexR = Math.abs(u.armR.rotation.x - aR) > 1e-3 || Math.abs(u.elbowR.rotation.x - eR) > 1e-3 || Math.abs(u.armR.rotation.z - 0.07) > 0.03 || u.armR.rotation.y !== 0;
    const mexH = !marcado && !zero(u.head); // cabeça virada pelo módulo (olhando algo)
    mapa = M.MAPA.filter(([o, c]) => (mexL && c.includes('armL')) || (mexR && c.includes('armR')) || (mexH && o === 'Head'));
    I.andando = true; I.mexR = mexR;
    I.vel = v; I.podeOlhar = v < 2.6 && (!mexH || Math.abs(u.head.rotation.y) < 0.3); // cabeça bem virada pelo módulo: deixa; quem corre não olha
  } else {
    if (I.andando) { for (const a of Object.values(I.acoes)) a.setEffectiveWeight(0); I.andando = false; }
    I.podeOlhar = false; I.mexR = true;
    for (const [n, b] of Object.entries(I.bones)) { const r = M.refLocal[n]; if (r) b.quaternion.copy(r); }
    aplicarPorte(I);
    I.raiz.updateMatrixWorld(true);
  }
  for (const [osso, cadeia] of mapa) {
    const b = I.bones[osso]; if (!b) continue;
    _d.identity(); for (const j of cadeia) if (u[j]) _d.multiply(u[j].quaternion);
    _w.copy(_gq).multiply(_d).multiply(M.refWorld[osso]);
    b.parent.getWorldQuaternion(_pq);
    b.quaternion.copy(_pq.invert().multiply(_w));
    b.updateMatrixWorld(true);
  }
  // mão solta: as animações fecham em punho; os dedos vão boa parte do caminho até a mão aberta do modelo
  for (const n of M.dedos) { const b = I.bones[n]; if (b) { b.quaternion.slerp(M.bindLocal[n], 0.65); } }
  olhar(g, I, dt);
}

// quem está parado ou andando (não correndo) e com a cabeça livre olha o jogador que passa perto (até 5 m, na frente dele): vira a cabeça
// devagar, até ~60° para o lado e um pouco para cima ou para baixo, e volta quando ele se afasta
const _j = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _o = new THREE.Quaternion(), _hq = new THREE.Quaternion();
function olhar(g, I, dt) {
  let ty = 0, tp = 0;
  const J = jogadorMesh();
  if (I.podeOlhar && J?.parent && visivel(J)) {
    J.getWorldPosition(_j); _j.y += 1.55;
    g.worldToLocal(_j); _j.y -= 1.55;
    const hz = Math.hypot(_j.x, _j.z), yaw = Math.atan2(_j.x, _j.z);
    if (hz > 0.4 && hz < 5 && Math.abs(yaw) < 1.9) { ty = Math.max(-1.05, Math.min(1.05, yaw)); tp = Math.max(-0.35, Math.min(0.35, -Math.atan2(_j.y, hz))); }
  }
  const k = Math.min(1, dt * 3.5);
  I.yaw = (I.yaw || 0) + (ty - (I.yaw || 0)) * k; I.pitch = (I.pitch || 0) + (tp - (I.pitch || 0)) * k;
  acenar(g, I, dt, ty !== 0 || tp !== 0);
  if (Math.abs(I.yaw) + Math.abs(I.pitch) < 1e-3) return;
  const h = I.bones.Head; if (!h) return;
  // giro no espaço da pessoa, levado para o mundo e aplicado por cima da cabeça
  g.getWorldQuaternion(_gq);
  _o.setFromEuler(_e.set(I.pitch, I.yaw, 0)); _o.premultiply(_gq).multiply(_pq.copy(_gq).invert());
  h.getWorldQuaternion(_hq); _hq.premultiply(_o);
  h.parent.getWorldQuaternion(_pq);
  h.quaternion.copy(_pq.invert().multiply(_hq));
  h.updateMatrixWorld(true);
}

// aceno: quem é dado (pouco menos da metade do povo, sorteado pelo id) e passou 1 s olhando o jogador (0,4 s se vem andando) levanta o
// braço direito e dá tchau, uma vez por encontro (o kit não tem clipe de aceno: a pose é a de um boneco de caixas
// com o braço erguido de lado, posta nos ossos pelo mesmo caminho do MAPA). Braço mexido pelo módulo não acena.
// Encontro novo depois de 4 s sem ver o jogador
const ACENO = 2.2, _ea = new THREE.Euler(), _qa = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function acenar(g, I, dt, vendo) {
  const u = g.userData;
  if (vendo) { I.vendo = (I.vendo || 0) + dt; I.longe = 0; } else { I.vendo = 0; I.longe = (I.longe || 0) + dt; if (I.longe > 4) I.acenou = false; }
  if (!I.aceno && !I.acenou && I.vendo > (I.vel > 0.3 ? 0.4 : 1) && !I.mexR && I.podeOlhar && ((g.id * 2246822519) >>> 0) % 100 < 45) { I.aceno = ACENO; I.acenou = true; }
  if (!I.aceno) return;
  if (I.mexR || !I.podeOlhar) { I.aceno = 0; return; } // o módulo pegou o braço ou a pessoa saiu andando
  I.aceno = Math.max(0, I.aceno - dt);
  const t = ACENO - I.aceno, w = Math.min(1, t / 0.35, I.aceno / 0.35); // sobe, balança e desce
  const M = I.M, ida = M.MAPA.filter(([, c]) => c.includes('armR'));
  g.getWorldQuaternion(_gq);
  for (const [osso, cadeia] of ida) {
    const b = I.bones[osso]; if (!b) continue;
    _d.identity(); if (u.upper) _d.multiply(u.upper.quaternion);
    _d.multiply(_qa.setFromEuler(_ea.set(-0.35, 0, 2.35 + 0.28 * Math.sin(t * 11))));
    if (cadeia.includes('elbowR')) _d.multiply(_qe.setFromEuler(_ea.set(-0.5, 0, 0)));
    _w.copy(_gq).multiply(_d).multiply(M.refWorld[osso]);
    b.getWorldQuaternion(_qb).slerp(_w, w);
    b.parent.getWorldQuaternion(_pq);
    b.quaternion.copy(_pq.invert().multiply(_qb));
    b.updateMatrixWorld(true);
  }
  // abre a mão: dedos (menos o polegar) voltam à pose do modelo, que é de mão aberta
  for (const [n, b] of Object.entries(I.bones)) if (/^(index|middle|ring|pinky)_0[123]_/.test(n) && n.endsWith('_' + M.ladoR)) b.quaternion.slerp(M.bindLocal[n], w);
  I.bones['hand_' + M.ladoR]?.updateMatrixWorld(true);
}

const _p = new THREE.Vector3();
let quadro = 0;
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _esf = new THREE.Sphere(new THREE.Vector3(), 2.5);
export function atualizarGente(camera) {
  if (DESLIGADO || modelos === false) return;
  if (!modelos) { carregarModelos(); return; }
  quadro++;
  const agora = performance.now(), t0 = agora, dt = Math.min(0.1, (agora - (atualizarGente.t || agora)) / 1000); atualizarGente.t = agora;
  // candidatos: visíveis e perto da câmera
  const perto = [];
  for (const g of PESSOAS) {
    if (!g.parent) { if (!ativos.has(g)) { g.userData.__orfao = (g.userData.__orfao || 0) + 1; if (g.userData.__orfao > 600) PESSOAS.delete(g); } continue; }
    g.userData.__orfao = 0;
    if (g.userData.semCorpo) continue; // quem pede pra ficar como está (ex.: a Emparedada, translúcida, em lendas.js)
    const e = g.matrixWorld.elements, d = Math.hypot(e[12] - camera.position.x, e[13] - camera.position.y, e[14] - camera.position.z);
    const lim = ativos.has(g) ? RAIO_SAI : RAIO;
    if (d < lim && visivel(g)) { perto.push([d, g]); g.userData.__dCam = d; }
  }
  perto.sort((a, b) => a[0] - b[0]);
  const quer = new Set(perto.slice(0, MAX).map((x) => x[1]));
  for (const g of [...ativos.keys()]) if (!quer.has(g)) soltar(g);
  let novos = 0;
  for (const g of quer) if (!ativos.has(g) && novos < 2) { if (prender(g)) novos++; }
  for (const [g, I] of ativos) posar(g, I, dt);
  // as malhas com esqueleto não sabem se recortar pela câmera (frustumCulled desligado, a caixa delas não segue os
  // ossos): o corpo todo some quando a esfera da pessoa (folgada, para a sombra que cai na tela) está fora da vista;
  // de longe (mais de 20 m) a sombra é só um borrão e o corpo deixa de projetar
  _fr.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const [g, I] of ativos) {
    const e = g.matrixWorld.elements; _esf.center.set(e[12], e[13] + 0.9, e[14]);
    I.raiz.visible = _fr.intersectsSphere(_esf);
    I.corpo.castShadow = I.roupaM.castShadow = (g.userData.__dCam ?? 0) < 20; // a roupa tapa o buraco do corpo na sombra
  }
  atualizarGente.ms = (atualizarGente.ms || 0) * 0.95 + (performance.now() - t0) * 0.05; // custo médio por quadro (CPU)
  if (typeof window !== 'undefined' && quadro % 30 === 0 && window.__corposDebug) window.__corposDebug = [...ativos].map(([g, I]) => ({ cam: g.userData.look.camisa, porte: I.porte, hatY: I.acess[0] ? new THREE.Box3().setFromObject(I.acess[0]).getCenter(new THREE.Vector3()).toArray().map((v) => Math.round(v * 100) / 100) : null, headP: new THREE.Vector3().setFromMatrixPosition(I.bones.Head.matrixWorld).toArray().map((v) => Math.round(v * 100) / 100), headY: Math.round(new THREE.Vector3().setFromMatrixPosition(I.bones.Head.matrixWorld).y * 100) / 100, hatVis: I.acess[0] ? (() => { let v = true; I.acess[0].traverseAncestors((a) => { if (!a.visible) v = false; }); return v; })() : null, nUp: g.userData.upper?.children.length, acess: I.acess.length, orig: (I.acessOrig || []).map((o) => o.visible), look: g.userData.look, cores: I.roupa.userData.cores.value.map((v) => v.toArray().map((x) => Math.round(x * 100) / 100)) }));
  if (typeof window !== 'undefined' && quadro % 30 === 0) window.genteReal = { ms: Math.round(atualizarGente.ms * 100) / 100, ativos: ativos.size, andando: [...ativos.values()].filter((I) => I.andando).length, conversando: [...ativos.values()].filter((I) => I.andando && I.acoes.Idle_Talking_Loop?.getEffectiveWeight() > 0.5).length, olhando: [...ativos.values()].filter((I) => Math.abs(I.yaw || 0) > 0.15).length, acenando: [...ativos.values()].filter((I) => I.aceno > 0).length, quemAcena: [...ativos].find(([, I]) => I.aceno > 0)?.[0].id, acenaram: [...ativos.values()].filter((I) => I.acenou).length, criados, pessoas: PESSOAS.size, onde: [...ativos].sort((a, b) => b[1].andando - a[1].andando).slice(0, 4).map(([g, I]) => [g.matrixWorld.elements[12], g.matrixWorld.elements[13], g.matrixWorld.elements[14], (g.userData.look.fem ? 'f' : 'm') + (I.andando ? ':anda' : '')].map((v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v))) };
}
