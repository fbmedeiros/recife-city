// Corpo de gente normal e roupa recifense para o corpo com esqueleto (protagonista.js e corpos.js).
//
// O corpo do kit (Quaternius) é de academia. prepararCorpo() mexe na própria malha, na pose de descanso (bind):
// - afina: cada vértice é puxado para o eixo do osso dele (braço, ombro, peito, coxa), mais na profundidade do
//   peito que na largura, com os pesos de pele misturando os ossos (a junta não quebra);
// - e grava dois "morphs" (formas que cada malha liga de 0 a 1): 'magro' (afina mais um pouco) e 'barriga'
//   (barriguinha para a frente, na altura do umbigo). Os NPCs sorteiam magro, normal ou com barriguinha.
// A roupa é recortada da mesma malha (protagonista.js / corpos.js), então herda o corpo e os morphs.
//
// Estampa (florida, listras, chita) é desenhada no shader pela posição do vértice no corpo em descanso, não pela
// textura do modelo: listra sai na horizontal, a flor não estica nas costuras e acompanha o corpo quando ele anda.
// Camisa de botão ganha a carcela (a faixa dos botões) na frente.
// fazerSaia(): saia/vestido em cone preso no quadril (até o joelho ou, a de maracatu, até o tornozelo).
// fazerSolas(): chinelo de dedo e sandália (sola, tira) presos no osso do pé; o pé fica de fora.
import * as THREE from 'three';

// ------------------------------------------------------------------ espaço de descanso
// posição de cada vértice e de cada osso no espaço do esqueleto em descanso (bindMatrix · posição), osso principal
// de cada vértice e a direção da frente (do calcanhar para a ponta do pé)
export function espacoBind(body) {
  const g = body.geometry, P = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, sk = body.skeleton;
  const n = P.count, pos = new Float32Array(n * 3), v = new THREE.Vector3(), dom = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(body.bindMatrix); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    let b = 0, w = -1; for (let q = 0; q < 4; q++) { const ww = sw.getComponent(i, q); if (ww > w) { w = ww; b = si.getComponent(i, q); } } dom[i] = b;
  }
  const ossos = sk.bones.map((b, i) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()));
  const idx = Object.fromEntries(sk.bones.map((b, i) => [b.name, i]));
  // fim de cada osso: o primeiro filho que é osso (folha: um tiquinho além)
  const fim = sk.bones.map((b, i) => { const c = b.children.find((x) => x.isBone && idx[x.name] !== undefined); return c ? ossos[idx[c.name]] : ossos[i]; });
  const F = ossos[idx.ball_l] && ossos[idx.foot_l] ? ossos[idx.ball_l].clone().sub(ossos[idx.foot_l]).setY(0).normalize() : new THREE.Vector3(0, 0, 1);
  let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < n; i++) { y0 = Math.min(y0, pos[i * 3 + 1]); y1 = Math.max(y1, pos[i * 3 + 1]); }
  return { n, pos, dom, ossos, fim, idx, nomes: sk.bones.map((b) => b.name), F, H: y1 - y0, chao: y0, si, sw };
}
// posição ao longo do osso (0 no começo, 1 no fim) e ponto mais perto no eixo
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3();
function aoLongo(E, b, x, y, z, perto) {
  _a.copy(E.ossos[b]); _b.copy(E.fim[b]).sub(_a); _p.set(x, y, z).sub(_a);
  const L2 = _b.lengthSq(), t = L2 > 1e-10 ? Math.max(0, Math.min(1, _p.dot(_b) / L2)) : 0;
  if (perto) perto.copy(_a).addScaledVector(_b, t);
  return t;
}
export function tDoVertice(E, i) { return aoLongo(E, E.dom[i], E.pos[i * 3], E.pos[i * 3 + 1], E.pos[i * 3 + 2]); }

