// Capa do jogo: tela de escolha de personagem no estilo "seleção de agente". Enquanto carrega, só o logo, a barra e as
// fotos com curiosidades (intro.js). Quando fica pronto, o logo sobe para o canto e aparece:
// - o personagem de verdade em 3D (o mesmo corpo do jogo, protagonista.js), girando devagar, com luz de contorno na
//   cor dele (arrastar gira);
// - à esquerda, a ficha: papel, nome grande, bairro, manha e a frase dele;
// - embaixo, os retratos (setas ← → trocam); à direita, o JOGAR (Enter);
// - os controles saem da capa e ficam no painel "Controles".
// Visual em src/capa.css. A lista de personagens continua em avatar.js; o que é só da capa (papel, bairro, cor) fica aqui.
import * as THREE from 'three';
import { carregarCorpo } from './protagonista.js';
import { AVATARES, retrato, coresDoAvatar, retratosRenderizados } from './avatar.js';

// nomes e histórias inventados; bairros e manhas são do Recife de verdade
const FICHA = {
  biu: { papel: 'Passista', bairro: 'Santo Amaro', manha: 'Frevo de sombrinha', frase: 'Bora, que o Galo não espera ninguém!', n1: 'Biu', n2: 'do Frevo', tom: '#ffd23f' },
  dandara: { papel: 'Batuqueira', bairro: 'Bomba do Hemetério', manha: 'Baque virado do maracatu', frase: 'Quando a alfaia fala, o Recife escuta.', n1: 'Dandara', n2: 'do Maracatu', tom: '#ff4d5a' },
  galego: { papel: 'Rato de praia', bairro: 'Boa Viagem', manha: 'Conhece cada quiosque da orla', frase: 'Tubarão? Vi um ontem, visse?', n1: 'Galego', n2: 'da Orla', tom: '#3bceac' },
  julia: { papel: 'Motorista de app', bairro: 'Casa Amarela', manha: 'Todo atalho (e todo buraco)', frase: 'Em dez minutos tô aí. De verdade.', n1: 'Júlia', n2: 'de Casa Amarela', tom: '#ff6bd6' },
  kae: { papel: 'Dançarino', bairro: 'Alto José do Pinho', manha: 'Passinho de brega-funk', frase: 'Calçada é palco, meu rei.', n1: 'Kaê', n2: 'do Passinho', tom: '#ff5a36' },
  severino: { papel: 'Rei do dominó', bairro: 'Casa Forte', manha: 'Trancar a partida', frase: 'No meu tempo isso aqui era tudo maré.', pre: 'Seu', n1: 'Severino', tom: '#4d96ff' },
};

export function montarCapa(avatar) {
  const start = document.getElementById('start'), esc = document.getElementById('escolha'), lista = document.getElementById('avatares');
  const play = document.getElementById('play'), canvas = document.getElementById('cp-3d');
  if (!start || !esc || !lista) return;
  const $ = (s) => start.querySelector(s);
  const ficha = { papel: $('.cp-papel'), nome: $('.cp-nome'), bio: $('.cp-bio'), dados: $('.cp-dados'), eco: $('.cp-eco') };

  lista.innerHTML = AVATARES.map((a) => `<button class="av-card" type="button" role="option" data-av="${a.id}" title="${a.nome}" aria-label="${a.nome}" style="--tom:${FICHA[a.id]?.tom || '#ffd166'}"><span class="cp-rosto">${retrato(a)}</span><b>${FICHA[a.id]?.n1 || a.nome}</b></button>`).join('');

  const mostra = () => {
    const A = avatar.atual, F = FICHA[A.id] || { n1: A.nome, tom: '#ffd166' };
    start.style.setProperty('--tom', F.tom);
    lista.querySelectorAll('.av-card').forEach((b) => { const on = b.dataset.av === A.id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    if (ficha.papel) ficha.papel.textContent = [F.papel, F.bairro].filter(Boolean).join(' · ');
    if (ficha.nome) ficha.nome.innerHTML = `${F.pre ? `<small>${F.pre}</small>` : ''}<span>${F.n1}</span>${F.n2 ? `<small>${F.n2}</small>` : ''}`;
    if (ficha.bio) ficha.bio.textContent = A.sub;
    if (ficha.dados) ficha.dados.innerHTML = `<div><dt>Bairro</dt><dd>${F.bairro || '—'}</dd></div><div><dt>Manha</dt><dd>${F.manha || '—'}</dd></div>${F.frase ? `<blockquote>“${F.frase}”</blockquote>` : ''}`;
    if (ficha.eco) ficha.eco.textContent = F.n1;
    // reinicia a animação de entrada da ficha
    start.classList.remove('cp-troca'); void start.offsetWidth; start.classList.add('cp-troca');
    palco?.mostra(A, F);
  };
  avatar.marca = mostra; // avatar.escolhe chama (também quando troca pelo celular)
  lista.querySelectorAll('.av-card').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); avatar.escolhe(b.dataset.av); }));
  // troca os desenhos pelos retratos renderizados do próprio corpo (avatar.js), quando o navegador tiver folga
  const retratos = () => retratosRenderizados?.(AVATARES, (a, url) => { const r = lista.querySelector(`.av-card[data-av="${a.id}"] .cp-rosto`); if (r) { r.innerHTML = ''; r.appendChild(Object.assign(new Image(), { src: url, alt: '', className: 'av-foto' })); } });

  // setas trocam, Enter joga (só com a capa aberta e o painel de controles fechado)
  const painel = document.getElementById('cp-painel');
  const abrePainel = (on) => painel?.classList.toggle('hidden', !on);
  $('#cp-controles')?.addEventListener('click', (e) => { e.stopPropagation(); abrePainel(true); });
  painel?.addEventListener('click', (e) => { if (e.target === painel || e.target.closest('.cp-fecha')) abrePainel(false); });
  addEventListener('keydown', (e) => {
    if (start.classList.contains('hidden')) return;
    if (painel && !painel.classList.contains('hidden')) { if (e.code === 'Escape') abrePainel(false); return; }
    if (esc.classList.contains('hidden')) return;
    const i = AVATARES.findIndex((a) => a.id === avatar.atual.id);
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') { e.preventDefault(); avatar.escolhe(AVATARES[(i + (e.code === 'ArrowRight' ? 1 : AVATARES.length - 1)) % AVATARES.length].id); }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && play && !play.classList.contains('hidden')) { e.preventDefault(); play.click(); }
  });

  // pronto (main.js tira o hidden da escolha): logo sobe, ficha e 3D aparecem; capa fechada: desliga o 3D
  let palco = null;
  const pronto = () => {
    if (esc.classList.contains('hidden') || start.classList.contains('pronto')) return;
    start.classList.add('pronto');
    if (canvas && !palco) { try { palco = criarPalco(canvas); } catch (e) { console.warn('capa: sem 3D', e); } }
    mostra();
    setTimeout(retratos, 1500); // requestIdleCallback nunca dispara com o jogo rodando
  };
  new MutationObserver(pronto).observe(esc, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => { if (start.classList.contains('hidden')) { palco?.desliga(); palco = null; } }).observe(start, { attributes: true, attributeFilter: ['class'] });
  pronto();
  mostra();
}

