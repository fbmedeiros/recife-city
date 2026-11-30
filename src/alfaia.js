// Tocar alfaia no ensaio de maracatu de baque virado (os ensaios das comunidades, em src/culture.js). A pé, perto
// do ensaio, B pede uma alfaia ao mestre do apito e abre a tela do baque: as batidas vêm descendo e você bate na
// linha com B, Espaço ou tocando na tela. São 8 compassos a 112 BPM (o mesmo andamento dos tambores do ensaio), com
// o gonguê marcando o tempo. Batida na hora certa vale "Na mosca!" (até 90 ms) ou "Boa!" (até 180 ms); fora disso,
// ou batida sem nota, é "Atravessou!". Acertando 70% ou mais, o mestre chama pro próximo ensaio (troféu).
import { addMoney } from './save.js';
import { conta } from './trofeus.js';

const BPM = 112, PASSO = 60000 / BPM / 4, COMPASSOS = 8, MOSCA = 90, BOA = 180, ANTES = 1800;
// padrões de baque (16 passos por compasso); vão ficando mais cheios
const PADROES = [
  [0, 4, 8, 12],
  [0, 4, 8, 12],
  [0, 3, 6, 8, 12],
  [0, 3, 6, 8, 12],
  [0, 3, 6, 8, 10, 12, 14],
  [0, 3, 6, 8, 10, 12, 14],
  [0, 2, 3, 6, 8, 10, 11, 14],
  [0, 3, 6, 8, 10, 12, 13, 14, 15],
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Alfaia {
  constructor({ world, hud, player, audio }) {
    Object.assign(this, { world, hud, player, audio });
    this.ensaios = world.pois.filter((p) => /^Ensaio de Maracatu/.test(p.name));
    this.S = null; this.el = null; this.raf = 0;
    this.tecla = (e) => {
      if (!this.S) return;
      if (e.code === 'Escape') this.fecha();
      else if ((e.code === 'KeyB' || e.code === 'Space') && !e.repeat) this.bate();
      e.preventDefault(); e.stopImmediatePropagation();
    };
  }

  get aberto() { return !!this.S; }
  ensaioPerto() {
    if (this.S || this.player.vehicle) return null; const P = this.player.pos;
    return this.ensaios.find((q) => Math.hypot(q.x - P.x, q.z - P.z) < 14) || null;
  }
  get perto() { return !!this.ensaioPerto(); }
  get hint() { return this.perto ? 'B — pedir uma alfaia e tocar no ensaio de maracatu' : ''; }

  b() {
    const E = this.ensaioPerto(); if (!E) return false;
    this.abre(E.name.replace(/^Ensaio de Maracatu · /, ''));
    return true;
  }

  abre(lugar, agora = performance.now()) {
    const t0 = agora + ANTES, notas = [];
    PADROES.forEach((p, c) => p.forEach((s) => notas.push({ t: t0 + (c * 16 + s) * PASSO, r: null })));
    this.S = { lugar, t0, fim: t0 + COMPASSOS * 16 * PASSO + 400, notas, mosca: 0, boa: 0, erro: 0, sobra: 0, fala: 'O mestre apitou: prepara!', combo: 0, gong: -1, acabou: false };
    if (!this.el) {
      this.el = document.createElement('div'); this.el.id = 'alfaia'; document.body.appendChild(this.el);
      this.el.addEventListener('pointerdown', (e) => { if (!this.S) return; const b = e.target.closest('button'); if (b?.dataset.sair != null) return this.fecha(); if (b?.dataset.ok != null) return this.fecha(); if (!this.S.acabou) { e.preventDefault(); this.bate(); } });
    }
    this.el.innerHTML = `<div class="al-cx"><div class="al-top"><b>Baque virado · ${lugar}</b><button data-sair class="al-x">Sair ✕</button></div>
      <div class="al-pista"><div class="al-linha"></div></div><div class="al-fala"></div><div class="al-placar"></div><div class="al-dica">B, Espaço ou toque na tela na hora em que a batida chega na linha</div></div>`;
    this.pista = this.el.querySelector('.al-pista'); this.falaEl = this.el.querySelector('.al-fala'); this.placarEl = this.el.querySelector('.al-placar');
    for (const n of notas) { n.el = document.createElement('i'); n.el.className = 'al-n'; this.pista.appendChild(n.el); }
    this.el.classList.remove('hidden');
    addEventListener('keydown', this.tecla, true);
    const loop = () => { if (!this.S) return; this.quadro(performance.now()); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  som(f0, f1, dur, vol, ruido) {
    const A = this.audio; if (!A?.ctx || !A.hit) return;
    A.hit(A.master, A.ctx.currentTime, ruido ? { noise: true, f0, dur, vol, filter: 'bandpass' } : { f0, f1, dur, vol });
  }

  bate(agora = performance.now()) {
    const S = this.S; if (!S || S.acabou) return;
    this.som(92, 52, 0.35, 0.9);
    let best = null, bd = Infinity;
    for (const n of S.notas) { if (n.r) continue; const d = Math.abs(n.t - agora); if (d < bd) { bd = d; best = n; } }
    if (best && bd <= MOSCA) { best.r = 'mosca'; S.mosca++; S.combo++; S.fala = S.combo >= 8 ? `Na mosca! ${S.combo} seguidas!` : 'Na mosca!'; }
    else if (best && bd <= BOA) { best.r = 'boa'; S.boa++; S.combo++; S.fala = 'Boa!'; }
    else { S.sobra++; S.combo = 0; S.fala = 'Atravessou!'; }
    if (best?.r) best.el.classList.add(best.r);
    this.placar();
  }

  get nota() { const S = this.S; if (!S) return 0; const n = S.notas.length; return (S.mosca + S.boa * 0.6 - S.sobra * 0.25) / n; }

  placar() { const S = this.S; this.falaEl.textContent = S.fala; this.placarEl.textContent = `${S.mosca} na mosca · ${S.boa} boas · ${S.erro} perdidas · ${Math.max(0, Math.round(this.nota * 100))}%`; }

  quadro(agora) {
    const S = this.S; if (!S || S.acabou) return;
    const H = this.pista.clientHeight || 300, linha = H - 40, vel = (linha + 20) / ANTES;
    for (const n of S.notas) {
      const y = linha - (n.t - agora) * vel;
      if (!n.r && agora - n.t > BOA) { n.r = 'perdeu'; S.erro++; S.combo = 0; n.el.classList.add('perdeu'); this.placar(); }
      n.el.style.transform = `translateY(${y}px)`; n.el.style.opacity = y < -30 || y > H + 10 ? 0 : 1;
    }
    // gonguê no tempo (a cada 4 passos), enquanto a música corre
    const g = Math.floor((agora - S.t0) / (PASSO * 4));
    if (g !== S.gong && agora >= S.t0 - 2 && agora < S.fim - 400) { S.gong = g; this.som(g % 2 ? 1180 : 880, 0, 0.12, 0.25, true); }
    if (agora >= S.fim) this.termina();
  }

  termina() {
    const S = this.S; if (!S || S.acabou) return;
    for (const n of S.notas) if (!n.r) { n.r = 'perdeu'; S.erro++; }
    S.acabou = true;
    const p = Math.max(0, Math.round(this.nota * 100)), ok = this.nota >= 0.7;
    if (ok) { addMoney(10); conta('alfaia'); }
    const tit = ok ? `Baque firme! ${p}%` : `${p}%: o baque atravessou`;
    const sub = ok ? pick(['O mestre apitou: "Esse aí vem pro próximo ensaio!" Os batuqueiros dividiram R$ 10 do chapéu com você.', 'A rainha sorriu e a nação gritou teu nome. Ganhou R$ 10 do chapéu.']) : 'O mestre riu: "Tá quase! Volta no próximo ensaio e treina o ouvido." (precisa de 70%)';
    this.el.querySelector('.al-cx').insertAdjacentHTML('beforeend', `<div class="al-fim"><b>${tit}</b><span>${sub}</span><button data-ok>Devolver a alfaia</button></div>`);
    this.placar();
  }

  fecha() {
    cancelAnimationFrame(this.raf); removeEventListener('keydown', this.tecla, true);
    if (this.S && !this.S.acabou) this.hud.flash('Devolveu a alfaia no meio do baque.');
    this.S = null; this.el?.classList.add('hidden');
  }
}