// quanto puxar para o eixo, por osso: [profundidade (frente/trás), largura]; 1 = não mexe
// homem: tira o "V" (peito, dorsal e ombro largos, cintura fina): peito e ombro bem mais estreitos, braço e
// antebraço finos, cintura um pouco mais cheia (reta); mulher: braço e ombro finos, sem mexer no busto
const AFINA = {
  m: { upperarm: [0.62, 0.62], lowerarm: [0.74, 0.74], hand: [0.9, 0.9], clavicle: [0.62, 0.66], spine_03: [0.7, 0.74], spine_02: [0.84, 0.84], spine_01: [1.02, 1.06], neck_01: [0.86, 0.86], thigh: [0.8, 0.8], calf: [0.86, 0.86] },
  f: { upperarm: [0.78, 0.78], lowerarm: [0.84, 0.84], clavicle: [0.78, 0.8], spine_03: [0.96, 0.88], spine_02: [0.92, 0.92], thigh: [0.9, 0.9], calf: [0.9, 0.9] },
};
const MAGRO = { upperarm: [0.86, 0.86], lowerarm: [0.9, 0.9], clavicle: [0.9, 0.9], spine_03: [0.88, 0.92], spine_02: [0.85, 0.9], spine_01: [0.88, 0.92], pelvis: [0.94, 0.94], thigh: [0.86, 0.86], calf: [0.9, 0.9], neck_01: [0.92, 0.92] };
const fator = (tab, nome) => tab[nome.replace(/_[lr]$/, '')];
const _c = new THREE.Vector3(), _d = new THREE.Vector3(), _f = new THREE.Vector3();
function puxa(E, tab, i, out) {
  out.set(0, 0, 0);
  const x = E.pos[i * 3], y = E.pos[i * 3 + 1], z = E.pos[i * 3 + 2];
  for (let q = 0; q < 4; q++) {
    const w = E.sw.getComponent(i, q); if (w < 1e-3) continue;
    const b = E.si.getComponent(i, q), k = fator(tab, E.nomes[b]); if (!k) continue;
    aoLongo(E, b, x, y, z, _c); _d.set(x, y, z).sub(_c);
    const prof = _d.dot(E.F); _f.copy(E.F).multiplyScalar(prof); _d.sub(_f); // _d = largura, _f = profundidade
    out.addScaledVector(_f, (k[0] - 1) * w).addScaledVector(_d, (k[1] - 1) * w);
  }
  return out;
}

// afina a malha e grava os morphs magro e barriga. Devolve o espaço de descanso (já afinado)
export function prepararCorpo(body, sexo = 'm') {
  const E = espacoBind(body), g = body.geometry, P = g.attributes.position, tab = AFINA[sexo] || AFINA.m;
  // o relevo da pele (normal map) desenha músculo de academia: bem mais suave
  for (const m of [body.material].flat()) if (m.normalMap) m.normalScale.set(0.35, 0.35);
  const inv = new THREE.Matrix3().setFromMatrix4(body.bindMatrixInverse), v = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < E.n; i++) {
    puxa(E, tab, i, d); if (d.lengthSq() < 1e-14) continue;
    E.pos[i * 3] += d.x; E.pos[i * 3 + 1] += d.y; E.pos[i * 3 + 2] += d.z;
    v.fromBufferAttribute(P, i).add(d.applyMatrix3(inv)); P.setXYZ(i, v.x, v.y, v.z);
  }
  P.needsUpdate = true;
  // morphs (deltas): magro e barriga
  const magro = new Float32Array(E.n * 3), barriga = new Float32Array(E.n * 3);
  const iPel = E.idx.pelvis, iS1 = E.idx.spine_01, iS2 = E.idx.spine_02;
  const umbigo = E.ossos[iS1].clone().lerp(E.ossos[iS2] || E.ossos[iS1], 0.2), sy = E.H * 0.075, amp = E.H * (sexo === 'f' ? 0.022 : 0.03);
  const nome = (i) => E.nomes[E.dom[i]];
  for (let i = 0; i < E.n; i++) {
    puxa(E, MAGRO, i, d); d.applyMatrix3(inv); magro.set([d.x, d.y, d.z], i * 3);
    if (!/^(pelvis|spine_0[12])$/.test(nome(i)) || iPel === undefined) continue;
    const x = E.pos[i * 3], y = E.pos[i * 3 + 1], z = E.pos[i * 3 + 2];
    _d.set(x - umbigo.x, 0, z - umbigo.z); const r = _d.length(); if (r < 1e-6) continue; _d.divideScalar(r);
    const frente = Math.max(0, _d.dot(E.F)), alto = Math.exp(-(((y - umbigo.y) / sy) ** 2));
    const k = amp * alto * frente ** 1.3; if (k < 1e-6) continue;
    d.copy(E.F).multiplyScalar(k * 0.85).addScaledVector(_d, k * 0.35).applyMatrix3(inv); barriga.set([d.x, d.y, d.z], i * 3);
  }
  g.morphAttributes.position = [new THREE.BufferAttribute(magro, 3), new THREE.BufferAttribute(barriga, 3)];
  g.morphTargetsRelative = true;
  body.updateMorphTargets(); body.morphTargetDictionary = { magro: 0, barriga: 1 };
  return E;
}
export function porteNaMalha(m, porte) {
  if (!m.morphTargetInfluences) return;
  m.morphTargetInfluences[0] = porte === 'magro' ? 1 : 0; m.morphTargetInfluences[1] = porte === 'barriga' ? 1 : 0;
}

