// Sinuca no boteco: a pé, na calçada de um bar (os botecos de src/boemia.js), B entra pra mesa de sinuca do fundo.
// Seu Zé desafia: R$ 10 de aposta, e você tem que encaçapar as 7 bolas em até 14 tacadas (a branca caindo é falta:
// conta uma tacada a mais e ela volta pro lugar). Ganhando, leva R$ 30. A mesa é desenhada em 2D (vista de cima),
// com bolas que batem entre si e nas tabelas e perdem velocidade no pano.
// Mirar: arrasta pra trás a partir da mesa (estilingue) e solta; ou A/D gira a mira, W/S muda a força, Espaço tacada.
import { addMoney, spend } from './save.js';
import { conta } from './trofeus.js';

const W = 2.0, H = 1.0, R = 0.028, BOCA = 0.06, ATRITO = 0.55, APOSTA = 10, PREMIO = 30, MAX = 14;
const CORES = ['#f2c200', '#1d5fa8', '#d7263d', '#7b2d8b', '#ff7f11', '#1f8a4c', '#8b1e1e'];
const BOCAS = [[0, 0], [W / 2, -0.012], [W, 0], [0, H], [W / 2, H + 0.012], [W, H]];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// física pura (sem DOM), testável
export class Mesa {
  constructor() {
    this.bolas = [{ n: 0, x: 0.5, y: 0.5, vx: 0, vy: 0, fora: false }];
    // triângulo de 7 (1 + 2 + 3 + 1 na ponta de trás)
    const lin = [[0], [-1, 1], [-2, 0, 2], [0]]; let n = 1;
    lin.forEach((l, i) => l.forEach((k) => { this.bolas.push({ n: n++, x: 1.45 + i * R * 1.75, y: 0.5 + k * R * 1.02, vx: 0, vy: 0, fora: false }); }));
  }
  get branca() { return this.bolas[0]; }
  get parada() { return this.bolas.every((b) => b.fora || Math.hypot(b.vx, b.vy) < 0.005); }
  tacada(ang, forca) { const b = this.branca; const v = 0.4 + forca * 3.2; b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v; }
  // avança a física; devolve as bolas que caíram neste passo
  passo(dt) {
    const caiu = [], vivas = this.bolas.filter((b) => !b.fora);
    for (let it = 0; it < 4; it++) {
      const h = dt / 4;
      for (const b of vivas) { b.x += b.vx * h; b.y += b.vy * h; }
      // choque entre bolas (elástico, massas iguais)
      for (let i = 0; i < vivas.length; i++) for (let j = i + 1; j < vivas.length; j++) {
        const a = vivas[i], c = vivas[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
        if (d >= 2 * R || d === 0) continue;
        const nx = dx / d, ny = dy / d, sep = (2 * R - d) / 2;
        a.x -= nx * sep; a.y -= ny * sep; c.x += nx * sep; c.y += ny * sep;
        const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny; if (rel <= 0) continue;
        a.vx -= rel * nx; a.vy -= rel * ny; c.vx += rel * nx; c.vy += rel * ny;
      }
      for (const b of vivas) {
        if (b.fora) continue;
        if (BOCAS.some(([px, py]) => Math.hypot(b.x - px, b.y - py) < BOCA)) { b.fora = true; b.vx = b.vy = 0; caiu.push(b); continue; }
        if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) * 0.8; } if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx) * 0.8; }
        if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.8; } if (b.y > H - R) { b.y = H - R; b.vy = -Math.abs(b.vy) * 0.8; }
      }
    }
    for (const b of vivas) { const v = Math.hypot(b.vx, b.vy); if (v < 0.005) { b.vx = b.vy = 0; continue; } const k = Math.max(0, v - ATRITO * dt) / v; b.vx *= k; b.vy *= k; }
    return caiu;
  }
  // branca volta pro lugar (num ponto livre perto da marca)
  repoe() { const b = this.branca; b.fora = false; b.vx = b.vy = 0; for (let y = 0.5; y < 0.95; y += 0.06) for (const s of [1, -1]) { const yy = 0.5 + (y - 0.5) * s; if (this.bolas.every((o) => o === b || o.fora || Math.hypot(o.x - 0.5, o.y - yy) > 2.2 * R)) { b.x = 0.5; b.y = yy; return; } } }
}

