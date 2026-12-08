// Overview 2026 · Demonstração, com dados fictícios da Tradutora Exemplo
// Na demonstração, o Firebase é simulado (pasta _firebase): sem login de verdade, nada é salvo, e tudo volta ao exemplo ao recarregar.
import { initializeApp } from './_firebase/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence, browserSessionPersistence
} from './_firebase/firebase-auth.js';
import {
  getFirestore, collection, doc, onSnapshot, writeBatch, __semear
} from './_firebase/firebase-firestore.js';
import { CONJUNTOS_EXEMPLO } from './dados-exemplo.js';

// Demonstração: configuração vazia, sem projeto do Firebase de verdade.
const firebaseConfig = {};
// Conta fictícia autorizada nesta demonstração.
const EMAIL_AUTORIZADO = 'demonstracao@exemplo.com';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Demonstração: grava os dados de exemplo no banco simulado, um documento por conjunto, como no Firestore real.
__semear(Object.entries(CONJUNTOS_EXEMPLO).map(([nome, linhas]) => ['panorama/' + nome, {linhas, atualizadoEm: Date.now()}]));

// Conjuntos de dados aceitos, com os campos permitidos em cada linha (lista branca igual à das regras).
const CONJUNTOS = {
  resumo: ['ordem', 'mes', 'orcamentos', 'aprovados', 'cancelados', 'aguardando_qtd', 'documentos', 'orcado', 'traducao', 'aguardando_rs', 'cartorio', 'correio_dhl', 'dil_envio'],
  parceiros: ['ordem', 'mes', 'parceiro', 'valor', 'documentos'],
  cartorio_dez: ['servico', 'quantidade', 'cobrado', 'pago_cartorio', 'margem'],
  tabela_cartorio: ['tabela', 'servico', 'cobrado', 'pago_cartorio', 'margem'],
  cartorio_margem: ['ordem', 'mes', 'cobrado', 'apostilamentos', 'materializacoes', 'semelhanca_firma', 'margem', 'orcamentos', 'orc_tabela_antiga', 'fora_tabela', 'orc_fora'],
  diligencia_cartorio: ['ordem', 'mes', 'diligencia_cartorio', 'orcamentos'],
  docs_nao_entrou: ['ordem', 'mes', 'docs_aguardando', 'docs_nao_aprovado'],
  servicos: ['servico', 'documentos', 'paginas', 'orcamentos', 'valor'],
  origem: ['nome', 'orcamentos', 'aprovados', 'orcado', 'recebido'],
  atendimento: ['nome', 'orcamentos', 'aprovados', 'orcado', 'recebido']
};
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro'];

let dados = {};
let assinaturas = [];
let parceiroEscolhido = null;

const $ = (id) => document.getElementById(id);