// palco 3D: o corpo do jogo (carregarCorpo) parado, com luz de contorno na cor do personagem. Cada personagem é
// carregado uma vez e guardado; depois do primeiro, os outros vêm em segundo plano para a troca ser na hora
function criarPalco(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  const alvo = new THREE.Vector3(0, 0.95, 0);
  scene.add(new THREE.HemisphereLight('#ffe9d6', '#3a2a4a', 1.2));
  const chave = new THREE.DirectionalLight('#fff1dc', 2.6); chave.position.set(-2.5, 3, 4); scene.add(chave);
  // contorno na cor do personagem, misturada com branco (forte demais tinge o cabelo escuro)
  const contorno = new THREE.DirectionalLight('#ffd23f', 2.6); contorno.position.set(2.5, 2.2, -3); scene.add(contorno);
  const contorno2 = new THREE.DirectionalLight('#ffd23f', 1.2); contorno2.position.set(-2.8, 1.5, -2.5); scene.add(contorno2);
  // sombra de contato: borrão no chão
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = 0.002; scene.add(sombra);

  const cache = new Map(), carrega = (A) => {
    if (!cache.has(A.id)) cache.set(A.id, carregarCorpo(coresDoAvatar ? coresDoAvatar(A) : { sexo: A.sexo, pele: A.pele, barba: A.barba, corte: A.hair, cabelo: A.hairColor, regata: A.shirt, bermuda: A.pants, tenis: A.shoes }));
    return cache.get(A.id);
  };
  let atual = null, pedido = 0, giro = -0.35, arrasto = null, t = 0, entra = 1, preCarregou = false;
  const enquadra = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // corpo inteiro (com folga) cabendo na altura e na largura
    const dist = Math.max(2.15 / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), 1.1 / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.aspect);
    camera.position.set(0, 1.05, dist); camera.lookAt(alvo); camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(enquadra); ro.observe(canvas); enquadra();
  canvas.addEventListener('pointerdown', (e) => { arrasto = { x: e.clientX, g: giro }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (arrasto) giro = arrasto.g + (e.clientX - arrasto.x) * 0.01; });
  const solta = () => { arrasto = null; };
  canvas.addEventListener('pointerup', solta); canvas.addEventListener('pointercancel', solta);

  const relogio = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.05, relogio.getDelta()); t += dt;
    if (atual) {
      atual.mixer.update(dt); atual.relaxa?.();
      if (!arrasto) giro += (-0.35 + Math.sin(t * 0.35) * 0.35 - giro) * Math.min(1, dt * 0.8);
      entra = Math.max(0, entra - dt * 3.2);
      const k = entra * entra;
      atual.raiz.rotation.y = giro; atual.raiz.position.x = k * 0.5; atual.raiz.position.y = -k * 0.05;
    }
    renderer.render(scene, camera);
  });

  return {
    async mostra(A, F) {
      contorno.color.set(F.tom).lerp(new THREE.Color('#ffffff'), 0.45); contorno2.color.copy(contorno.color);
      const n = ++pedido;
      let c; try { c = await carrega(A); } catch (e) { console.warn('capa: corpo não carregou', e); return; }
      if (n !== pedido) return;
      if (atual) scene.remove(atual.raiz);
      atual = c; scene.add(c.raiz); entra = 1;
      // entra dançando e acalma em "parado"
      const { Dance_Loop: danca, Idle_Loop: parado } = c.acoes;
      c.mixer.stopAllAction();
      if (danca && parado) { danca.reset().play(); parado.reset().play(); parado.setEffectiveWeight(0); setTimeout(() => { if (atual === c) { parado.setEffectiveWeight(1); danca.crossFadeTo(parado, 0.6, false); } }, 1600); }
      else parado?.reset().play();
      if (!preCarregou) { preCarregou = true; (async () => { for (const B of AVATARES) { if (!renderer) return; await carrega(B).catch(() => {}); } })(); }
    },
    desliga() {
      renderer.setAnimationLoop(null); ro.disconnect();
      scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) if (m) { m.map?.dispose?.(); m.dispose?.(); } });
      for (const p of cache.values()) p.then((c) => c.raiz.traverse((o) => { o.geometry?.dispose?.(); })).catch(() => {});
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
