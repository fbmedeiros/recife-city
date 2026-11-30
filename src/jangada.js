// Passeio de jangada até as piscinas naturais de Boa Viagem. Na beira d'água, uns 400 m ao norte do Parque Dona
// Lindu, Seu Lula deixa a jangada dele na areia molhada, de vela branca e azul. A pé, perto dele, B paga R$ 15 e
// você sai velejando sentado no banco: A/D vira o leme, W caça a vela (mais rápido) e S solta (devagar). A vela só
// rende com o vento de lado ou de popa; de frente pro vento ela panga e quase para. O caminho é ir até a boia das
// piscinas naturais, no arrecife a ~330 m da avenida, e voltar pra perto de Seu Lula em até 5 minutos. Na jangada
// o tubarão não incomoda. Encostar na areia longe do ponto de saída não deixa descer: tem que voltar pro Seu Lula.
import * as THREE from 'three';
import { makePerson } from './models.js';
import { spend } from './save.js';
import { conta } from './trofeus.js';

const VENTO = new THREE.Vector2(0.8, -0.6).normalize(); // mesma brisa das pipas: o ar anda pra esse lado
const PRECO = 15, TEMPO = 300, VMAX = 6.5, RAIO_BOIA = 14, RAIO_VOLTA = 16;
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
const MADEIRA = mat('#a07a4a'), ESCURA = mat('#6b4a2a');

function jangadaMesh() {
  const g = new THREE.Group();
  // casco de toras amarradas, vela triangular (latina) e banco
  for (let i = -2; i <= 2; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.2, 8), i % 2 ? MADEIRA : ESCURA); t.rotation.x = Math.PI / 2; t.position.set(i * 0.3, 0.12, 0); t.castShadow = true; g.add(t); }
  const banco = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.4), ESCURA); banco.position.set(0, 0.5, -1.2); g.add(banco);
  for (const sx of [-0.5, 0.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), ESCURA); p.position.set(sx, 0.35, -1.2); g.add(p); }
  const mastro = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 6, 8), ESCURA); mastro.position.set(0, 3.2, 1.0); g.add(mastro);
  const vela = new THREE.Group(); vela.position.set(0, 0.6, 1.0); g.add(vela);
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, 5.4); s.lineTo(-2.6, 0.3); s.closePath();
  const pano = new THREE.Mesh(new THREE.ShapeGeometry(s), mat('#f4f1ea', { side: THREE.DoubleSide })); pano.rotation.y = Math.PI / 2; vela.add(pano);
  const faixa = new THREE.Shape(); faixa.moveTo(0, 2.2); faixa.lineTo(0, 3.2); faixa.lineTo(-1.2, 2.6); faixa.lineTo(-1.7, 1.6); faixa.closePath();
  const fx = new THREE.Mesh(new THREE.ShapeGeometry(faixa), mat('#2a6fb5', { side: THREE.DoubleSide })); fx.rotation.y = Math.PI / 2; fx.position.x = 0.01; vela.add(fx);
  g.userData.vela = vela;
  return g;
}

function boiaMesh() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), mat('#ff6b1a', { emissive: '#ff6b1a', emissiveIntensity: 0.25 })); g.add(b);
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), mat('#dddddd')); h.position.y = 1.4; g.add(h);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), mat('#ffd166', { side: THREE.DoubleSide, emissive: '#ffd166', emissiveIntensity: 0.3 })); band.position.set(0.45, 2.3, 0); g.add(band);
  // pedras do arrecife em volta, aparecendo na maré baixa
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28, r = 6 + (i % 3) * 3; const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + (i % 4) * 0.35, 0), mat('#6d6150')); p.position.set(Math.cos(a) * r, -0.25, Math.sin(a) * r); p.scale.y = 0.45; g.add(p); }
  return g;
}