// ------------------------------------------------------------------ estampas
// textura de flores: 'florida' (hibisco na cor2 com folha verde) ou 'chita' (florão grande de festa, colorido, com
// contorno). Fundo transparente: a cor base da peça aparece por baixo
const texEst = new Map();
export function texEstampa(tipo, cor2) {
  const key = tipo + cor2;
  if (texEst.has(key)) return texEst.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  let sd = tipo === 'chita' ? 3 : 9; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const flor = (cx, cy, R, petalas, cor, miolo, contorno) => {
    x.save(); x.translate(cx, cy); x.rotate(r() * 6.3);
    for (let i = 0; i < petalas; i++) {
      x.rotate((Math.PI * 2) / petalas); x.beginPath(); x.ellipse(R * 0.55, 0, R * 0.55, R * 0.32, 0, 0, Math.PI * 2);
      x.fillStyle = cor; x.fill(); if (contorno) { x.lineWidth = R * 0.08; x.strokeStyle = contorno; x.stroke(); }
    }
    x.beginPath(); x.arc(0, 0, R * 0.22, 0, Math.PI * 2); x.fillStyle = miolo; x.fill();
    x.restore();
  };
  const folha = (cx, cy, R, cor) => { x.save(); x.translate(cx, cy); x.rotate(r() * 6.3); x.beginPath(); x.ellipse(R * 0.5, 0, R * 0.5, R * 0.18, 0, 0, Math.PI * 2); x.fillStyle = cor; x.fill(); x.restore(); };
  // desenha nas 9 cópias para a textura emendar sem costura
  const em = (f) => { for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { x.save(); x.translate(dx, dy); f(); x.restore(); } };
  if (tipo === 'chita') {
    const cores = ['#d7263d', '#f9c80e', '#1b998b', '#2e86de', '#f86624', '#ffffff'];
    const lista = []; for (let i = 0; i < 9; i++) lista.push([r() * 256, r() * 256, 34 + r() * 22, cores[i % cores.length]]);
    em(() => { for (const [cx, cy, R] of lista) for (let k = 0; k < 3; k++) folha(cx + (r() - 0.5) * R, cy + (r() - 0.5) * R, R * 0.9, '#1f7a3a'); });
    sd = 3; em(() => { for (const [cx, cy, R, cor] of lista) { flor(cx, cy, R, 7, cor, '#111111', '#111111'); flor(cx, cy, R * 0.55, 6, '#ffffff', cor, null); } });
  } else {
    const lista = []; for (let i = 0; i < 7; i++) lista.push([r() * 256, r() * 256, 18 + r() * 12]);
    em(() => { for (const [cx, cy, R] of lista) { folha(cx + R * 0.6, cy + R * 0.4, R * 1.3, '#2f8f4e'); folha(cx - R * 0.7, cy + R * 0.2, R * 1.1, '#3aa35b'); } });
    em(() => { for (const [cx, cy, R] of lista) flor(cx, cy, R, 5, cor2, '#ffe066', null); });
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texEst.set(key, t);
  return t;
}
const ESTAMPAS = { florida: 1, listras: 2, chita: 3 };
// uniforms de estampa de uma peça (um material por peça/pessoa). E = espaço de descanso (altura e frente do corpo)
export function uniformsEstampa(E) {
  return { estTipo: { value: 0 }, estCor2: { value: new THREE.Color('#ffffff') }, estTex: { value: null }, estEsc: { value: 1 / E.H }, estFrente: { value: E.F.clone() }, estBotao: { value: 0 }, estCentro: { value: 0 } };
}
export function ligaEstampa(U, estampa, cor2, botao = false) {
  U.estTipo.value = ESTAMPAS[estampa] || 0;
  U.estCor2.value.set(cor2 || '#ffffff');
  U.estTex.value = estampa === 'florida' || estampa === 'chita' ? texEstampa(estampa, cor2 || '#e63946') : null;
  U.estBotao.value = botao ? 1 : 0;
}
// pedaços de shader: no vértice, passa a posição de descanso (bindMatrix · position); no fragmento, pinta a estampa
// por cima de diffuseColor (só onde `mascara` > 0,5)
export const EST_VERT = 'varying vec3 vEstPos;';
export const EST_VERT_MAIN = 'vEstPos = (bindMatrix * vec4(position, 1.0)).xyz;';
export const EST_FRAG = `varying vec3 vEstPos; uniform float estTipo; uniform vec3 estCor2; uniform sampler2D estTex; uniform float estEsc; uniform vec3 estFrente; uniform float estBotao;
vec3 estampa(vec3 base, float mascara) {
  if (mascara < 0.5) return base;
  vec3 lado = normalize(cross(vec3(0.0, 1.0, 0.0), estFrente));
  float u = dot(vEstPos, lado) * estEsc, v = vEstPos.y * estEsc, prof = dot(vEstPos, estFrente) * estEsc;
  vec3 c = base;
  if (estTipo > 1.5 && estTipo < 2.5) { c = mix(base, estCor2, step(0.5, fract(v * 13.0))); }
  else if (estTipo > 0.5) { vec4 f = texture2D(estTex, vec2(u, v) * (estTipo > 2.5 ? 2.9 : 3.4) + vec2(prof * 0.7, 0.0)); c = mix(base, f.rgb, f.a); }
  if (estBotao > 0.5 && prof > 0.0 && abs(u) < 0.006) { c = mix(c, c * 0.72, 1.0); if (fract(v * 18.0) < 0.12 && abs(u) < 0.004) c = vec3(0.93, 0.92, 0.88); }
  return c;
}`;

// ------------------------------------------------------------------ saia e vestido
// cone da cintura até o joelho (ou até o tornozelo, a saia comprida), abrindo embaixo, preso só no osso do quadril:
// a perna anda por dentro. Medido no corpo do jeito que ele está agora (matrixWorld em dia, na pose de descanso)
export function fazerSaia(body, longa = false) {
  const g = body.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = body.skeleton.bones, v3 = new THREE.Vector3();
  const iPel = bones.findIndex((b) => b.name === 'pelvis');
  raizEmDia(body);
  const dom = (i) => { let b = 0, w = -1; for (let q = 0; q < 4; q++) { const ww = sw.getComponent(i, q); if (ww > w) { w = ww; b = si.getComponent(i, q); } } return b; };
  const quad = new THREE.Box3(), coxa = new THREE.Box3(); let joelho = -Infinity, tornozelo = -Infinity;
  for (let i = 0; i < si.count; i++) {
    const b = dom(i), n = bones[b].name, p = () => body.getVertexPosition(i, v3).applyMatrix4(body.matrixWorld);
    if (b === iPel) quad.expandByPoint(p());
    else if (/^thigh_/.test(n)) coxa.expandByPoint(p());
    else if (/^calf_/.test(n)) joelho = Math.max(joelho, p().y);
    else if (/^foot_/.test(n)) tornozelo = Math.max(tornozelo, p().y);
  }
  const topo = quad.max.y - 0.02 * (quad.max.y - quad.min.y) * 5, base = longa ? tornozelo + 0.02 : joelho + 0.03, h = topo - base;
  const cx = (quad.min.x + quad.max.x) / 2, cz = (quad.min.z + quad.max.z) / 2;
  const rx = (Math.max(quad.max.x, coxa.max.x) - Math.min(quad.min.x, coxa.min.x)) / 2 + 0.025, rz = (quad.max.z - quad.min.z) / 2 + 0.06;
  const cil = new THREE.CylinderGeometry(1, longa ? 1.6 : 1.7, h, 28, longa ? 6 : 3, true).toNonIndexed();
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), P = cil.attributes.position, N = cil.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    v3.set(P.getX(i) * rx + cx, P.getY(i) + base + h / 2, P.getZ(i) * rz + cz).applyMatrix4(inv); P.setXYZ(i, v3.x, v3.y, v3.z);
    v3.set(N.getX(i), N.getY(i), N.getZ(i)).transformDirection(inv); N.setXYZ(i, v3.x, v3.y, v3.z);
  }
  const n = P.count, sIdx = new Uint16Array(n * 4), sWt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { sIdx[i * 4] = iPel; sWt[i * 4] = 1; }
  cil.setAttribute('skinIndex', new THREE.BufferAttribute(sIdx, 4)); cil.setAttribute('skinWeight', new THREE.BufferAttribute(sWt, 4));
  return cil;
}