// ---------- Utilidades ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const n = (x) => (x == null || x === '' || isNaN(+x)) ? 0 : +x;
const r2 = (x) => Math.round(x * 100) / 100;
const brl = (v) => (v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
const num = (v, d = 0) => (v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR', {minimumFractionDigits: d, maximumFractionDigits: d});
const pct = (v) => (v == null || isNaN(v)) ? '—' : (Number(v) * 100).toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
const semDado = (f) => (v) => v == null ? 'sem dado' : f(v);

function aviso(texto) {
  const el = document.createElement('div');
  el.className = 'aviso'; el.textContent = texto; el.setAttribute('role', 'status');
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function card(rot, val, sub = '', cls = '') {
  const texto = !/^[R$\s\d.,%—º-]+$/.test(String(val));
  return `<div class="card ${cls}"><span class="rot">${esc(rot)}</span><span class="val${texto ? ' texto' : ''}">${esc(val)}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
}

// colunas: [titulo, funcaoValor, classe]
function tabela(colunas, linhas, rodape = [], opts = {}) {
  const th = colunas.map(([t, , c]) => `<th class="${c || ''}">${esc(t)}</th>`).join('');
  const tb = linhas.map((l, i) => {
    const attrs = opts.linhaAttrs ? opts.linhaAttrs(l, i) : '';
    return `<tr ${attrs}>${colunas.map(([, f, c]) => `<td class="${c || ''}">${esc(f(l))}</td>`).join('')}</tr>`;
  }).join('');
  const tf = rodape.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('');
  return `<div class="tabwrap"><table${opts.id ? ` id="${opts.id}"` : ''}><thead><tr>${th}</tr></thead><tbody>${tb}</tbody>${tf ? `<tfoot>${tf}</tfoot>` : ''}</table></div>`;
}

// ---------- Cálculos (os mesmos do painel no Claude) ----------
function calcular() {
  const resumo = [...(dados.resumo || [])].sort((a, b) => a.ordem - b.ordem);
  const dil = dados.diligencia_cartorio || [];
  const docsFora = dados.docs_nao_entrou || [];
  const margem = dados.cartorio_margem || [];
  const parceiros = dados.parceiros || [];

  const mensal = resumo.map((r) => {
    const dc = dil.find((d) => d.mes === r.mes);
    const nao_aprovado = r2(n(r.orcado) - n(r.traducao) - n(r.aguardando_rs));
    return {
      ...r, nao_aprovado, nao_entrou: r2(n(r.aguardando_rs) + nao_aprovado),
      dil_cartorio: dc ? n(dc.diligencia_cartorio) : null,
      trad_dil: r2(n(r.traducao) + n(r.dil_envio)),
      ticket: n(r.aprovados) ? r2(n(r.traducao) / n(r.aprovados)) : null,
      docs_por_orc: n(r.aprovados) ? r2(n(r.documentos) / n(r.aprovados)) : null
    };
  });
  const s = (k) => resumo.reduce((a, r) => a + n(r[k]), 0);
  const meses = resumo.length;
  const traducao = s('traducao'), aprovados = s('aprovados'), orcamentos = s('orcamentos'), documentos = s('documentos');
  const aguardando = s('aguardando_rs'), orcado = s('orcado');
  const abril = resumo.find((r) => r.mes === 'Abril');
  const t = {
    traducao: r2(traducao), dil_envio: r2(s('dil_envio')), trad_dil: r2(traducao + s('dil_envio')),
    cartorio: r2(s('cartorio')), correio_dhl: r2(s('correio_dhl')), orcamentos, aprovados, documentos,
    aguardando_qtd: s('aguardando_qtd'), cancelados: s('cancelados'),
    taxa_aprov: orcamentos ? aprovados / orcamentos : null,
    ticket: aprovados ? r2(traducao / aprovados) : null,
    media_trad_mes: meses ? r2(traducao / meses) : null,
    media_docs_mes: meses ? Math.round(documentos / meses * 10) / 10 : null,
    media_docs_sem_abril: abril && meses > 1 ? Math.round((documentos - n(abril.documentos)) / (meses - 1) * 10) / 10 : null,
    docs_por_orc: aprovados ? r2(documentos / aprovados) : null,
    aguardando: r2(aguardando), nao_aprovado: r2(orcado - traducao - aguardando), nao_entrou: r2(orcado - traducao),
    dil_cartorio: r2(dil.reduce((a, d) => a + n(d.diligencia_cartorio), 0))
  };

  // O que não entrou, em orçamentos e documentos
  const foraMes = resumo.map((r) => {
    const d = docsFora.find((x) => x.mes === r.mes);
    const oa = n(r.aguardando_qtd), on = n(r.cancelados);
    return {mes: r.mes, documentos: n(r.documentos), orc_aguardando: oa, orc_nao_aprovado: on, orc_fora: oa + on,
      docs_aguardando: d ? n(d.docs_aguardando) : null, docs_nao_aprovado: d ? n(d.docs_nao_aprovado) : null,
      docs_fora: d ? n(d.docs_aguardando) + n(d.docs_nao_aprovado) : null};
  });
  const sf = (k) => foraMes.reduce((a, r) => a + (r[k] == null ? 0 : r[k]), 0);
  const docsAprov = foraMes.filter((r) => r.docs_fora != null).reduce((a, r) => a + r.documentos, 0);
  const fora = {orc_aguardando: sf('orc_aguardando'), orc_nao_aprovado: sf('orc_nao_aprovado'), orc_fora: sf('orc_fora'),
    docs_aguardando: sf('docs_aguardando'), docs_nao_aprovado: sf('docs_nao_aprovado'), docs_fora: sf('docs_fora'),
    docs_aprovados: docsAprov, docs_feitos: docsAprov + sf('docs_fora')};

  // Ganho com cartório
  const ganhoMes = [...dil].sort((a, b) => a.ordem - b.ordem).map((d) => {
    const m = margem.find((x) => x.mes === d.mes);
    const desconto = m ? n(m.margem) : null;
    return {mes: d.mes, diligencia: n(d.diligencia_cartorio), desconto, total: r2(n(d.diligencia_cartorio) + (desconto || 0))};
  });
  const comDesc = ganhoMes.filter((g) => g.desconto != null);
  const ganho = {
    diligencia: r2(ganhoMes.reduce((a, g) => a + g.diligencia, 0)),
    desconto: r2(comDesc.reduce((a, g) => a + g.desconto, 0)),
    total: r2(ganhoMes.reduce((a, g) => a + g.total, 0))
  };
  ganho.media_diligencia = ganhoMes.length ? r2(ganho.diligencia / ganhoMes.length) : null;
  ganho.media_desconto = comDesc.length ? r2(ganho.desconto / comDesc.length) : null;
  ganho.media_total = comDesc.length ? r2(comDesc.reduce((a, g) => a + g.total, 0) / comDesc.length) : null;
  ganho.meses_desconto = comDesc.length;
  const margemCob = r2(margem.reduce((a, m) => a + n(m.cobrado), 0));

  // Parceiros
  const porParc = new Map();
  for (const p of parceiros) {
    if (!porParc.has(p.parceiro)) porParc.set(p.parceiro, {parceiro: p.parceiro, total: 0, documentos: 0, meses: new Set()});
    const x = porParc.get(p.parceiro); x.total += n(p.valor); x.documentos += n(p.documentos);
    if (n(p.valor) > 0 || n(p.documentos) > 0) x.meses.add(p.mes);
  }
  const parcRank = [...porParc.values()].sort((a, b) => b.total - a.total).map((p, i) => ({
    posicao: i + 1, parceiro: p.parceiro, total: r2(p.total), documentos: p.documentos, meses: p.meses.size,
    media_mes: r2(p.total / 11), media_docs: Math.round(p.documentos / 11 * 10) / 10,
    valor_doc: p.documentos ? r2(p.total / p.documentos) : null
  }));
  const parcTotal = r2(parceiros.reduce((a, p) => a + n(p.valor), 0));
  const parcMes = MESES.map((mes) => {
    const l = parceiros.filter((p) => p.mes === mes && (n(p.valor) > 0 || n(p.documentos) > 0)).sort((a, b) => n(b.valor) - n(a.valor));
    return {mes, total: r2(l.reduce((a, p) => a + n(p.valor), 0)), qtd: l.length,
      quem: l.map((p) => p.parceiro + ' ' + num(n(p.valor), 2)).join('; ')};
  }).filter((m) => m.qtd > 0);

  // Serviços
  const servTotalDocs = (dados.servicos || []).reduce((a, s2) => a + n(s2.documentos), 0);
  const serv = [...(dados.servicos || [])].sort((a, b) => n(b.documentos) - n(a.documentos) || n(b.valor) - n(a.valor))
    .map((s2, i) => ({posicao: i + 1, ...s2, participacao: servTotalDocs ? n(s2.documentos) / servTotalDocs : null,
      valor_doc: n(s2.documentos) ? r2(n(s2.valor) / n(s2.documentos)) : null}));

  const cdz = dados.cartorio_dez || [];
  const cartDez = {cobrado: r2(cdz.reduce((a, c) => a + n(c.cobrado), 0)), pago: r2(cdz.reduce((a, c) => a + n(c.pago_cartorio), 0)), margem: r2(cdz.reduce((a, c) => a + n(c.margem), 0))};

  return {resumo, mensal, t, foraMes, fora, ganhoMes, ganho, margem, margemCob, parcRank, parcTotal, parcMes, serv, servTotalDocs, cdz, cartDez};
}

// ---------- Desenho das abas ----------
function desenhar() {
  const vazio = !dados.resumo || !dados.resumo.length;
  $('sem-dados').hidden = !vazio;
  if (vazio) { for (const s of document.querySelectorAll('section.sec')) s.innerHTML = ''; $('lead').textContent = ''; return; }
  const c = calcular();
  const {t} = c;
  $('lead').innerHTML = `De janeiro a novembro, entraram <b>${esc(brl(t.traducao))}</b> de tradução em <b>${esc(num(t.aprovados))}</b> orçamentos aprovados, com ticket médio de <b>${esc(brl(t.ticket))}</b>. Ficaram de fora <b>${esc(brl(t.nao_entrou))}</b> entre orçamentos aguardando resposta e não aprovados.`;
  desenharReceita(c); desenharDocumentos(c); desenharFora(c); desenharOrigem(); desenharServicos(c); desenharParceiros(c); desenharCartorio(c); desenharPendencias();
}

function graficoBarras(linhas) {
  const W = Math.max(320, Math.min(($('receita').clientWidth || 700), 1180));
  const barH = 26, gap = 6, left = 86, valW = 110;
  const max = Math.max(...linhas.map((l) => l.v), 1);
  const media = linhas.reduce((a, l) => a + l.v, 0) / (linhas.length || 1);
  const larg = W - left - valW;
  const x = (v) => v / max * larg;
  const H = linhas.length * (barH + gap);
  const barras = linhas.map((l, i) => {
    const y = i * (barH + gap);
    return `<text x="0" y="${y + barH / 2 + 5}">${esc(l.mes)}</text>
      <rect x="${left}" y="${y}" width="${x(l.v).toFixed(1)}" height="${barH}" rx="3" fill="#2f6fb8"><title>${esc(l.mes + ': ' + brl(l.v))}</title></rect>
      <text x="${(left + x(l.v) + 6).toFixed(1)}" y="${y + barH / 2 + 5}">${esc(brl(l.v))}</text>`;
  }).join('');
  const xm = (left + x(media)).toFixed(1);
  return `<div class="grafico"><svg width="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="Barras com o valor de tradução de cada mês">${barras}
    <line x1="${xm}" x2="${xm}" y1="0" y2="${H}" stroke="#6b7280" stroke-width="1.5" stroke-dasharray="4 3"></line></svg></div>`;
}

function desenharReceita(c) {
  const {t, mensal, ganho, ganhoMes} = c;
  $('receita').innerHTML = `
    <h2>Quanto entrou</h2>
    <div class="cards">
      ${card('Tradução, janeiro a novembro', brl(t.traducao), `Média de ${esc(brl(t.media_trad_mes))} por mês`)}
      ${card('Tradução com diligência de envio', brl(t.trad_dil), 'Sem a diligência de cartório')}
      ${card('Cartório cobrado do cliente', brl(t.cartorio), 'Valor de repasse, a conferir')}
      ${card('Envio cobrado (Correio e DHL)', brl(t.correio_dhl), 'Sem o custo descontado')}
      ${card('Diligência de envio', brl(t.dil_envio), 'Janeiro a novembro')}
      ${card('Ganho com cartório (desconto)', brl(ganho.desconto), `Estimativa, ${esc(pct(c.margemCob ? ganho.desconto / c.margemCob : null))} do cartório cobrado`)}
    </div>
    <h2>Tradução por mês</h2>
    <p class="nota" style="margin-top:0">A linha tracejada é a média mensal de ${esc(brl(t.media_trad_mes))}.</p>
    ${graficoBarras(mensal.map((m) => ({mes: m.mes, v: n(m.traducao)})))}
    <h2>Entradas mês a mês</h2>
    ${tabela([['Mês', (m) => m.mes], ['Tradução', (m) => brl(m.traducao)], ['Diligência de envio', (m) => brl(m.dil_envio)],
      ['Diligência de cartório', (m) => semDado(brl)(m.dil_cartorio)], ['Tradução com diligência de envio', (m) => brl(m.trad_dil)],
      ['Cartório cobrado', (m) => brl(m.cartorio)], ['Correio e DHL', (m) => brl(m.correio_dhl)]], mensal,
      [['Total', brl(t.traducao), brl(t.dil_envio), brl(t.dil_cartorio), brl(t.trad_dil), brl(t.cartorio), brl(t.correio_dhl)]])}
    <p class="nota">A diligência de cartório de janeiro a outubro vem da planilha de status, pelo mês em que o orçamento foi aprovado, porque o resumo do CRM não traz essa coluna. Novembro vem do relatório de Diligências do CRM.</p>
    <h2>Quanto ganhei com o cartório</h2>
    <div class="cards">
      ${card('Diligência de cartório', brl(ganho.diligencia), `Janeiro a novembro, média de ${esc(brl(ganho.media_diligencia))} por mês`)}
      ${card('Ganho com o desconto do cartório', brl(ganho.desconto), `Estimativa, janeiro a outubro, média de ${esc(brl(ganho.media_desconto))} por mês`)}
      ${card('Total ganho com cartório', brl(ganho.total), `Diligência mais desconto, média de ${esc(brl(ganho.media_total))} por mês completo`)}
    </div>
    ${tabela([['Mês', (g) => g.mes], ['Diligência de cartório', (g) => brl(g.diligencia)], ['Ganho com o desconto', (g) => semDado(brl)(g.desconto)], ['Total ganho com cartório', (g) => brl(g.total)]], ganhoMes,
      [['Total', brl(ganho.diligencia), brl(ganho.desconto), brl(ganho.total)], ['Média por mês', brl(ganho.media_diligencia), brl(ganho.media_desconto), brl(ganho.media_total)]])}
    <p class="nota">O ganho com o desconto é a estimativa da aba Cartório e envio, com a tabela antiga em janeiro e a nova a partir de fevereiro. Novembro fica sem desconto porque a aba da planilha está vazia, e o total de novembro mostra só a diligência. Por isso as médias usam os meses com dado: a diligência divide por ${esc(num(ganhoMes.length))} meses, e o desconto e o total dividem por ${esc(num(ganho.meses_desconto))} meses.</p>`;
}

function desenharDocumentos(c) {
  const {t, mensal} = c;
  $('documentos').innerHTML = `
    <h2>Documentos e ticket médio</h2>
    <div class="cards">
      ${card('Documentos aprovados', num(t.documentos), 'Janeiro a novembro')}
      ${card('Média de documentos por mês', num(t.media_docs_mes, 1), `Sem abril: ${esc(num(t.media_docs_sem_abril, 1))}`)}
      ${card('Documentos por orçamento aprovado', num(t.docs_por_orc, 2), 'Média do período')}
      ${card('Ticket médio de tradução', brl(t.ticket), 'Por orçamento aprovado')}
      ${card('Taxa de aprovação', pct(t.taxa_aprov), `${esc(num(t.aprovados))} de ${esc(num(t.orcamentos))} orçamentos`)}
    </div>
    <p class="nota">Abril teve ${esc(num(n((c.resumo.find((r) => r.mes === 'Abril') || {}).documentos)))} documentos por causa de um trabalho grande da Construtora Horizonte, por isso a média sem abril aparece ao lado.</p>
    ${tabela([['Mês', (m) => m.mes], ['Orçamentos feitos', (m) => num(m.orcamentos)], ['Aprovados', (m) => num(m.aprovados)], ['Documentos', (m) => num(m.documentos)],
      ['Documentos por orçamento', (m) => num(m.docs_por_orc, 2)], ['Ticket médio', (m) => brl(m.ticket)]], mensal)}`;
}

function desenharFora(c) {
  const {t, mensal, fora, foraMes} = c;
  const p = (v) => t.orcamentos ? v / t.orcamentos : null;
  $('fora').innerHTML = `
    <h2>O que não entrou</h2>
    <div class="cards">
      ${card('Aguardando resposta', brl(t.aguardando), `${esc(num(t.aguardando_qtd))} orçamentos`, 'alerta')}
      ${card('Não aprovado ou cancelado', brl(t.nao_aprovado), 'Valor orçado menos recebido menos aguardando', 'alerta')}
      ${card('Total que não entrou', brl(t.nao_entrou), 'Soma dos dois', 'alerta')}
    </div>
    ${tabela([['Mês', (m) => m.mes], ['Valor orçado', (m) => brl(m.orcado)], ['Entrou', (m) => brl(m.traducao)], ['Aguardando resposta', (m) => brl(m.aguardando_rs)],
      ['Não aprovado ou cancelado', (m) => brl(m.nao_aprovado)], ['Não entrou', (m) => brl(m.nao_entrou)]], mensal)}
    <h2>Orçamentos e documentos que não entraram</h2>
    <h3 class="t-orc">Orçamentos, janeiro a novembro</h3>
    <div class="cards g-orc">
      ${card('Orçamentos feitos', num(t.orcamentos), 'Todos os orçamentos do período')}
      ${card('Orçamentos aprovados', num(t.aprovados), `${esc(pct(t.taxa_aprov))} dos orçamentos feitos`)}
      ${card('Orçamentos aguardando resposta', num(fora.orc_aguardando), `${esc(pct(p(fora.orc_aguardando)))} dos orçamentos feitos`)}
      ${card('Orçamentos não aprovados ou cancelados', num(fora.orc_nao_aprovado), `${esc(pct(p(fora.orc_nao_aprovado)))} dos orçamentos feitos`)}
      ${card('Orçamentos que não entraram', num(fora.orc_fora), `${esc(pct(p(fora.orc_fora)))} dos orçamentos feitos`)}
    </div>
    <h3 class="t-docs">Documentos, janeiro a outubro</h3>
    <div class="cards g-docs">
      ${card('Documentos orçados', num(fora.docs_feitos), 'Aprovados, aguardando e não aprovados')}
      ${card('Documentos aprovados', num(fora.docs_aprovados), `${esc(pct(fora.docs_feitos ? fora.docs_aprovados / fora.docs_feitos : null))} dos documentos orçados`)}
      ${card('Documentos aguardando resposta', num(fora.docs_aguardando), 'Ainda sem resposta do cliente')}
      ${card('Documentos não aprovados ou cancelados', num(fora.docs_nao_aprovado), 'Recusados ou cancelados')}
      ${card('Documentos que não entraram', num(fora.docs_fora), 'Aguardando mais não aprovados')}
    </div>
    ${tabela([['Mês', (m) => m.mes], ['Orçamentos aguardando', (m) => num(m.orc_aguardando)], ['Orçamentos não aprovados', (m) => num(m.orc_nao_aprovado)],
      ['Orçamentos que não entraram', (m) => num(m.orc_fora)], ['Documentos aguardando', (m) => semDado(num)(m.docs_aguardando)],
      ['Documentos não aprovados', (m) => semDado(num)(m.docs_nao_aprovado)], ['Documentos que não entraram', (m) => semDado(num)(m.docs_fora)]], foraMes,
      [['Total', num(fora.orc_aguardando), num(fora.orc_nao_aprovado), num(fora.orc_fora), num(fora.docs_aguardando), num(fora.docs_nao_aprovado), num(fora.docs_fora)]])}
    <p class="nota">Os orçamentos vêm do resumo do mês do CRM, de janeiro a novembro. O CRM não traz os documentos dos orçamentos que não entraram, por isso os documentos vêm da planilha de status, de janeiro a outubro, sem orçamentos repetidos entre abas.</p>`;
}

function resumoGrupo(linhas) {
  const tot = linhas.reduce((a, l) => a + n(l.orcamentos), 0);
  const totRec = linhas.reduce((a, l) => a + n(l.recebido), 0);
  return linhas.map((l) => ({...l, parte: tot ? n(l.orcamentos) / tot : null, taxa: n(l.orcamentos) ? n(l.aprovados) / n(l.orcamentos) : null,
    parte_rec: totRec ? n(l.recebido) / totRec : null, ticket: n(l.aprovados) ? r2(n(l.recebido) / n(l.aprovados)) : null}))
    .sort((a, b) => n(b.orcamentos) - n(a.orcamentos));
}

function cardGrupo(l, rotulo) {
  if (!l) return card(rotulo, '—', 'Sem dado no relatório');
  return card(rotulo, num(l.orcamentos) + ' orçamentos',
    `${esc(pct(l.parte))} de todos os orçamentos<br>${esc(num(l.aprovados))} aprovados (${esc(pct(l.taxa))})<br>${esc(brl(l.recebido))} recebidos`);
}

function desenharOrigem() {
  const origem = resumoGrupo(dados.origem || []);
  const atend = resumoGrupo(dados.atendimento || []);
  const acha = (lista, nome) => lista.find((l) => String(l.nome).toLowerCase() === nome);
  const totO = origem.reduce((a, l) => a + n(l.orcamentos), 0);
  const totA = atend.reduce((a, l) => a + n(l.orcamentos), 0);
  const colunas = [['Como chegou', (l) => l.nome, 'esq'], ['Orçamentos', (l) => num(l.orcamentos)], ['Parte dos orçamentos', (l) => pct(l.parte)],
    ['Aprovados', (l) => num(l.aprovados)], ['Aprovação', (l) => pct(l.taxa)], ['Valor orçado', (l) => brl(l.orcado)], ['Recebido', (l) => brl(l.recebido)],
    ['Parte do recebido', (l) => pct(l.parte_rec)], ['Ticket médio', (l) => brl(l.ticket)]];
  const rodape = (lista, tot) => [['Total', num(tot), '100,0%', num(lista.reduce((a, l) => a + n(l.aprovados), 0)),
    pct(tot ? lista.reduce((a, l) => a + n(l.aprovados), 0) / tot : null), brl(r2(lista.reduce((a, l) => a + n(l.orcado), 0))),
    brl(r2(lista.reduce((a, l) => a + n(l.recebido), 0))), '100,0%', '']];
  const colA = colunas.map((c2, i) => i === 0 ? ['Meio de comunicação', c2[1], 'esq'] : c2);
  $('origem').innerHTML = `
    <h2>De onde vêm os clientes</h2>
    <p class="nota" style="margin-top:0">Do relatório Origem e atendimento do CRM, de janeiro até 4 de dezembro de 2026. Por isso o total de orçamentos aqui (${esc(num(totO))}) é um pouco maior que o das outras abas, que vão até novembro.</p>
    <div class="cards g-origem" style="margin-top:12px">
      ${cardGrupo(acha(origem, 'indicação'), 'Indicação')}
      ${cardGrupo(acha(origem, 'google'), 'Google')}
      ${cardGrupo(acha(origem, 'site'), 'Site')}
    </div>
    ${tabela(colunas, origem, rodape(origem, totO))}
    <p class="nota">Parceiro são os escritórios e tradutores que mandam trabalho. Retorno é cliente que já tinha feito orçamento antes. "(sem origem)" são orçamentos em que a origem não foi preenchida no CRM.</p>
    <h2>Meio de comunicação mais usado</h2>
    <div class="cards g-canal">
      ${cardGrupo(acha(atend, 'whatsapp'), 'WhatsApp')}
      ${cardGrupo(acha(atend, 'e-mail'), 'E-mail')}
    </div>
    ${tabela(colA, atend, rodape(atend, totA))}
    <p class="nota">"(sem atendimento)" são orçamentos em que o meio de comunicação não foi preenchido no CRM. Os atendimentos que misturam 2 meios aparecem separados, como estão no relatório.</p>`;
}

function desenharServicos(c) {
  const {serv, servTotalDocs} = c;
  const top = serv[0];
  const valor = r2(serv.reduce((a, s2) => a + n(s2.valor), 0));
  $('servicos').innerHTML = `
    <h2>Ranking dos serviços mais vendidos</h2>
    <p class="nota" style="margin-top:0">Este ranking só tem os orçamentos lançados com itens no CRM, que começam em setembro. Os meses de janeiro a agosto não entram porque a planilha de status não registra o tipo de documento.</p>
    <div class="cards" style="margin-top:12px">
      ${card('Serviço mais vendido', top ? top.servico : '—', top ? `${esc(num(top.documentos))} documentos` : '')}
      ${card('Documentos no ranking', num(servTotalDocs), 'Setembro a dezembro')}
      ${card('Valor no ranking', brl(valor), `${esc(num(serv.length))} serviços diferentes`)}
    </div>
    ${tabela([['Posição', (s2) => num(s2.posicao) + 'º'], ['Serviço', (s2) => s2.servico, 'esq'], ['Documentos', (s2) => num(s2.documentos)], ['Parte dos documentos', (s2) => pct(s2.participacao)],
      ['Orçamentos', (s2) => num(s2.orcamentos)], ['Valor', (s2) => brl(s2.valor)], ['Valor médio por documento', (s2) => brl(s2.valor_doc)]], serv)}`;
}

function desenharParceiros(c) {
  const {parcRank, parcTotal, parcMes, t} = c;
  if (!parceiroEscolhido || !parcRank.some((p) => p.parceiro === parceiroEscolhido)) parceiroEscolhido = parcRank[0] ? parcRank[0].parceiro : null;
  const sel = parcRank.find((p) => p.parceiro === parceiroEscolhido);
  const detalhe = MESES.map((mes) => {
    const l = (dados.parceiros || []).filter((p) => p.parceiro === parceiroEscolhido && p.mes === mes);
    return {mes, valor: r2(l.reduce((a, p) => a + n(p.valor), 0)), documentos: l.reduce((a, p) => a + n(p.documentos), 0)};
  });
  const top = parcRank[0];
  $('parceiros').innerHTML = `
    <h2>Parceiros</h2>
    <div class="cards">
      ${card('Parceiros, janeiro a novembro', brl(parcTotal), `${esc(pct(t.traducao ? parcTotal / t.traducao : null))} da tradução do período`)}
      ${card('Parceiros que fizeram trabalho', num(parcRank.length), 'No período')}
      ${card('Quem mais fez', top ? top.parceiro : '—', top ? esc(brl(top.total)) : '')}
    </div>
    <h2 id="parc-detalhe">O ano de cada parceiro</h2>
    <p class="nota" style="margin-top:0">Escolha o parceiro na lista ou clique no nome dele no ranking, mais abaixo.</p>
    <select id="parc-escolha" aria-label="Parceiro" style="margin-top:8px">${parcRank.map((p) => `<option value="${esc(p.parceiro)}"${p.parceiro === parceiroEscolhido ? ' selected' : ''}>${esc(p.posicao + 'º ' + p.parceiro)}</option>`).join('')}</select>
    ${sel ? `<div class="cards g-orc" style="margin-top:12px">
      ${card('Total no ano', brl(sel.total), `${esc(num(sel.posicao))}º lugar no ranking`)}
      ${card('Documentos no ano', num(sel.documentos), 'Janeiro a novembro')}
      ${card('Média de valor por mês', brl(sel.media_mes), 'Total dividido por 11 meses')}
      ${card('Média de documentos por mês', num(sel.media_docs, 1), 'Documentos divididos por 11 meses')}
      ${card('Meses com trabalho', num(sel.meses), `Valor médio de ${esc(brl(sel.valor_doc))} por documento`)}
    </div>
    ${tabela([['Mês', (d) => d.mes], ['Valor', (d) => brl(d.valor)], ['Documentos', (d) => num(d.documentos)]], detalhe,
      [['Total', brl(sel.total), num(sel.documentos)], ['Média por mês', brl(sel.media_mes), num(sel.media_docs, 1)]])}` : ''}
    <p class="nota">O relatório de parceiros do CRM traz valor e documentos de cada mês, mas não traz o número de orçamentos mês a mês.</p>
    <h2>Parceiros mês a mês</h2>
    ${tabela([['Mês', (m) => m.mes], ['Total', (m) => brl(m.total)], ['Parceiros', (m) => num(m.qtd)], ['Quem fez', (m) => m.quem, 'quem']], parcMes)}
    <h2>Ranking dos parceiros</h2>
    <p class="nota" style="margin-top:0">Clique em um parceiro para ver o ano dele em "O ano de cada parceiro".</p>
    ${tabela([['Posição', (p) => num(p.posicao) + 'º'], ['Parceiro', (p) => p.parceiro, 'esq'], ['Total', (p) => brl(p.total)], ['Documentos', (p) => num(p.documentos)], ['Meses com trabalho', (p) => num(p.meses)]], parcRank,
      [['', 'Total', brl(parcTotal), num(parcRank.reduce((a, p) => a + p.documentos, 0)), '']],
      {id: 'tab-parc-rank', linhaAttrs: (p) => `class="clicavel${p.parceiro === parceiroEscolhido ? ' sel' : ''}" data-parceiro="${esc(p.parceiro)}" tabindex="0"`})}
    <p class="nota">Os valores vêm do relatório de parceiros do CRM, só com o valor de tradução. Nomes escritos de jeitos diferentes foram juntados, e a Helena Moraes aparece junto com o escritório dela.</p>`;
  $('parc-escolha').addEventListener('change', (e) => escolherParceiro(e.target.value, false));
  for (const tr of document.querySelectorAll('#tab-parc-rank tbody tr')) {
    tr.addEventListener('click', () => escolherParceiro(tr.dataset.parceiro, true));
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') escolherParceiro(tr.dataset.parceiro, true); });
  }
}

function escolherParceiro(nome, rolar) {
  parceiroEscolhido = nome;
  desenharParceiros(calcular());
  if (rolar) $('parc-detalhe').scrollIntoView({behavior: 'smooth', block: 'start'});
}

function desenharCartorio(c) {
  const {cdz, cartDez, margem, ganho, margemCob} = c;
  const tabelaPrecos = dados.tabela_cartorio || [];
  $('cartorio').innerHTML = `
    <h2>Cartório e envio</h2>
    <p class="nota" style="margin-top:0">O relatório de cartório recebido cobre só de 1 a 4 de dezembro. Ele mostra quanto de fato fica com você depois de pagar o cartório.</p>
    <div class="cards" style="margin-top:12px">
      ${card('Cobrado do cliente, 1 a 4 de dezembro', brl(cartDez.cobrado))}
      ${card('Pago ao cartório', brl(cartDez.pago))}
      ${card('Ficou com você', brl(cartDez.margem), `${esc(pct(cartDez.cobrado ? cartDez.margem / cartDez.cobrado : null))} do cobrado`)}
      ${card('Ficou com você, janeiro a outubro', brl(ganho.desconto), `Estimativa, sobre ${esc(brl(margemCob))} cobrados`)}
      ${card('Sobra do envio no ano', 'Aguardando relatório anual', '', 'pendente')}
    </div>
    ${tabela([['Serviço, 1 a 4 de dezembro', (x) => x.servico], ['Quantidade', (x) => num(x.quantidade)], ['Cobrado', (x) => brl(x.cobrado)], ['Pago ao cartório', (x) => brl(x.pago_cartorio)], ['Ficou com você', (x) => brl(x.margem)]], cdz)}
    <h2>Ganho com cartório mês a mês (estimativa)</h2>
    ${tabela([['Mês', (m) => m.mes], ['Cartório cobrado', (m) => brl(m.cobrado)], ['Apostilamentos', (m) => num(m.apostilamentos)], ['Materializações', (m) => num(m.materializacoes)],
      ['Reconhecimentos', (m) => num(m.semelhanca_firma)], ['Ficou com você', (m) => brl(m.margem)], ['Fora da tabela', (m) => brl(m.fora_tabela)]], [...margem].sort((a, b) => a.ordem - b.ordem))}
    <p class="nota">Como foi estimado: os orçamentos aprovados de janeiro a outubro na planilha de status, sem os repetidos entre abas, tiveram o valor de cartório decomposto nos serviços das tabelas abaixo. A partir de fevereiro, cada apostilamento deixa 35,00 e cada materialização 4,00, e os reconhecimentos contam como zero. Em janeiro, e nos orçamentos posteriores que ainda tinham preço antigo, vale a tabela antiga: 32,00 por apostilamento, 3,00 por materialização e 3,50 por reconhecimento. Os valores de janeiro estão arredondados na planilha, então a decomposição de janeiro aceita até 1 real de diferença e é menos precisa. Valores que não fecham com nenhuma tabela ficam em "Fora da tabela" e não entram no ganho.</p>
    <h2>Tabelas de preço do cartório</h2>
    ${tabela([['Tabela', (x) => x.tabela], ['Serviço', (x) => x.servico, 'esq'], ['Cobrado', (x) => brl(x.cobrado)], ['Pago ao cartório', (x) => brl(x.pago_cartorio)], ['Ficou com você', (x) => brl(x.margem)]], tabelaPrecos)}`;
}

function desenharPendencias() {
  $('pendencias').innerHTML = `
    <h2>O que falta para fechar o ano</h2>
    <ul class="pend">
      <li>Relatórios de Cartório, Envio e Diligências do CRM de 01/01/2026 a 31/12/2026, para calcular o que ficou do cartório e a sobra do envio com os números exatos.</li>
      <li>O relatório de Cartório do CRM de novembro, para completar o ganho com o desconto desse mês.</li>
      <li>O mês de dezembro completo, quando fechar.</li>
      <li>O cartório do resumo do CRM em dezembro (2.310,50) não bate com o relatório de cartório dos aprovados (1.486,00), por isso o total anual de cartório está marcado como valor a conferir.</li>
    </ul>`;
}

// ---------- Abas ----------
function abrirAba(id) {
  const secoes = [...document.querySelectorAll('section.sec')];
  if (!secoes.some((s) => s.id === id)) return;
  for (const s of secoes) s.hidden = s.id !== id;
  for (const b of document.querySelectorAll('.aba')) b.setAttribute('aria-selected', b.dataset.aba === id ? 'true' : 'false');
  try { localStorage.setItem('overview-demo-aba', id); } catch (e) { /* preferência de tela, pode faltar */ }
  if (id === 'receita') desenhar();
}
for (const b of document.querySelectorAll('.aba')) b.addEventListener('click', () => abrirAba(b.dataset.aba));

// ---------- Firestore ----------
function assinar() {
  pararAssinaturas();
  for (const nome of Object.keys(CONJUNTOS)) {
    assinaturas.push(onSnapshot(doc(db, 'panorama', nome), (snap) => {
      dados[nome] = snap.exists() && Array.isArray(snap.data().linhas) ? snap.data().linhas : [];
      desenhar();
    }, () => aviso('Não foi possível ler os dados. Confira se as regras do Firestore foram publicadas.')));
  }
}
function pararAssinaturas() { for (const u of assinaturas) u(); assinaturas = []; }

// Limpeza antes de gravar: só os campos da lista branca, números ou textos curtos.
function limparLinha(nome, l) {
  const out = {};
  for (const k of CONJUNTOS[nome]) {
    if (!(k in l) || l[k] == null) continue;
    const v = l[k];
    if (typeof v === 'number' && isFinite(v)) out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 120);
  }
  return out;
}

async function carregarArquivo(arquivo) {
  const msg = $('carregar-msg');
  msg.textContent = 'Lendo o arquivo…';
  try {
    if (arquivo.size > 900000) throw new Error('O arquivo é grande demais.');
    const json = JSON.parse(await arquivo.text());
    const conj = json && json.conjuntos;
    if (!conj || typeof conj !== 'object') throw new Error('Este arquivo não é o arquivo de dados do panorama.');
    const nomes = Object.keys(CONJUNTOS).filter((nome) => Array.isArray(conj[nome]));
    if (!nomes.length) throw new Error('O arquivo não tem nenhum conjunto de dados conhecido.');
    // Grava cada conjunto separado: se um for recusado, os outros entram.
    const resultados = await Promise.allSettled(nomes.map((nome) => {
      const lote = writeBatch(db);
      lote.set(doc(db, 'panorama', nome), {linhas: conj[nome].slice(0, 2000).map((l) => limparLinha(nome, l)), atualizadoEm: Date.now()});
      return lote.commit();
    }));
    const recusados = nomes.filter((nome, i) => resultados[i].status === 'rejected');
    if (recusados.length === nomes.length) throw Object.assign(new Error('nada'), {code: 'permission-denied'});
    if (recusados.length) {
      msg.textContent = 'Parte dos dados entrou, mas o Firebase recusou: ' + recusados.join(', ') + '. Cole as regras novas no Firebase e carregue o arquivo de novo.';
      aviso('Dados atualizados em parte.');
      return;
    }
    msg.textContent = '';
    $('caixa-carregar').hidden = true;
    aviso('Dados atualizados.');
  } catch (e) {
    msg.textContent = e && e.message && !String(e.code || '').includes('permission') ? e.message : 'Não foi possível salvar. Confira se as regras do Firestore foram publicadas com o e-mail ' + EMAIL_AUTORIZADO + '.';
  }
}

// ---------- Login ----------
$('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-msg').textContent = '';
  try {
    await setPersistence(auth, $('login-lembrar').checked ? browserLocalPersistence : browserSessionPersistence);
    await signInWithEmailAndPassword(auth, $('login-email').value.trim(), $('login-senha').value);
  } catch (err) {
    $('login-msg').textContent = 'E-mail ou senha incorretos.';
  }
});
$('btn-esqueci').addEventListener('click', async () => {
  const email = $('login-email').value.trim();
  if (!email) { $('login-msg').textContent = 'Escreva o seu e-mail no campo acima e clique de novo.'; return; }
  try { await sendPasswordResetEmail(auth, email); } catch (err) { /* resposta sempre igual */ }
  $('login-msg').textContent = 'Se este e-mail tiver acesso, a mensagem para trocar a senha vai chegar em alguns minutos.';
});
$('btn-sair').addEventListener('click', () => signOut(auth));
$('btn-carregar').addEventListener('click', () => { $('caixa-carregar').hidden = !$('caixa-carregar').hidden; });
$('arquivo-dados').addEventListener('change', (e) => { if (e.target.files[0]) carregarArquivo(e.target.files[0]); e.target.value = ''; });
$('btn-imprimir').addEventListener('click', () => window.print());
window.addEventListener('beforeprint', () => { for (const s of document.querySelectorAll('section.sec')) s.hidden = false; });
window.addEventListener('afterprint', () => {
  let id = 'receita'; try { id = localStorage.getItem('overview-demo-aba') || 'receita'; } catch (e) { /* sem preferência */ }
  abrirAba(id);
});
let redesenho;
window.addEventListener('resize', () => { clearTimeout(redesenho); redesenho = setTimeout(desenhar, 200); });

onAuthStateChanged(auth, (user) => {
  if (user && String(user.email || '').toLowerCase() !== EMAIL_AUTORIZADO) {
    $('login-msg').textContent = 'Este e-mail não tem acesso ao panorama.';
    signOut(auth);
    return;
  }
  if (user) {
    $('tela-login').hidden = true; $('tela-app').hidden = false;
    $('login-senha').value = '';
    let id = 'receita'; try { id = localStorage.getItem('overview-demo-aba') || 'receita'; } catch (e) { /* sem preferência */ }
    abrirAba(id);
    assinar();
  } else {
    pararAssinaturas();
    dados = {}; parceiroEscolhido = null;
    for (const s of document.querySelectorAll('section.sec')) s.innerHTML = '';
    $('lead').textContent = '';
    $('caixa-carregar').hidden = true;
    $('tela-app').hidden = true; $('tela-login').hidden = false;
  }
});
