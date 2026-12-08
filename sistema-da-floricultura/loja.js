// Vitrine pública da floricultura: catálogo e formulário de pedido, sem login.
// Quem não tem login só consegue ler a vitrine e criar pedido novo (regras do Firestore).
// O preço que aparece aqui é uma estimativa: a floricultura confere os valores antes de montar.
// Demonstração: grava a vitrine fictícia no banco em memória antes de a página ler.
import './dados-exemplo.js';
import { initializeApp } from './_firebase/firebase-app.js';
import { getFirestore, doc, collection, getDoc, writeBatch } from './_firebase/firebase-firestore.js';
import { firebaseConfig, appCheckChave } from './firebase-config.js';
import { limparPedidoPublico } from './schema.js';

const app = initializeApp(firebaseConfig);
if (appCheckChave) {
  import('./_firebase/firebase-app-check.js').then(({ initializeAppCheck, ReCaptchaEnterpriseProvider }) => {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(appCheckChave), isTokenAutoRefreshEnabled: true });
  }).catch((e) => console.error(e));
}
const db = getFirestore(app);

const CATEGORIAS = ['Buquês', 'Arranjos', 'Cestas e presentes', 'Coroas e fúnebres', 'Plantas e vasos', 'Flores avulsas', 'Adicionais'];
const $ = (id) => document.getElementById(id);
const estado = { slug: '', v: null, carrinho: new Map(), ocupacao: {}, enviando: false };

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function brl(v) { return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDias(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  const x = new Date(a, m - 1, d + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
function fmtData(dia) { const [a, m, d] = dia.split('-'); return `${d}/${m}/${a}`; }
function agoraMin() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function horas(f) {
  const r = []; const re = /(\d{1,2})(?::(\d{2})|h(\d{2})?)/g; let m;
  while ((m = re.exec(String(f || '')))) r.push(Number(m[1]) * 60 + Number(m[2] || m[3] || 0));
  return r;
}
function soDigitos(s) { return String(s || '').replace(/\D/g, ''); }
function linkWhats(tel, texto) {
  let d = soDigitos(tel);
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto || '')}`;
}
let avisoTimer;
function aviso(msg, ruim) {
  const el = $('aviso');
  el.textContent = msg; el.classList.toggle('ruim', !!ruim); el.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { el.hidden = true; }, ruim ? 6000 : 3000);
}
function vazio(t) { return `<div class="vazio">${esc(t)}</div>`; }

function lerEndereco() {
  const m = /^\/loja\/([a-z0-9-]{3,40})\/?$/.exec(location.pathname);
  if (m) return m[1];
  const q = new URLSearchParams(location.search).get('l') || '';
  // Demonstração: sem endereço no link, abre a vitrine da loja fictícia.
  return /^[a-z0-9-]{3,40}$/.test(q) ? q : 'jardim-das-hortensias';
}

async function iniciar() {
  estado.slug = lerEndereco();
  if (!estado.slug) { $('v-conteudo').innerHTML = vazio('Endereço de vitrine inválido.'); return; }
  try {
    const s = await getDoc(doc(db, 'vitrines', estado.slug));
    if (!s.exists()) { $('v-conteudo').innerHTML = vazio('Vitrine não encontrada. Confira o link com a floricultura.'); return; }
    estado.v = s.data();
  } catch (e) {
    console.error(e);
    $('v-conteudo').innerHTML = vazio('Não foi possível abrir a vitrine. Confira a conexão e tente de novo.');
    return;
  }
  const v = estado.v;
  document.title = `${v.nome} · Faça seu pedido`;
  $('v-nome').textContent = v.nome;
  if (v.aviso) { $('v-aviso').textContent = v.aviso; $('v-aviso').hidden = false; }
  $('v-rodape').textContent = [v.nome, v.endereco, v.whatsapp ? 'WhatsApp ' + v.whatsapp : ''].filter(Boolean).join(' · ');
  if (!v.ativa) {
    $('v-conteudo').innerHTML = vazio('A vitrine está fechada para pedidos no momento.') +
      (v.whatsapp ? `<div class="linha-btn" style="margin-top:12px"><a class="btn" href="${esc(linkWhats(v.whatsapp, 'Olá! Quero fazer um pedido.'))}" target="_blank" rel="noopener">Falar pelo WhatsApp</a></div>` : '');
    return;
  }
  renderCatalogo();
}

function renderCatalogo() {
  const v = estado.v;
  const prods = (v.produtos || []).filter((p) => p && p.id && p.n);
  if (!prods.length) { $('v-conteudo').innerHTML = vazio('O catálogo ainda está sendo montado.'); atualizarCarrinho(); return; }
  const cats = [...new Set(prods.map((p) => p.c))].sort((a, b) => CATEGORIAS.indexOf(a) - CATEGORIAS.indexOf(b));
  let h = '';
  for (const c of cats) {
    h += `<h2 class="cat">${esc(c)}</h2><div class="produtos">` + prods.filter((p) => p.c === c).map((p) => {
      const q = estado.carrinho.get(p.id) || 0;
      return `<div class="produto"><div class="nome">${esc(p.n)}</div>${p.d ? `<div class="desc">${esc(p.d)}</div>` : '<div class="desc"></div>'}
        <div class="preco">${esc(brl(p.p))}</div>
        <div class="qtd"><button type="button" class="btn sec" data-menos="${esc(p.id)}" aria-label="Tirar um ${esc(p.n)}">&minus;</button><span aria-live="polite">${q}</span><button type="button" class="btn" data-mais="${esc(p.id)}" aria-label="Pôr um ${esc(p.n)}">+</button></div></div>`;
    }).join('') + '</div>';
  }
  $('v-conteudo').innerHTML = h;
  atualizarCarrinho();
}
function itensDoCarrinho() {
  const prods = new Map((estado.v.produtos || []).map((p) => [p.id, p]));
  const r = [];
  for (const [id, q] of estado.carrinho) {
    const p = prods.get(id);
    if (p && q > 0) r.push({ pid: id, n: String(p.n).slice(0, 80), q, p: Number(p.p) || 0 });
  }
  return r;
}
function somaItens() { return itensDoCarrinho().reduce((s, i) => s + i.q * i.p, 0); }
function atualizarCarrinho() {
  const itens = itensDoCarrinho();
  const n = itens.reduce((s, i) => s + i.q, 0);
  if (document.getElementById('form-pedido') || !document.querySelector('.produtos')) { $('v-carrinho').hidden = true; return; }
  $('v-carrinho').hidden = !n;
  $('v-qtd').textContent = n === 1 ? '1 item' : `${n} itens`;
  $('v-soma').textContent = brl(somaItens());
}
$('v-conteudo').addEventListener('click', (ev) => {
  const mais = ev.target.closest('[data-mais]');
  const menos = ev.target.closest('[data-menos]');
  if (mais || menos) {
    const id = (mais || menos).dataset[mais ? 'mais' : 'menos'];
    const q = Math.max(0, Math.min(20, (estado.carrinho.get(id) || 0) + (mais ? 1 : -1)));
    if (q) estado.carrinho.set(id, q); else estado.carrinho.delete(id);
    (mais || menos).parentElement.querySelector('span').textContent = q;
    atualizarCarrinho();
  }
});
$('v-ir').addEventListener('click', () => renderFormulario());

// ---------- Formulário ----------
function primeiroDia() {
  const lim = horas(estado.v.horaLimite)[0];
  return lim !== undefined && agoraMin() >= lim ? addDias(hoje(), 1) : hoje();
}
async function carregarOcupacao(dia) {
  try {
    const s = await getDoc(doc(db, 'vitrines', estado.slug, 'ocupacao', dia));
    estado.ocupacao = s.exists() ? s.data() : {};
  } catch (e) { estado.ocupacao = {}; }
}
function opcoesFaixa(dia) {
  const lim = Number(estado.v.limite) || 0;
  return (estado.v.faixas || []).map((f) => {
    const fim = horas(f).slice(-1)[0];
    const passou = dia === hoje() && fim !== undefined && agoraMin() >= fim - 30;
    const lotada = lim > 0 && (Number(estado.ocupacao[f]) || 0) >= lim;
    const off = passou || lotada;
    return `<option value="${esc(f)}"${off ? ' disabled' : ''}>${esc(f)}${lotada ? ' (esgotado)' : passou ? ' (encerrado)' : ''}</option>`;
  }).join('');
}
async function renderFormulario() {
  const v = estado.v;
  const dia = primeiroDia();
  await carregarOcupacao(dia);
  const bairros = v.bairros || [];
  const itens = itensDoCarrinho();
  $('v-conteudo').innerHTML = `
    <div class="linha-btn" style="margin:6px 0 4px"><button type="button" class="btn sec" id="v-voltar">Voltar ao catálogo</button></div>
    <form id="form-pedido" class="painel" novalidate>
      <h2>Seu pedido</h2>
      <div class="muted">${esc(itens.map((i) => `${i.q} ${i.n}`).join(', '))}</div>

      <h3 class="secao">Entrega</h3>
      <div class="escolha">
        <label><input type="radio" name="modo" value="entrega" checked> Entregar</label>
        ${v.retirada !== false ? '<label><input type="radio" name="modo" value="retirada"> Retirar na loja</label>' : ''}
      </div>
      <div class="grade2">
        <div><label for="f-data">Data</label><input id="f-data" type="date" min="${esc(dia)}" max="${esc(addDias(hoje(), 60))}" value="${esc(dia)}" required></div>
        <div><label for="f-faixa">Horário</label><select id="f-faixa" required>${opcoesFaixa(dia)}</select></div>
      </div>
      <div id="f-bloco-end">
        ${bairros.length ? `<label for="f-bairro">Bairro</label><select id="f-bairro" required><option value="">Escolha o bairro</option>${bairros.map((b) => `<option value="${esc(b.n)}">${esc(b.n)} (${esc(brl(b.t))})</option>`).join('')}</select>` : `<label for="f-bairro">Bairro</label><input id="f-bairro" maxlength="60" required>`}
        <label for="f-end">Endereço completo</label><input id="f-end" maxlength="200" autocomplete="street-address" placeholder="Rua, número, apartamento" required>
        <label for="f-ref">Ponto de referência</label><input id="f-ref" maxlength="200">
      </div>
      <div id="f-bloco-ret" hidden><p class="muted">Retirada na loja${v.endereco ? ': ' + esc(v.endereco) : ''}.</p></div>

      <h3 class="secao">Quem recebe</h3>
      <div class="grade2">
        <div><label for="f-dnome">Nome</label><input id="f-dnome" maxlength="80" required></div>
        <div><label for="f-dtel">Telefone</label><input id="f-dtel" type="tel" inputmode="tel" maxlength="20"></div>
      </div>
      <label class="check"><input type="checkbox" id="f-funeral"> <span>É para velório ou funeral</span></label>
      <div id="f-bloco-funeral" hidden>
        <div class="grade2">
          <div><label for="f-vlocal">Local do velório</label><input id="f-vlocal" maxlength="150"></div>
          <div><label for="f-vhora">Horário do velório</label><input id="f-vhora" type="time"></div>
        </div>
      </div>

      <h3 class="secao">Cartão</h3>
      <label for="f-cartao">Mensagem do cartão</label><textarea id="f-cartao" maxlength="400"></textarea>
      <label class="check"><input type="checkbox" id="f-anon"> <span>Não colocar o meu nome no cartão</span></label>

      <h3 class="secao">Quem compra</h3>
      <div class="grade2">
        <div><label for="f-cnome">Seu nome</label><input id="f-cnome" maxlength="80" autocomplete="name" required></div>
        <div><label for="f-ctel">Seu WhatsApp</label><input id="f-ctel" type="tel" inputmode="tel" maxlength="20" autocomplete="tel" required></div>
      </div>
      <label for="f-obs">Observações</label><textarea id="f-obs" maxlength="500"></textarea>

      <div class="totais">
        <div><span>Itens</span><span>${esc(brl(somaItens()))}</span></div>
        <div><span>Entrega</span><span id="f-taxa">${esc(brl(0))}</span></div>
        <div><span>Total estimado</span><span class="grande" id="f-total">${esc(brl(somaItens()))}</span></div>
      </div>
      <p class="muted">A floricultura confere o pedido e confirma o valor final. Os seus dados e os de quem recebe são usados só para preparar e entregar este pedido.</p>
      <div class="erro" id="f-erro"></div>
      <div class="linha-btn" style="margin-top:10px"><button type="submit" class="btn rosa" id="f-enviar">Enviar pedido</button></div>
    </form>`;
  atualizarCarrinho();
  window.scrollTo(0, 0);
}
function taxaAtual() {
  if (document.querySelector('input[name=modo]:checked').value === 'retirada') return 0;
  const sel = $('f-bairro');
  const b = (estado.v.bairros || []).find((x) => x.n === sel.value);
  return b ? Number(b.t) || 0 : 0;
}
function atualizarTotal() {
  const t = taxaAtual();
  $('f-taxa').textContent = brl(t);
  $('f-total').textContent = brl(somaItens() + t);
}
$('v-conteudo').addEventListener('change', async (ev) => {
  const t = ev.target;
  if (!document.getElementById('form-pedido')) return;
  if (t.name === 'modo') {
    const ret = t.value === 'retirada';
    $('f-bloco-end').hidden = ret; $('f-bloco-ret').hidden = !ret;
  }
  if (t.id === 'f-funeral') $('f-bloco-funeral').hidden = !t.checked;
  if (t.id === 'f-data' && t.value) { await carregarOcupacao(t.value); $('f-faixa').innerHTML = opcoesFaixa(t.value); }
  atualizarTotal();
});
$('v-conteudo').addEventListener('click', (ev) => {
  if (ev.target.id === 'v-voltar') renderCatalogo();
});
$('v-conteudo').addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'form-pedido') return;
  ev.preventDefault();
  if (estado.enviando) return;
  const erro = $('f-erro');
  erro.textContent = '';
  const v = estado.v;
  const retirada = document.querySelector('input[name=modo]:checked').value === 'retirada';
  const dia = $('f-data').value;
  const faixa = $('f-faixa').value;
  const itens = itensDoCarrinho();
  const funeral = $('f-funeral').checked;
  const falta = [];
  if (!itens.length) falta.push('os itens');
  if (!dia || dia < primeiroDia() || dia > addDias(hoje(), 60)) falta.push('uma data válida');
  if (!faixa || !(v.faixas || []).includes(faixa)) falta.push('o horário');
  if (!retirada && !$('f-bairro').value.trim()) falta.push('o bairro');
  if (!retirada && !$('f-end').value.trim()) falta.push('o endereço');
  if (!$('f-dnome').value.trim()) falta.push('o nome de quem recebe');
  if (!$('f-cnome').value.trim()) falta.push('o seu nome');
  if (soDigitos($('f-ctel').value).length < 10) falta.push('o seu WhatsApp com DDD');
  if (falta.length) { erro.textContent = 'Falta preencher ' + falta.join(', ') + '.'; return; }

  const taxa = retirada ? 0 : taxaAtual();
  const pedido = limparPedidoPublico({
    origem: 'site', status: 'novo', pagamento: 'pendente', conferido: false, vitrine: estado.slug,
    data: dia, faixa, urgente: funeral, velorioLocal: funeral ? $('f-vlocal').value : '', velorioHora: funeral ? $('f-vhora').value : '',
    compradorNome: $('f-cnome').value, compradorTel: $('f-ctel').value, destNome: $('f-dnome').value, destTel: $('f-dtel').value,
    retirada, bairro: retirada ? '' : $('f-bairro').value, endereco: retirada ? '' : $('f-end').value, referencia: retirada ? '' : $('f-ref').value,
    cartao: $('f-cartao').value, anonimo: $('f-anon').checked, itens, taxa, total: Math.round((somaItens() + taxa) * 100) / 100,
    obs: $('f-obs').value, criadoEm: Date.now(),
  });
  estado.enviando = true;
  $('f-enviar').disabled = true;
  try {
    // O pedido e a contagem do horário vão juntos: se o horário lotar no meio do caminho, nada é gravado.
    await carregarOcupacao(dia);
    const lim = Number(v.limite) || 0;
    const atual = Number(estado.ocupacao[faixa]) || 0;
    if (lim > 0 && atual >= lim) throw new Error('lotado');
    const ref = doc(collection(db, 'lojas', v.lojaId, 'pedidos'));
    const contagem = {};
    for (const [k, val] of Object.entries(estado.ocupacao)) if ((v.faixas || []).includes(k)) contagem[k] = val;
    contagem[faixa] = atual + 1;
    contagem.ult = ref.id;
    const b = writeBatch(db);
    b.set(ref, pedido);
    b.set(doc(db, 'vitrines', estado.slug, 'ocupacao', dia), contagem);
    await b.commit();
    mostrarSucesso(ref.id, pedido);
  } catch (e) {
    console.error(e);
    await carregarOcupacao(dia);
    $('f-faixa').innerHTML = opcoesFaixa(dia);
    erro.textContent = e && e.message === 'lotado'
      ? 'Este horário acabou de lotar. Escolha outro horário ou outra data.'
      : 'Não foi possível enviar o pedido. Confira a conexão e tente de novo. Se continuar, fale com a floricultura pelo WhatsApp.';
  } finally {
    estado.enviando = false;
    const bt = document.getElementById('f-enviar');
    if (bt) bt.disabled = false;
  }
});
function mostrarSucesso(id, p) {
  const v = estado.v;
  const codigo = id.slice(0, 6).toUpperCase();
  const resumo = `Pedido ${codigo}: ${p.itens.map((i) => `${i.q} ${i.n}`).join(', ')}, ${p.retirada ? 'retirada' : 'entrega'} em ${fmtData(p.data)} (${p.faixa}). Total estimado ${brl(p.total)}.`;
  estado.carrinho.clear();
  $('v-conteudo').innerHTML = `<div class="painel sucesso">
      <h2>Pedido enviado</h2>
      <p>Código do pedido</p>
      <div class="codigo-ped">${esc(codigo)}</div>
      <p>${esc(resumo)}</p>
      <p class="muted">A floricultura vai conferir e confirmar o valor final.</p>
      ${v.pixChave ? `<div class="pix"><strong>Pagamento por Pix</strong><div class="chave">${esc(v.pixChave)}</div>${v.pixNome ? `<div class="muted">${esc(v.pixNome)}</div>` : ''}
        <div class="linha-btn" style="margin-top:8px"><button type="button" class="btn sec" id="v-copiar-pix">Copiar chave Pix</button></div></div>` : ''}
      ${v.whatsapp ? `<div class="linha-btn"><a class="btn" href="${esc(linkWhats(v.whatsapp, resumo + (v.pixChave ? ' Segue o comprovante do Pix.' : '')))}" target="_blank" rel="noopener">${v.pixChave ? 'Enviar comprovante pelo WhatsApp' : 'Falar com a floricultura'}</a></div>` : ''}
      <div class="linha-btn" style="margin-top:8px"><button type="button" class="btn sec" id="v-novo">Fazer outro pedido</button></div>
    </div>`;
  atualizarCarrinho();
  window.scrollTo(0, 0);
}
$('v-conteudo').addEventListener('click', async (ev) => {
  if (ev.target.id === 'v-copiar-pix') {
    try { await navigator.clipboard.writeText(estado.v.pixChave); aviso('Chave Pix copiada.'); } catch (e) { aviso('Não foi possível copiar neste aparelho.', true); }
  }
  if (ev.target.id === 'v-novo') renderCatalogo();
});

iniciar();