// ------------------------------------------------------------------ mão relaxada
// as animações do kit fecham a mão em punho (pose de luta). Os dedos vão boa parte do caminho até a pose do modelo
// (mão aberta): fica a mão solta, meio dobrada, de gente parada. bindLocal = giro de cada osso no modelo
const DEDO = /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/;
export function guardaMaos(bones) { const out = {}; for (const b of bones) if (DEDO.test(b.name)) out[b.name] = b.quaternion.clone(); return out; }
export function maosRelaxadas(porNome, bindLocal, k = 0.65) {
  for (const n in bindLocal) { const b = porNome[n]; if (b) b.quaternion.slerp(bindLocal[n], k); }
}

// ------------------------------------------------------------------ gola da camisa de botão
// anel na base do pescoço, preso no osso do peito (medido no corpo em descanso, como a saia)
export function fazerGola(body, mat) {
  const g = body.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = body.skeleton.bones, v3 = new THREE.Vector3();
  const iNeck = bones.findIndex((b) => b.name === 'neck_01'), iS3 = bones.findIndex((b) => b.name === 'spine_03'); if (iNeck < 0 || iS3 < 0) return null;
  raizEmDia(body);
  const pts = [];
  for (let i = 0; i < si.count; i++) { let b = 0, w = -1; for (let q = 0; q < 4; q++) { const ww = sw.getComponent(i, q); if (ww > w) { w = ww; b = si.getComponent(i, q); } } if (b === iNeck) pts.push(body.getVertexPosition(i, v3).applyMatrix4(body.matrixWorld).clone()); }
  if (!pts.length) return null;
  let y0 = Infinity; for (const p of pts) y0 = Math.min(y0, p.y);
  const base = pts.filter((p) => p.y < y0 + 0.03), c = new THREE.Vector3(); for (const p of base) c.add(p); c.divideScalar(base.length);
  let r = 0; for (const p of base) r = Math.max(r, Math.hypot(p.x - c.x, p.z - c.z));
  const geo = new THREE.CylinderGeometry(r * 1.22, r * 1.42, 0.045, 24, 1, true);
  const m = new THREE.Mesh(geo, mat); m.position.set(c.x, y0 + 0.006, c.z); m.castShadow = false; m.name = 'gola';
  bones[iS3].attach(m);
  return m;
}
function raizEmDia(body) { let r = body; while (r.parent) r = r.parent; r.updateMatrixWorld(true); body.skeleton.update(); }