export class Jangada {
  constructor({ scene, world, hud, player, sharks, praia }) {
    Object.assign(this, { scene, world, hud, player, sharks, praia });
    this.S = null; this.g = null; this.f = 0; this.s = 0; this.ponto = null; this.alvo = null;
    const L = world.pois.find((q) => q.name === 'Dona Lindu');
    for (const dz of [-400, -900, 400, 900]) {
      if (!L) break;
      const z = L.z + dz, ax = sharks.avX(z), m = praia.meioAreia(z); if (ax == null || m == null) continue;
      // anda da areia pro mar até achar água: a jangada fica na beirinha
      let x = null; for (let q = m; q < ax + 260; q += 1) if (world.isWater(q, z)) { x = q; break; }
      if (x == null) continue;
      const bx = ax + 330, bz = z + 140;
      if (!world.isWater(bx, bz) || !world.isWater(x + 40, z)) continue;
      this.ponto = { x: x + 1.5, z, areia: x - 2.5 }; this.alvo = { x: bx, z: bz }; break;
    }
  }

  get ativo() { return !!this.S; }
  get perto() { if (!this.ponto || this.S || this.player.vehicle || !this.g) return false; const P = this.player.pos; return Math.hypot(this.ponto.areia - P.x, this.ponto.z - P.z) < 5; }
  get hint() {
    if (this.S) return this.S.foi ? 'Volta pro Seu Lula · A/D leme · W caça a vela · S solta' : 'Vai até a boia laranja · A/D leme · W caça a vela · S solta';
    return this.perto ? `B — passeio de jangada até as piscinas naturais (R$ ${PRECO})` : '';
  }

  b() {
    if (this.S) { const d = Math.hypot(this.S.x - this.ponto.x, this.S.z - this.ponto.z); if (d < RAIO_VOLTA) this.fim(this.S.foi ? 'voltou' : 'desistiu'); else this.hud.flash('No meio do mar não dá pra descer, boy! Volta pro Seu Lula.'); return true; }
    if (!this.perto) return false;
    if (!spend(PRECO)) { this.hud.say(this.lula, `O passeio é R$ ${PRECO}, meu filho. Volta quando tiver.`, 3); return true; }
    const h = Math.atan2(1, 0); // proa pro mar (x+)
    this.S = { x: this.ponto.x + 2, z: this.ponto.z, h, v: 0, t: TEMPO, foi: false, vela: 0.6 };
    this.player.naJangada = true;
    this.jg.visible = false; // a da areia some: você está nela
    this.hud.say(this.lula, 'Segura o leme e respeita o vento, visse? Vai com Deus!', 3);
    this.hud.banner('Passeio de jangada', 'Vai até a boia laranja das piscinas naturais e volta pro Seu Lula. A/D leme, W caça a vela, S solta.', 4.5);
    this.barco = jangadaMesh(); this.scene.add(this.barco);
    return true;
  }

  controle(f, s) { this.f = f; this.s = s; }

  // eficiência da vela pelo ângulo entre a proa e o vento: de frente panga, de lado rende mais, de popa rende bem
  static rende(h) {
    const hx = Math.sin(h), hz = Math.cos(h), c = hx * VENTO.x + hz * VENTO.y, ang = Math.acos(Math.max(-1, Math.min(1, c)));
    if (ang > 2.45) return 0.08;
    return 0.55 + 0.45 * Math.sin(Math.min(Math.PI / 2, ang * 1.15));
  }

