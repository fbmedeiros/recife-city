// Pechincha no Mercado de São José: na banca de artesanato de Dona Zefinha, a pé, perto do mercado, B abre a
// conversa. Ela mostra uma peça com o preço da tabela; você escolhe quanto oferecer (botões de − e + de R$ 5, ou ←/→)
// e manda a proposta (Enter). Oferta acima do que ela tá pedindo: fecha na hora. Oferta razoável: ela baixa um pouco
// e contra-propõe. Oferta muito baixa: ela se aborrece. A paciência dela tem 4 pontos; acabou, fecha a banca pra
// você. Cada peça tem um preço mínimo escondido (60–75% da tabela). Comprada, a peça vai pras suas lembranças
// (save.lembrancas). Levar por 70% da tabela ou menos conta pro troféu de pechincha; juntar as 5 peças, pro outro.
import { save, persist, spend } from './save.js';
import { conta } from './trofeus.js';

export const PECAS = [
  { id: 'barro', nome: 'Bonequinho de barro', desc: 'Um sanfoneiro de barro pintado, do tamanho da mão.', tabela: 60 },
  { id: 'xilo', nome: 'Xilogravura de cordel', desc: 'Gravura de um cangaceiro dançando frevo, carimbada em papel.', tabela: 40 },
  { id: 'rede', nome: 'Rede de varanda', desc: 'Rede de algodão listrada, com varanda de crochê.', tabela: 120 },
  { id: 'areia', nome: 'Garrafinha de areia colorida', desc: 'Paisagem de praia feita de areia, camada por camada.', tabela: 30 },
  { id: 'palha', nome: 'Bolsa de palha', desc: 'Bolsa trançada de palha de coqueiro, com alça de couro.', tabela: 80 },
];
const BAIXA = ['Ô, meu filho, assim eu fico no prejuízo...', 'Hum... tá bom, faço um precinho.', 'Só porque tu é simpático, visse?'];
const BRAVA = ['Tá me tirando, é? Isso aqui é feito à mão!', 'Oxe! Com esse dinheiro não compra nem a linha!', 'Vá pechinchar noutra banca, vá!'];
const FECHA = ['Fechado! Leva com carinho.', 'Negócio feito! Volta sempre.', 'É tua! Embrulhei no jornal.'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// regra pura: dado o pedido atual, o mínimo e a oferta, o que ela responde
export function responde(pedido, minimo, oferta) {
  if (oferta >= pedido) return { r: 'fecha', preco: pedido };
  if (oferta >= minimo && pedido - oferta <= Math.max(5, pedido * 0.08)) return { r: 'fecha', preco: oferta };
  if (oferta < minimo * 0.75) return { r: 'brava', pedido };
  const novo = Math.max(minimo, Math.min(pedido - 5, Math.round((pedido - (pedido - oferta) * 0.65) / 5) * 5));
  return { r: 'baixa', pedido: novo };
}

export class Pechincha {
  constructor({ world, hud, player }) {
    Object.assign(this, { world, hud, player });
    this.mercado = world.pois.find((p) => p.name === 'Mercado de São José') || null;
    this.S = null; this.el = null;
    save.lembrancas ||= [];
    this.tecla = (e) => {
      if (!this.S) return;
      if (e.code === 'Escape') this.fecha();
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.ajusta(-5);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.ajusta(5);
      else if (e.code === 'Enter' || e.code === 'Space') this.oferece();
      e.preventDefault(); e.stopImmediatePropagation();
    };
  }

  get aberto() { return !!this.S; }
  get perto() { if (!this.mercado || this.S || this.player.vehicle) return false; const P = this.player.pos; return Math.hypot(this.mercado.x - P.x, this.mercado.z - P.z) < 30; }
  get hint() { return this.perto ? 'B — pechinchar artesanato na banca de Dona Zefinha' : ''; }

  b() {
    if (!this.perto) return false;
    if (Date.now() < (this.zanga || 0)) { this.hud.flash('Dona Zefinha ainda tá zangada. Dá uma volta e volta daqui a pouco.'); return true; }
    this.abre(); return true;
  }

  abre(id) {
    const falta = PECAS.filter((p) => !save.lembrancas.includes(p.id));
    const peca = PECAS.find((p) => p.id === id) || (falta.length ? falta[Math.floor(Math.random() * falta.length)] : PECAS[Math.floor(Math.random() * PECAS.length)]);
    const minimo = Math.round(peca.tabela * (0.6 + Math.random() * 0.15));
    this.S = { peca, minimo, pedido: peca.tabela, oferta: Math.round(peca.tabela * 0.5 / 5) * 5, paciencia: 4, fala: `Dona Zefinha: "Essa aqui é ${peca.tabela} reais. Coisa fina, visse?"`, fim: null };
    if (!this.el) {
      this.el = document.createElement('div'); this.el.id = 'pechincha'; document.body.appendChild(this.el);
      this.el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !this.S) return; e.stopPropagation(); const a = b.dataset.a; if (a === 'menos') this.ajusta(-5); else if (a === 'mais') this.ajusta(5); else if (a === 'oferta') this.oferece(); else if (a === 'outra') this.abre(); else this.fecha(); });
    }
    this.el.classList.remove('hidden');
    addEventListener('keydown', this.tecla, true);
    this.desenha();
  }

  ajusta(d) { const S = this.S; if (!S || S.fim) return; S.oferta = Math.max(5, Math.min(S.pedido, S.oferta + d)); this.desenha(); }

  oferece() {
    const S = this.S; if (!S || S.fim) return;
    const R = responde(S.pedido, S.minimo, S.oferta);
    if (R.r === 'fecha') return this.compra(R.preco);
    S.paciencia -= R.r === 'brava' ? 2 : 1;
    if (R.r === 'baixa') { S.pedido = R.pedido; S.fala = `Dona Zefinha: "${pick(BAIXA)} Faço por ${S.pedido}."`; }
    else S.fala = `Dona Zefinha: "${pick(BRAVA)}"`;
    if (S.paciencia <= 0) { S.fim = 'brava'; this.zanga = Date.now() + 90000; S.fala = 'Dona Zefinha cansou: "Hoje não vendo mais pra tu, não!" Volta outra hora.'; }
    this.desenha();
  }

  compra(preco) {
    const S = this.S;
    if (!spend(preco)) { S.fala = `Dona Zefinha: "Fechado em ${preco}... mas cadê o dinheiro, meu filho?"`; this.desenha(); return; }
    const nova = !save.lembrancas.includes(S.peca.id);
    if (nova) { save.lembrancas.push(S.peca.id); persist(); }
    const pct = Math.round((preco / S.peca.tabela) * 100);
    if (pct <= 70) conta('pechincha');
    if (nova && PECAS.every((p) => save.lembrancas.includes(p.id))) conta('lembrancas');
    S.fim = 'comprou'; S.preco = preco;
    S.fala = `Dona Zefinha: "${pick(FECHA)}" Pagou R$ ${preco} (${pct}% da tabela).${pct <= 70 ? ' Pechincha de mestre!' : ''}`;
    this.desenha();
  }

  desenha() {
    const S = this.S, p = S.peca, col = save.lembrancas.length;
    const bolinhas = '●'.repeat(Math.max(0, S.paciencia)) + '○'.repeat(4 - Math.max(0, S.paciencia));
    const botoes = S.fim
      ? `<button data-a="outra" class="pc-b">Ver outra peça</button><button data-a="sair" class="pc-b pc-ok">Sair da banca</button>`
      : `<button data-a="menos" class="pc-b">− R$ 5</button><b class="pc-of">R$ ${S.oferta}</b><button data-a="mais" class="pc-b">+ R$ 5</button><button data-a="oferta" class="pc-b pc-ok">Oferecer</button>`;
    this.el.innerHTML = `<div class="pc-cx"><div class="pc-top"><b>Banca de Dona Zefinha · Mercado de São José</b><button data-a="sair" class="pc-x">Sair ✕</button></div>
      <div class="pc-peca"><b>${p.nome}</b><span>${p.desc}</span><small>Tabela: R$ ${p.tabela} · ela pede agora: <b>R$ ${S.pedido}</b></small></div>
      <div class="pc-fala">${S.fala}</div>
      <div class="pc-pac">Paciência dela: <span>${bolinhas}</span> · Lembranças: ${col}/${PECAS.length} · Você tem R$ ${save.money}</div>
      <div class="pc-acao">${botoes}</div>
      <div class="pc-dica">←/→ muda a oferta · Enter oferece · Esc sai</div></div>`;
    if (S.fim && this.el.querySelector('[data-a="outra"]') && S.fim === 'brava') this.el.querySelector('[data-a="outra"]').remove();
  }

  fecha() { removeEventListener('keydown', this.tecla, true); this.S = null; this.el?.classList.add('hidden'); }
}