// ------------------------------------------------------------------ chinelo e sandália
// sola fina debaixo do pé e tira(s), presas no osso do pé (o pé fica de fora). Medido no corpo em descanso, como a
// saia. Devolve as malhas (já presas aos ossos); cor = cor do chinelo
export function fazerSolas(body, tipo, cor = '#1d5fa8') {
  const g = body.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = body.skeleton.bones, v3 = new THREE.Vector3();
  // tênis e sapato: sola e o calçado em volta do pé; chinelo e sandália: sola e tiras
  raizEmDia(body);
  const corSola = tipo === 'tenis' ? '#efeee9' : tipo === 'sapato' ? '#2a1a10' : tipo === 'sandalia' ? '#6b4423' : cor;
  const out = [], mat = new THREE.MeshStandardMaterial({ color: corSola, roughness: tipo === 'sapato' ? 0.5 : 0.75 });
  const tiraM = tipo === 'sandalia' ? new THREE.MeshStandardMaterial({ color: '#4a2c17', roughness: 0.6 }) : mat;
  for (const lado of ['l', 'r']) {
    const iFoot = bones.findIndex((b) => b.name === 'foot_' + lado), iBall = bones.findIndex((b) => b.name === 'ball_' + lado); if (iFoot < 0) continue;
    const pts = [];
    for (let i = 0; i < si.count; i++) {
      let b = 0, w = -1; for (let q = 0; q < 4; q++) { const ww = sw.getComponent(i, q); if (ww > w) { w = ww; b = si.getComponent(i, q); } }
      if (b === iFoot || b === iBall) pts.push(body.getVertexPosition(i, v3).applyMatrix4(body.matrixWorld).clone());
    }
    if (!pts.length) continue;
    const pf = new THREE.Vector3().setFromMatrixPosition(bones[iFoot].matrixWorld), pb = new THREE.Vector3().setFromMatrixPosition(bones[iBall >= 0 ? iBall : iFoot].matrixWorld);
    const F = pb.clone().sub(pf).setY(0).normalize(), L = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), F);
    let f0 = Infinity, f1 = -Infinity, l0 = Infinity, l1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { const f = p.dot(F), l = p.dot(L); f0 = Math.min(f0, f); f1 = Math.max(f1, f); l0 = Math.min(l0, l); l1 = Math.max(l1, l); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const solaSo = tipo === 'tenis' || tipo === 'sapato', comp = (f1 - f0) * (solaSo ? 1.04 : 1.06), larg = (l1 - l0) * (solaSo ? 1.02 : 1.12), esp = solaSo ? 0.02 : 0.014, alt = y1 - y0;
    const centro = (f, l, y) => new THREE.Vector3().addScaledVector(F, f).addScaledVector(L, l).setY(y);
    const ori = new THREE.Matrix4().makeBasis(L, new THREE.Vector3(0, 1, 0), F);
    const peca = (geo, m, pos) => { const x = new THREE.Mesh(geo, m); x.quaternion.setFromRotationMatrix(ori); x.position.copy(pos); x.castShadow = false; x.name = 'sola:' + tipo; bones[iFoot].attach(x); out.push(x); };
    peca(new THREE.BoxGeometry(larg, esp, comp), mat, centro((f0 + f1) / 2, (l0 + l1) / 2, y0 + esp * (solaSo ? 0.35 : 0.2)));
    if (solaSo) {
      // tênis e sapato de verdade: meia casca de elipsoide em volta do pé (bico e calcanhar redondos, altura no
      // peito do pé), achatada embaixo, em cima da sola
      const alto = alt * (tipo === 'sapato' ? 0.5 : 0.58), e = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const P = e.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setXYZ(i, x * larg * 0.5 * (z > 0 ? 1 - 0.25 * z * z : 1), y * alto * (z > 0 ? 1 - 0.25 * z : 1 + 0.15 * z), z * comp * 0.5 * (z > 0 ? 1 : 0.92)); } // bico afinando e baixando, calcanhar mais alto
      e.computeVertexNormals();
      const corpoM = new THREE.MeshStandardMaterial({ color: cor, roughness: tipo === 'sapato' ? 0.38 : 0.7 });
      peca(e, corpoM, centro((f0 + f1) / 2 + comp * 0.02, (l0 + l1) / 2, y0 + esp * 0.6));
      out.at(-1).userData.calcado = true;
      continue;
    }
    if (tipo === 'sandalia') {
      peca(new THREE.BoxGeometry(larg * 1.02, alt * 0.12, comp * 0.12), tiraM, centro(f0 + (f1 - f0) * 0.72, (l0 + l1) / 2, y0 + alt * 0.32));
      peca(new THREE.BoxGeometry(larg * 0.98, alt * 0.12, comp * 0.1), tiraM, centro(f0 + (f1 - f0) * 0.3, (l0 + l1) / 2, y0 + alt * 0.42));
    } else {
      // chinelo de dedo: as duas tiras em V, do vão dos dedos para os lados
      const dedo = centro(f0 + (f1 - f0) * 0.8, (l0 + l1) / 2, y0 + alt * 0.2);
      for (const s of [-1, 1]) {
        const lado2 = centro(f0 + (f1 - f0) * 0.52, (l0 + l1) / 2 + s * larg * 0.46, y0 + alt * 0.12);
        const meio = dedo.clone().add(lado2).multiplyScalar(0.5).setY(y0 + alt * 0.4), dir = lado2.clone().sub(dedo);
        const x = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, dir.length()), tiraM);
        x.position.copy(meio); x.lookAt(meio.clone().add(dir)); x.name = 'sola:' + tipo; bones[iFoot].attach(x); out.push(x);
      }
    }
  }
  return out;
}