  update(dt, t, cam) {
    this.monta(cam);
    const S = this.S; if (!S) return;
    S.t -= dt;
    S.vela = Math.max(0.25, Math.min(1, S.vela + this.f * dt * 0.8));
    S.h -= this.s * 0.9 * dt * (0.4 + Math.min(1, S.v / 3));
    const alvoV = VMAX * Jangada.rende(S.h) * S.vela;
    S.v += (alvoV - S.v) * Math.min(1, dt * 0.6);
    const nx = S.x + Math.sin(S.h) * S.v * dt, nz = S.z + Math.cos(S.h) * S.v * dt;
    if (this.world.isWater(nx, nz)) { S.x = nx; S.z = nz; } else S.v *= 0.5; // encalhou na areia
    const W = this.barco, y = -0.35 + Math.sin(t * 1.6) * 0.15;
    W.position.set(S.x, y, S.z); W.rotation.set(Math.sin(t * 1.3) * 0.05, S.h, Math.sin(t * 1.1) * 0.06);
    // a vela vira pro lado de onde o vento empurra
    const rel = Math.atan2(VENTO.x, VENTO.y) - S.h; W.userData.vela.rotation.y = Math.max(-1.2, Math.min(1.2, Math.sin(rel) * (1.3 - S.vela * 0.6)));
    // você sentado no banco, olhando pra frente
    const P = this.player; P.pos.x = S.x; P.pos.z = S.z; P.heading = S.h;
    const bx = Math.sin(S.h) * -1.2, bz = Math.cos(S.h) * -1.2;
    P.mesh.position.set(S.x + bx, y + 0.05, S.z + bz); P.mesh.rotation.set(0, S.h, 0);
    const db = Math.hypot(S.x - this.alvo.x, S.z - this.alvo.z);
    if (!S.foi && db < RAIO_BOIA) { S.foi = true; this.hud.banner('Piscinas naturais!', 'Água verdinha em cima do arrecife. Agora volta pro Seu Lula: contra o vento a vela panga, então vai de zigue-zague.', 4); }
    const dv = Math.hypot(S.x - this.ponto.x, S.z - this.ponto.z);
    if (S.foi && dv < RAIO_VOLTA) return this.fim('voltou');
    if (S.t <= 0) return this.fim('tempo');
    const m = Math.floor(S.t / 60), sg = Math.floor(S.t % 60);
    this.hud.objective(`${S.foi ? `Volta pro Seu Lula: ${Math.round(dv)} m` : `Boia das piscinas: ${Math.round(db)} m`} · vela ${Math.round(Jangada.rende(S.h) * 100)}% · ${m}:${String(sg).padStart(2, '0')}`);
  }

  // câmera atrás e acima da jangada
  cam() {
    const S = this.S; if (!S) return null;
    const bx = -Math.sin(S.h), bz = -Math.cos(S.h);
    return { pos: [S.x + bx * 11, 5.5, S.z + bz * 11], look: [S.x - bx * 6, 1.2, S.z - bz * 6], yaw: Math.atan2(bx, bz) };
  }

  fim(como) {
    const S = this.S; if (!S) return;
    this.S = null; this.player.naJangada = false; this.f = this.s = 0;
    this.scene.remove(this.barco); this.barco = null; if (this.jg) this.jg.visible = true;
    this.hud.objective(null);
    // desce na areia, do lado do Seu Lula
    const P = this.player; P.pos.x = this.ponto.areia - 1.5; P.pos.z = this.ponto.z + 1; P.mesh.position.set(P.pos.x, this.world.groundY(P.pos.x, P.pos.z), P.pos.z);
    if (como === 'voltou') { conta('jangada'); this.hud.banner('Que passeio arretado!', 'Foi nas piscinas naturais e voltou inteirinho. Seu Lula aprovou.', 4); this.hud.say(this.lula, 'Tu leva jeito pra jangadeiro, visse!', 3); }
    else if (como === 'tempo') this.hud.banner('O tempo acabou', 'Seu Lula foi buscar a jangada de canoa. Fica pra próxima!', 4);
    else this.hud.flash('Desistiu do passeio e devolveu a jangada.');
  }

  monta(cam) {
    if (!this.ponto) return;
    const d = Math.hypot(this.ponto.x - cam.x, this.ponto.z - cam.z);
    if (this.g && d > 500 && !this.S) { this.hud.forget(this.lula); this.scene.remove(this.g); this.g = null; }
    if (this.g || d > 450) return;
    const g = new THREE.Group();
    const jg = jangadaMesh(); jg.position.set(this.ponto.x, -0.25, this.ponto.z); jg.rotation.y = Math.PI / 2; g.add(jg); this.jg = jg;
    const ax = this.ponto.areia, y = this.world.groundY(ax, this.ponto.z);
    const lula = makePerson({ tipo: 'idoso', shirt: '#f4f1ea', bottom: 'bermuda', pants: '#2a6fb5', hat: 'bone' });
    lula.position.set(ax, y, this.ponto.z - 1.5); lula.rotation.y = Math.PI / 2; g.add(lula); this.lula = lula;
    const boia = boiaMesh(); boia.position.set(this.alvo.x, -0.3, this.alvo.z); g.add(boia); this.boia = boia;
    this.scene.add(g); this.g = g;
  }
}