export class Sinuca {
  constructor({ world, hud, player }) {
    Object.assign(this, { world, hud, player });
    this.bares = world.pois.filter((p) => p.kind === 'bar' && !/clube|restaurante|hotel/i.test(p.name));
    this.M = null; this.el = null; this.raf = 0;
    this.tecla = (e) => {
      if (!this.M) return;
      const S = this.S;
      if (e.code === 'Escape') this.fecha();
      else if (e.code === 'KeyA' || e.code === 'ArrowLeft') S.ang -= 0.035;
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') S.ang += 0.035;
      else if (e.code === 'KeyW' || e.code === 'ArrowUp') S.forca = Math.min(1, S.forca + 0.05);
      else if (e.code === 'KeyS' || e.code === 'ArrowDown') S.forca = Math.max(0.05, S.forca - 0.05);
      else if (e.code === 'Space' && !e.repeat) this.bate();
      e.preventDefault(); e.stopImmediatePropagation();
    };
  }

  get aberto() { return !!this.M; }
  barPerto() { if (this.M || this.player.vehicle) return null; const P = this.player.pos; return this.bares.find((q) => Math.hypot(q.x - P.x, q.z - P.z) < 7) || null; }
  get perto() { return !!this.barPerto(); }
  get hint() { const B = this.barPerto(); return B ? `B — jogar sinuca no ${B.name} (aposta R$ ${APOSTA})` : ''; }

  b() {
    const B = this.barPerto(); if (!B) return false;
    if (!spend(APOSTA)) { this.hud.flash(`Seu Zé: "A aposta é R$ ${APOSTA}, meu filho. Sem dinheiro, só olhando."`); return true; }
    this.abre(B.name);
    return true;
  }

  abre(bar) {
    this.M = new Mesa(); this.S = { bar, ang: 0, forca: 0.55, tac: 0, fim: null, fala: `Seu Zé: "Encaçapa as 7 em até ${MAX} tacadas e leva R$ ${PREMIO}."`, arr: null };
    if (!this.el) {
      this.el = document.createElement('div'); this.el.id = 'sinuca'; document.body.appendChild(this.el);
      this.el.innerHTML = `<div class="sn-cx"><div class="sn-top"><b class="sn-bar"></b><button data-sair class="sn-x">Sair ✕</button></div><canvas width="880" height="480"></canvas><div class="sn-fala"></div><div class="sn-placar"></div><div class="sn-dica">Arrasta pra trás a partir da mesa e solta (estilingue) · ou A/D mira, W/S força, Espaço tacada</div></div>`;
      this.cv = this.el.querySelector('canvas'); this.g = this.cv.getContext('2d');
      this.el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.dataset.sair != null || b.dataset.ok != null) this.fecha(); });
      const pos = (e) => { const r = this.cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 880, ((e.clientY - r.top) / r.height) * 480]; };
      this.cv.addEventListener('pointerdown', (e) => { if (!this.M || this.S.fim || !this.M.parada) return; this.S.arr = pos(e); this.cv.setPointerCapture(e.pointerId); });
      this.cv.addEventListener('pointermove', (e) => { const S = this.S; if (!S?.arr) return; const [x, y] = pos(e), dx = S.arr[0] - x, dy = S.arr[1] - y, d = Math.hypot(dx, dy); if (d > 6) { S.ang = Math.atan2(dy, dx); S.forca = Math.min(1, d / 260); } });
      this.cv.addEventListener('pointerup', () => { const S = this.S; if (!S?.arr) return; S.arr = null; this.bate(); });
    }
    this.el.querySelector('.sn-bar').textContent = `Sinuca · ${bar}`;
    this.el.querySelector('.sn-cx .sn-fim')?.remove();
    this.el.classList.remove('hidden');
    addEventListener('keydown', this.tecla, true);
    let t0 = performance.now();
    const loop = (t) => { if (!this.M) return; const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; this.avanca(dt); this.desenha(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
    this.placar();
  }

  bate() {
    const S = this.S; if (!this.M || S.fim || !this.M.parada) return false;
    this.M.tacada(S.ang, S.forca); S.tac++; S.rolando = true; S.caiuNessa = 0;
    this.placar();
    return true;
  }

  avanca(dt) {
    const S = this.S, M = this.M; if (!M || !S.rolando) return;
    for (const b of M.passo(dt)) {
      if (b.n === 0) { S.falta = true; S.fala = 'Falta! A branca caiu. Conta uma tacada a mais.'; }
      else { S.caiuNessa++; S.fala = pick(['Na caçapa!', 'Arretado, que tacada!', 'Seu Zé: "Hum... sorte."', 'Essa foi limpinha!']); }
    }
    if (M.parada) {
      S.rolando = false;
      if (S.falta) { S.falta = false; S.tac++; M.repoe(); }
      else if (!S.caiuNessa) S.fala = pick(['Não caiu nenhuma.', 'Seu Zé: "Tá treinando, é?"', 'Passou raspando!']);
      const resta = M.bolas.filter((b) => b.n && !b.fora).length;
      if (!resta) this.termina(true); else if (S.tac >= MAX) this.termina(false);
      this.placar();
    }
  }

  termina(ganhou) {
    const S = this.S; S.fim = ganhou ? 'ganhou' : 'perdeu';
    if (ganhou) { addMoney(PREMIO); conta('sinuca'); }
    const tit = ganhou ? `Limpou a mesa em ${S.tac} tacadas!` : 'Acabaram as tacadas';
    const sub = ganhou ? `Seu Zé pagou a aposta: +R$ ${PREMIO}. "Volta amanhã que eu quero revanche!"` : `Ficaram ${this.M.bolas.filter((b) => b.n && !b.fora).length} bolas na mesa. Seu Zé ficou com os R$ ${APOSTA}.`;
    this.el.querySelector('.sn-cx').insertAdjacentHTML('beforeend', `<div class="sn-fim"><b>${tit}</b><span>${sub}</span><button data-ok>Sair do bar</button></div>`);
  }

  placar() {
    const S = this.S, resta = this.M.bolas.filter((b) => b.n && !b.fora).length;
    this.el.querySelector('.sn-fala').textContent = S.fala;
    this.el.querySelector('.sn-placar').textContent = `Tacadas: ${S.tac}/${MAX} · bolas na mesa: ${resta} · força ${Math.round(S.forca * 100)}%`;
  }

  desenha() {
    const g = this.g, M = this.M, S = this.S, ox = 40, oy = 40, k = 400; // 1 m = 400 px
    g.clearRect(0, 0, 880, 480);
    g.fillStyle = '#5a3a1e'; g.fillRect(0, 0, 880, 480);
    g.fillStyle = '#1f7a3a'; g.fillRect(ox, oy, W * k, H * k);
    g.fillStyle = '#0b0b0b'; for (const [px, py] of BOCAS) { g.beginPath(); g.arc(ox + px * k, oy + py * k, BOCA * k * 0.85, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.moveTo(ox + 0.5 * k, oy); g.lineTo(ox + 0.5 * k, oy + H * k); g.stroke();
    for (const b of M.bolas) {
      if (b.fora) continue;
      const x = ox + b.x * k, y = oy + b.y * k;
      g.fillStyle = b.n ? CORES[b.n - 1] : '#f8f8f2'; g.beginPath(); g.arc(x, y, R * k, 0, 7); g.fill();
      if (b.n) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, R * k * 0.5, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = 'bold 10px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.n, x, y + 0.5); }
    }
    // taco e mira, com a bola parada
    if (M.parada && !S.fim) {
      const b = M.branca, x = ox + b.x * k, y = oy + b.y * k, c = Math.cos(S.ang), s = Math.sin(S.ang);
      g.setLineDash([6, 6]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + c * 260, y + s * 260); g.stroke(); g.setLineDash([]);
      const rec = 14 + S.forca * 50; g.strokeStyle = '#d8b07a'; g.lineWidth = 6; g.beginPath(); g.moveTo(x - c * rec, y - s * rec); g.lineTo(x - c * (rec + 230), y - s * (rec + 230)); g.stroke();
    }
  }

  fecha() {
    cancelAnimationFrame(this.raf); removeEventListener('keydown', this.tecla, true);
    if (this.M && !this.S.fim) this.hud.flash('Largou a partida no meio. Seu Zé ficou com a aposta.');
    this.M = null; this.el?.classList.add('hidden');
  }
}
