// Sistema da Floricultura: pedidos com comprador e destinatário, fila do dia, entregas,
// estoque de flores por dia de chegada, perdas, lista de compras, clientes com datas especiais,
// resumo do dia e vitrine pública de pedidos.
// Dados da loja em lojas/{uid da dona}/..., cada conta isolada. O entregador tem conta própria e vê só
// as entregas dele. Quem protege os dados são o login e as regras do Firestore (firestore.rules).
// Demonstração: grava os dados fictícios no banco em memória antes de o sistema ler.
import './dados-exemplo.js';
import { initializeApp } from './_firebase/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, sendEmailVerification, signOut, setPersistence, browserLocalPersistence,
  browserSessionPersistence, EmailAuthProvider, reauthenticateWithCredential, deleteUser,
} from './_firebase/firebase-auth.js';
import {
  getFirestore, doc, collection, setDoc, updateDoc, deleteDoc, getDoc, getDocs, onSnapshot,
  writeBatch, query, where,
} from './_firebase/firebase-firestore.js';
import { firebaseConfig, appCheckChave } from './firebase-config.js';
import { SCHEMA, COLECOES, limpar, limparVitrine } from './schema.js';

export const TERMOS_VERSAO = '2026-12-07';

const app = initializeApp(firebaseConfig);
// App Check: só liga quando a chave do reCAPTCHA Enterprise estiver em firebase-config.js.
if (appCheckChave) {
  import('./_firebase/firebase-app-check.js').then(({ initializeAppCheck, ReCaptchaEnterpriseProvider }) => {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(appCheckChave), isTokenAutoRefreshEnabled: true });
  }).catch((e) => console.error(e));
}
const auth = getAuth(app);
const db = getFirestore(app);

// ---------- Listas fixas ----------
const CATEGORIAS = ['Buquês', 'Arranjos', 'Cestas e presentes', 'Coroas e fúnebres', 'Plantas e vasos', 'Flores avulsas', 'Adicionais'];
const ORIGENS = [['balcao', 'Balcão'], ['whatsapp', 'WhatsApp'], ['telefone', 'Telefone'], ['instagram', 'Instagram'], ['site', 'Vitrine']];
const ROT_ORIGEM = Object.fromEntries(ORIGENS);
const STATUS = {
  novo: 'Novo', montagem: 'Em montagem', pronto: 'Pronto', saiu: 'Saiu para entrega',
  entregue: 'Entregue', falhou: 'Não entregue', cancelado: 'Cancelado',
};
const PAGAMENTOS = [['pendente', 'Pendente'], ['sinal', 'Sinal pago'], ['pago', 'Pago']];
const FORMAS = [['pix', 'Pix'], ['cartao', 'Cartão'], ['dinheiro', 'Dinheiro'], ['link', 'Link de pagamento']];
const ROT_FORMA = Object.fromEntries(FORMAS);
const MOTIVOS_PERDA = ['Murchou', 'Quebrou ou machucou', 'Sobrou do pico', 'Devolução', 'Outro'];
const MOTIVOS_DATA = ['Aniversário', 'Aniversário de casamento', 'Namoro', 'Dia das Mães', 'Nascimento', 'Formatura', 'Outro'];
const UNIDADES = ['haste', 'maço', 'vaso', 'unidade'];
function unidade(u, q) { const n = u || 'haste'; return Number(q) === 1 ? n : ({ haste: 'hastes', 'maço': 'maços', vaso: 'vasos', unidade: 'unidades' }[n] || n); }
const FAIXAS_PADRAO = ['08:00 às 12:00', '12:00 às 15:00', '15:00 às 18:00'];

// ---------- Estado ----------
const estado = {
  user: null,
  criandoConta: false,
  perfil: null,
  modo: null,
  vinculo: null,
  dados: {},
  assinaturas: [],
  aba: lerPref('aba', 'pedidos'),
  sub: { pedidos: 'fila', flores: 'estoque', clientes: 'lista', resumo: 'dia', ajustes: 'catalogo' },
  dia: hoje(),
  filtroFila: 'todos',
  buscaCli: '',
  mes: hoje().slice(0, 7),
  perIni: addDias(hoje(), -29), // Demonstração: últimos 30 dias, para o período ter dados em qualquer dia do mês.
  perFim: hoje(),
  compIni: hoje(),
  compFim: addDias(hoje(), 6),
  abaEnt: 'hoje',
  entregasEnt: new Map(),
};
try { Object.assign(estado.sub, JSON.parse(localStorage.getItem('flor-demo-sub') || '{}')); } catch (e) { /* preferências inválidas */ }
zerarDados();

function zerarDados() {
  for (const c of COLECOES) estado.dados[c] = new Map();
  estado.entregasEnt = new Map();
}
function lerPref(k, padrao) {
  try { return localStorage.getItem('flor-demo-' + k) || padrao; } catch (e) { return padrao; }
}
function gravarPref(k, v) {
  try { localStorage.setItem('flor-demo-' + k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) { /* sem armazenamento */ }
}

// ---------- Utilidades ----------
const $ = (id) => document.getElementById(id);
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function brl(v) {
  return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function num(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(/\s/g, '').replace(/^R\$/, '');
  if (!s) return 0;
  const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s);
  return Number.isFinite(n) ? n : 0;
}
function fmtValor(v) {
  return (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtNum(v) {
  return (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('pt-BR');
}
function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function agoraMin() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}
function addDias(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  const x = new Date(a, m - 1, d + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
function addMeses(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  const x = new Date(a, m - 1 + n, d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
function difDias(a, b) {
  const pa = a.split('-').map(Number); const pb = b.split('-').map(Number);
  return Math.round((new Date(pb[0], pb[1] - 1, pb[2]) - new Date(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
function fmtData(dia) {
  if (!dia) return '';
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}`;
}
function fmtMD(md) {
  if (!md) return '';
  const [m, d] = md.split('-');
  return `${d}/${m}`;
}
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function rotDia(dia) {
  const [a, m, d] = dia.split('-').map(Number);
  const base = `${SEMANA[new Date(a, m - 1, d).getDay()]}, ${fmtData(dia)}`;
  if (dia === hoje()) return 'Hoje, ' + base;
  if (dia === addDias(hoje(), 1)) return 'Amanhã, ' + base;
  return base.charAt(0).toUpperCase() + base.slice(1);
}
function minutos(h) {
  const m = /^(\d{1,2})[:h](\d{2})?/.exec(String(h || ''));
  return m ? Number(m[1]) * 60 + Number(m[2] || 0) : null;
}
// Horários de uma faixa como "08:00 às 12:00" ou "8h às 12h".
function horasDaFaixa(f) {
  const r = [];
  const re = /(\d{1,2})(?::(\d{2})|h(\d{2})?)/g;
  let m;
  while ((m = re.exec(String(f || '')))) r.push(Number(m[1]) * 60 + Number(m[2] || m[3] || 0));
  return r;
}
function inicioFaixa(f) { const h = horasDaFaixa(f); return h.length ? h[0] : null; }
function fimFaixa(f) { const h = horasDaFaixa(f); return h.length ? h[h.length - 1] : null; }
export function normalizar(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
}
export function soDigitos(s) { return String(s || '').replace(/\D/g, ''); }
export function linkWhats(tel, texto) {
  let d = soDigitos(tel);
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto || '')}`;
}
function linkMapa(endereco, bairro) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([endereco, bairro].filter(Boolean).join(', '));
}
function linkRota(enderecos) {
  const lista = enderecos.filter(Boolean).slice(0, 10);
  if (!lista.length) return '';
  const destino = lista[lista.length - 1];
  const meio = lista.slice(0, -1);
  return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(destino) +
    (meio.length ? '&waypoints=' + encodeURIComponent(meio.join('|')) : '');
}
function novoId(col) {
  return doc(collection(db, 'lojas', estado.user.uid, col)).id;
}
function lista(col) {
  return [...estado.dados[col].entries()].map(([id, d]) => ({ id, ...d }));
}
function pega(col, id) {
  const d = estado.dados[col].get(id);
  return d ? { id, ...d } : null;
}
function opcoes(arr, sel, vazio) {
  return (vazio !== undefined ? `<option value="">${esc(vazio)}</option>` : '') +
    arr.map((o) => {
      const [v, r] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(r)}</option>`;
    }).join('');
}
function config() {
  return estado.dados.config.get('geral') || {};
}
function cfgNum(k, padrao) {
  const v = config()[k];
  return typeof v === 'number' ? v : padrao;
}
function faixas() {
  const f = config().faixas;
  return Array.isArray(f) && f.length ? f : FAIXAS_PADRAO;
}

let avisoTimer;
function aviso(msg, ruim) {
  const el = $('aviso');
  el.textContent = msg;
  el.classList.toggle('ruim', !!ruim);
  el.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { el.hidden = true; }, ruim ? 5000 : 2600);
}
async function copiar(txt, msg) {
  try { await navigator.clipboard.writeText(txt); aviso(msg || 'Copiado.'); } catch (e) { aviso('Não foi possível copiar neste aparelho.', true); }
}
function abrirLink(url) {
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}

// ---------- Gravação ----------
function refLoja(col, id) {
  return doc(db, 'lojas', estado.user.uid, col, id);
}
async function salvar(col, id, dados) {
  const limpo = limpar(col, dados);
  await setDoc(refLoja(col, id), limpo);
  return limpo;
}
async function apagar(col, id) {
  await deleteDoc(refLoja(col, id));
}
// Grava várias operações em lotes de 400.
async function emLote(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    for (const op of ops.slice(i, i + 400)) {
      const ref = op.ref || refLoja(op.col, op.id);
      if (op.apagar) b.delete(ref);
      else b.set(ref, op.cru ? op.dados : limpar(op.col, op.dados));
    }
    await b.commit();
  }
}
function falhou(e) {
  console.error(e);
  aviso('Não foi possível salvar. Confira a conexão e tente de novo.', true);
}
function semId(o) {
  const { id, ...resto } = o;
  return resto;
}

// ---------- Entrada ----------
let modoCadastro = false;
function mostrarTela(qual) {
  for (const t of ['login', 'aceite', 'escolha', 'app', 'entregador']) $('tela-' + t).hidden = qual !== t;
}
function alternarModo(cad) {
  modoCadastro = cad;
  $('login-titulo').textContent = cad ? 'Criar conta' : 'Entrar';
  $('btn-entrar').textContent = cad ? 'Criar conta' : 'Entrar';
  $('btn-alternar').textContent = cad ? 'Já tenho conta' : 'Criar conta';
  $('bloco-cadastro').hidden = !cad;
  $('login-senha').autocomplete = cad ? 'new-password' : 'current-password';
  $('login-erro').textContent = '';
}

$('btn-alternar').addEventListener('click', () => alternarModo(!modoCadastro));
$('form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const email = $('login-email').value.trim();
  const senha = $('login-senha').value;
  const erro = $('login-erro');
  erro.textContent = '';
  if (!email || !senha) { erro.textContent = 'Preencha o e-mail e a senha.'; return; }
  if (modoCadastro) {
    if (senha.length < 8) { erro.textContent = 'A senha precisa ter pelo menos 8 caracteres.'; return; }
    if (!$('cad-termos').checked) { erro.textContent = 'Para criar a conta, é preciso aceitar os termos de uso e a política de privacidade.'; return; }
  }
  $('btn-entrar').disabled = true;
  try {
    await setPersistence(auth, $('login-manter').checked ? browserLocalPersistence : browserSessionPersistence);
    if (modoCadastro) {
      estado.criandoConta = true;
      const cred = await createUserWithEmailAndPassword(auth, email, senha);
      const perfil = { termosVersao: TERMOS_VERSAO, termosAceitoEm: Date.now(), marketing: $('cad-marketing').checked };
      await setDoc(doc(db, 'usuarios', cred.user.uid, 'perfil', 'conta'), perfil);
      try { await sendEmailVerification(cred.user); } catch (e) { /* o envio pode ser repetido depois */ }
      estado.criandoConta = false;
      aviso('Conta criada. Enviamos um link de confirmação para o seu e-mail.');
      await iniciarSessao(cred.user, perfil);
    } else {
      await signInWithEmailAndPassword(auth, email, senha);
    }
    $('login-senha').value = '';
  } catch (e) {
    estado.criandoConta = false;
    erro.textContent = modoCadastro
      ? 'Não foi possível criar a conta. Confira o e-mail e tente de novo.'
      : 'E-mail ou senha incorretos.';
  } finally {
    $('btn-entrar').disabled = false;
  }
});
$('btn-esqueci').addEventListener('click', async () => {
  const email = $('login-email').value.trim();
  if (!email) { $('login-erro').textContent = 'Digite o seu e-mail no campo acima e toque de novo em Esqueci a senha.'; return; }
  try { await sendPasswordResetEmail(auth, email); } catch (e) { /* resposta sempre igual */ }
  $('login-erro').textContent = 'Se este e-mail tiver conta, você vai receber um link para criar uma nova senha.';
});
$('btn-aceitar').addEventListener('click', async () => {
  if (!$('aceite-termos').checked) { $('aceite-erro').textContent = 'Marque a caixa para continuar.'; return; }
  const perfil = { termosVersao: TERMOS_VERSAO, termosAceitoEm: Date.now(), marketing: !!(estado.perfil && estado.perfil.marketing) };
  try {
    await setDoc(doc(db, 'usuarios', estado.user.uid, 'perfil', 'conta'), perfil);
    await iniciarSessao(estado.user, perfil);
  } catch (e) { $('aceite-erro').textContent = 'Não foi possível registrar o aceite. Tente de novo.'; }
});
for (const id of ['btn-sair-aceite', 'btn-sair', 'btn-sair-ent', 'btn-sair-escolha']) $(id).addEventListener('click', sair);
$('btn-conta').addEventListener('click', abrirConta);
$('btn-conta-ent').addEventListener('click', abrirContaEntregador);
$('btn-novo-pedido').addEventListener('click', () => formPedido());

onAuthStateChanged(auth, async (user) => {
  if (!user) { limparSessao(); mostrarTela('login'); return; }
  if (estado.criandoConta) return;
  estado.user = user;
  try {
    const s = await getDoc(doc(db, 'usuarios', user.uid, 'perfil', 'conta'));
    await iniciarSessao(user, s.exists() ? s.data() : null);
  } catch (e) {
    console.error(e);
    mostrarTela('login');
    $('login-erro').textContent = 'Não foi possível carregar a conta. Tente de novo.';
  }
});

async function iniciarSessao(user, perfil) {
  estado.user = user;
  estado.perfil = perfil;
  if (!perfil || perfil.termosVersao !== TERMOS_VERSAO) {
    $('aceite-termos').checked = false;
    $('aceite-erro').textContent = '';
    mostrarTela('aceite');
    return;
  }
  // Entregador ligado a uma loja?
  const v = await getDoc(doc(db, 'vinculos', user.uid));
  if (v.exists()) { entrarComoEntregador(v.data()); return; }
  // Dona de floricultura?
  const c = await getDoc(doc(db, 'lojas', user.uid, 'config', 'geral'));
  if (c.exists()) { entrarComoDona(); return; }
  mostrarEscolha();
}

function assinarLoja() {
  cancelarAssinaturas();
  const uid = estado.user.uid;
  const filtros = {
    pedidos: query(collection(db, 'lojas', uid, 'pedidos'), where('data', '>=', addDias(hoje(), -400))),
    entregas: query(collection(db, 'lojas', uid, 'entregas'), where('data', '>=', addDias(hoje(), -60))),
    perdas: query(collection(db, 'lojas', uid, 'perdas'), where('dia', '>=', addDias(hoje(), -400))),
  };
  for (const col of COLECOES) {
    const alvo = filtros[col] || collection(db, 'lojas', uid, col);
    const un = onSnapshot(alvo, (snap) => {
      const m = new Map();
      snap.forEach((d) => m.set(d.id, d.data()));
      estado.dados[col] = m;
      if (col === 'entregas') sincronizarEntregas();
      agendarRender();
    }, (e) => { console.error(e); aviso('Não foi possível carregar os dados.', true); });
    estado.assinaturas.push(un);
  }
}
function cancelarAssinaturas() {
  for (const un of estado.assinaturas) { try { un(); } catch (e) { /* já cancelada */ } }
  estado.assinaturas = [];
}
let renderPendente = false;
function agendarRender() {
  if (renderPendente) return;
  renderPendente = true;
  setTimeout(() => {
    renderPendente = false;
    if (!estado.user) return;
    if (estado.modo === 'dona' && !$('tela-app').hidden) render();
    if (estado.modo === 'entregador' && !$('tela-entregador').hidden) renderEntregador();
  }, 30);
}
function limparSessao() {
  cancelarAssinaturas();
  zerarDados();
  estado.user = null;
  estado.perfil = null;
  estado.modo = null;
  estado.vinculo = null;
  fecharJanela();
  $('conteudo').innerHTML = '';
  $('conteudo-ent').innerHTML = '';
  $('nome-loja').textContent = 'Floricultura';
  $('codigo-entregador').hidden = true;
  $('btn-sou-entregador').hidden = false;
  $('esc-nome').value = ''; $('esc-whats').value = '';
  alternarModo(false);
}
async function sair() {
  // Demonstração: sem login de verdade. Sair recarrega a página e volta ao exemplo.
  if (!window.confirm('Esta é uma demonstração, sem login. Sair recarrega a página e volta ao exemplo. Continuar?')) return;
  location.reload();
}

// ---------- Primeiro acesso ----------
function mostrarEscolha() {
  estado.modo = 'escolha';
  mostrarTela('escolha');
  $('esc-erro').textContent = '';
  if (lerPref('papel', '') === 'entregador') mostrarCodigo();
}
$('btn-criar-loja').addEventListener('click', async () => {
  const nome = $('esc-nome').value.trim();
  if (!nome) { $('esc-erro').textContent = 'Digite o nome da floricultura.'; return; }
  const dados = {
    nomeLoja: nome, whatsapp: $('esc-whats').value, faixas: FAIXAS_PADRAO, limite: 8, horaLimite: '15:00',
    retirada: true, diasFresco: 3, diasAlerta: 5, baixaAuto: true, comissaoPadrao: 0, prazoMeses: 24,
    vitrineAtiva: false, atualizadoEm: Date.now(),
  };
  try {
    await salvar('config', 'geral', dados);
    gravarPref('papel', 'dona');
    entrarComoDona();
  } catch (e) { falhou(e); }
});
let vigiaVinculo = null;
function mostrarCodigo() {
  gravarPref('papel', 'entregador');
  $('codigo-texto').textContent = estado.user.uid;
  $('codigo-entregador').hidden = false;
  $('btn-sou-entregador').hidden = true;
  if (vigiaVinculo) return;
  vigiaVinculo = onSnapshot(doc(db, 'vinculos', estado.user.uid), (s) => {
    if (s.exists() && estado.modo === 'escolha') { const un = vigiaVinculo; vigiaVinculo = null; un(); entrarComoEntregador(s.data()); }
  }, () => { /* sem vínculo ainda */ });
  estado.assinaturas.push(() => { if (vigiaVinculo) { vigiaVinculo(); vigiaVinculo = null; } });
}
$('btn-sou-entregador').addEventListener('click', mostrarCodigo);
$('btn-copiar-codigo').addEventListener('click', () => copiar(estado.user.uid, 'Código copiado.'));
$('btn-enviar-codigo').addEventListener('click', () => abrirLink(linkWhats('', 'Meu código de entregador no sistema da floricultura: ' + estado.user.uid)));

function entrarComoDona() {
  estado.modo = 'dona';
  mostrarTela('app');
  assinarLoja();
  render();
}

// ---------- Regras de negócio ----------
export function totalPedido(p) {
  const itens = (p.itens || []).reduce((s, i) => s + (num(i.q) || 0) * (num(i.p) || 0), 0);
  return Math.max(0, Math.round((itens + (num(p.taxa) || 0) - (num(p.desconto) || 0)) * 100) / 100);
}
function produtoPorId(id) { return id ? pega('produtos', id) : null; }
// Flores que um pedido usa, somando as receitas dos produtos.
export function floresDoPedido(p, produtos) {
  const m = new Map();
  let semReceita = 0;
  for (const i of p.itens || []) {
    const pr = produtos ? produtos.get(i.pid) : produtoPorId(i.pid);
    const rec = pr && Array.isArray(pr.receita) ? pr.receita : [];
    if (!rec.length) { if (i.pid) semReceita++; continue; }
    for (const r of rec) {
      const k = normalizar(r.f);
      if (!k) continue;
      const atual = m.get(k) || { flor: r.f, q: 0 };
      atual.q += (num(r.q) || 0) * (num(i.q) || 1);
      m.set(k, atual);
    }
  }
  return { flores: [...m.values()], semReceita };
}
function entregaDo(p) { return estado.dados.entregas.get(p.id) || null; }
function statusDe(p) {
  if (['novo', 'montagem', 'pronto'].includes(p.status)) {
    const e = entregaDo(p);
    if (e && ['saiu', 'entregue', 'falhou'].includes(e.status)) return e.status;
  }
  return p.status;
}
function rotStatus(p) {
  const s = statusDe(p);
  if (s === 'entregue' && p.retirada) return 'Retirado';
  return STATUS[s] || s;
}
function terminado(p) { return ['entregue', 'cancelado'].includes(statusDe(p)); }
export function horaDoPedido(p) {
  if (p.urgente && p.velorioHora) return minutos(p.velorioHora) ?? 9999;
  const i = inicioFaixa(p.faixa);
  return i === null ? 9999 : i;
}
export function atrasado(p, agora = { dia: hoje(), min: agoraMin() }) {
  if (terminadoBasico(p)) return false;
  if (p.data < agora.dia) return true;
  if (p.data > agora.dia) return false;
  const limite = p.urgente && p.velorioHora ? minutos(p.velorioHora) : fimFaixa(p.faixa);
  return limite !== null && agora.min > limite;
}
function terminadoBasico(p) {
  return ['entregue', 'cancelado'].includes(p.status) || (estado.dados.entregas.get(p.id) || {}).status === 'entregue';
}
function ordenarFila(a, b) {
  if (!!b.urgente !== !!a.urgente) return b.urgente ? 1 : -1;
  return horaDoPedido(a) - horaDoPedido(b) || (a.criadoEm || 0) - (b.criadoEm || 0);
}
function pedidosDoDia(dia) {
  return lista('pedidos').filter((p) => p.data === dia && p.status !== 'cancelado').sort(ordenarFila);
}
function codigoPedido(id) { return String(id || '').slice(0, 6).toUpperCase(); }
function resumoItens(p) {
  return (p.itens || []).map((i) => `${fmtNum(i.q)} ${i.n}`).join(', ');
}
function ocupacaoLocal(dia) {
  const m = {};
  for (const p of lista('pedidos')) if (p.data === dia && p.status !== 'cancelado' && p.faixa) m[p.faixa] = (m[p.faixa] || 0) + 1;
  return m;
}

// Quando o entregador muda uma entrega, o pedido acompanha.
let sincronizando = false;
async function sincronizarEntregas() {
  if (estado.modo !== 'dona' || sincronizando) return;
  sincronizando = true;
  try {
    const ops = [];
    for (const [id, e] of estado.dados.entregas) {
      const p = pega('pedidos', id);
      if (!p || p.status === 'cancelado') continue;
      if (['saiu', 'entregue', 'falhou'].includes(e.status) && p.status !== e.status && !(p.status === 'entregue' && e.status !== 'entregue')) {
        const novo = { ...semId(p), status: e.status, atualizadoEm: Date.now() };
        if (e.status === 'entregue') { novo.recebidoPor = e.recebidoPor || ''; novo.entregueEm = e.entregueEm || Date.now(); }
        ops.push({ col: 'pedidos', id, dados: novo });
      }
    }
    if (ops.length) await emLote(ops);
  } catch (e) { console.error(e); } finally { sincronizando = false; }
}

// Contagem por faixa de horário que a vitrine usa para não aceitar mais pedidos do que a loja dá conta.
async function atualizarOcupacao(dias) {
  const cfg = config();
  if (!cfg.slug) return;
  const fx = faixas();
  for (const dia of new Set(dias.filter((d) => d && d >= hoje()))) {
    const cont = ocupacaoLocal(dia);
    const dados = {};
    for (const f of fx) if (cont[f]) dados[f] = cont[f];
    try { await setDoc(doc(db, 'vitrines', cfg.slug, 'ocupacao', dia), dados); } catch (e) { console.error(e); }
  }
}
// Copia para a vitrine pública só o que o cliente precisa ver: nome, preços, faixas e bairros.
async function publicarVitrine() {
  const cfg = config();
  if (!cfg.slug) return;
  const produtos = lista('produtos').filter((p) => p.ativo !== false && p.online)
    .sort((a, b) => CATEGORIAS.indexOf(a.categoria) - CATEGORIAS.indexOf(b.categoria) || a.nome.localeCompare(b.nome))
    .slice(0, 200)
    .map((p) => ({ id: p.id, n: p.nome, d: p.descricao || '', p: p.preco || 0, c: p.categoria || 'Buquês' }));
  const v = limparVitrine({
    lojaId: estado.user.uid, nome: cfg.nomeLoja || 'Floricultura', whatsapp: cfg.whatsapp || '', endereco: cfg.endereco || '',
    pixChave: cfg.pixChave || '', pixNome: cfg.pixNome || '', ativa: !!cfg.vitrineAtiva, aviso: cfg.aviso || '',
    faixas: faixas(), limite: cfg.limite ?? 8, horaLimite: cfg.horaLimite || '', retirada: cfg.retirada !== false,
    bairros: (cfg.bairros || []).slice(0, 150), produtos, atualizadoEm: Date.now(),
  });
  await setDoc(doc(db, 'vitrines', cfg.slug), v);
}
async function salvarConfig(mudancas, publicar) {
  const atual = config();
  await salvar('config', 'geral', { ...atual, ...mudancas, atualizadoEm: Date.now() });
  estado.dados.config.set('geral', { ...atual, ...mudancas });
  if (publicar) await publicarVitrine();
}

// Baixa das flores no estoque, do lote mais antigo para o mais novo.
export function planejarBaixa(lotes, flor, qtd) {
  const k = normalizar(flor);
  const candidatos = lotes.filter((l) => normalizar(l.flor) === k && (l.quantidade || 0) > 0)
    .sort((a, b) => (a.chegada || '').localeCompare(b.chegada || ''));
  let resta = qtd;
  let custo = 0;
  const mudancas = [];
  for (const l of candidatos) {
    if (resta <= 0) break;
    const tira = Math.min(resta, l.quantidade);
    mudancas.push({ id: l.id, quantidade: Math.round((l.quantidade - tira) * 100) / 100 });
    custo += tira * (l.custo || 0);
    resta -= tira;
  }
  return { mudancas, custo: Math.round(custo * 100) / 100, faltou: Math.max(0, resta) };
}
function opsBaixa(flor, qtd, mapaLotes) {
  const lotes = [...mapaLotes.entries()].map(([id, l]) => ({ id, ...l }));
  const plano = planejarBaixa(lotes, flor, qtd);
  for (const m of plano.mudancas) mapaLotes.set(m.id, { ...mapaLotes.get(m.id), quantidade: m.quantidade });
  return plano;
}

// ---------- Abas ----------
const SUBABAS = {
  pedidos: [['fila', 'Fila do dia'], ['proximos', 'Próximos dias'], ['entregas', 'Entregas']],
  flores: [['estoque', 'Estoque'], ['perdas', 'Perdas'], ['compras', 'Lista de compras']],
  clientes: [['lista', 'Clientes'], ['datas', 'Datas para lembrar']],
  resumo: [['dia', 'Dia'], ['periodo', 'Período'], ['entregadores', 'Entregadores']],
  ajustes: [['catalogo', 'Catálogo'], ['vitrine', 'Vitrine e entrega'], ['equipe', 'Equipe'], ['loja', 'Loja']],
};
document.querySelector('nav.abas').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-aba]');
  if (!b) return;
  estado.aba = b.dataset.aba;
  gravarPref('aba', estado.aba);
  render();
  window.scrollTo(0, 0);
});

function render() {
  if (!estado.user || estado.modo !== 'dona') return;
  if (!SUBABAS[estado.aba]) estado.aba = 'pedidos';
  const subs = SUBABAS[estado.aba];
  if (!subs.some((s) => s[0] === estado.sub[estado.aba])) estado.sub[estado.aba] = subs[0][0];
  const sub = estado.sub[estado.aba];
  $('nome-loja').textContent = config().nomeLoja || 'Floricultura';
  document.querySelectorAll('nav.abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === estado.aba));
  const abas = `<div class="subabas">${subs.map(([k, r]) => `<button type="button" class="${k === sub ? 'ativa' : ''}" data-acao="sub" data-v="${k}">${esc(r)}</button>`).join('')}</div>`;
  const telas = {
    'pedidos/fila': telaFila, 'pedidos/proximos': telaProximos, 'pedidos/entregas': telaEntregas,
    'flores/estoque': telaEstoque, 'flores/perdas': telaPerdas, 'flores/compras': telaCompras,
    'clientes/lista': telaClientes, 'clientes/datas': telaDatas,
    'resumo/dia': telaResumoDia, 'resumo/periodo': telaPeriodo, 'resumo/entregadores': telaEntregadores,
    'ajustes/catalogo': telaCatalogo, 'ajustes/vitrine': telaVitrine, 'ajustes/equipe': telaEquipe, 'ajustes/loja': telaLoja,
  };
  const foco = document.activeElement && document.activeElement.id === 'busca-cli';
  $('conteudo').innerHTML = abas + telas[estado.aba + '/' + sub]();
  if (foco) { const b = $('busca-cli'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
}

function card(rot, val, det, cls) {
  return `<div class="card-num ${cls || ''}"><div class="rot">${esc(rot)}</div><div class="val">${esc(val)}</div>${det ? `<div class="det">${esc(det)}</div>` : ''}</div>`;
}
function vazio(t) { return `<div class="vazio">${esc(t)}</div>`; }
function tag(t, cls) { return `<span class="tag ${cls || ''}">${esc(t)}</span>`; }
function seletorDia(id, dia, acao) {
  return `<div class="datas"><button type="button" class="btn sec" data-acao="${acao}" data-v="-1" aria-label="Dia anterior">&lsaquo;</button>
    <input type="date" id="${id}" value="${esc(dia)}" aria-label="Dia">
    <button type="button" class="btn sec" data-acao="${acao}" data-v="1" aria-label="Próximo dia">&rsaquo;</button>
    <button type="button" class="btn sec" data-acao="${acao}" data-v="0">Hoje</button></div>`;
}
function tagsPedido(p) {
  const s = statusDe(p);
  const cls = { novo: 'rosa', montagem: 'ouro', pronto: 'verde', saiu: 'ouro', entregue: 'ok', falhou: 'ruim', cancelado: '' }[s] || '';
  let t = tag(rotStatus(p), cls);
  if (p.urgente) t += tag('Funeral', 'ruim');
  if (atrasado(p)) t += tag('Atrasado', 'alerta');
  if (p.origem === 'site' && !p.conferido) t += tag('Conferir', 'rosa');
  if (p.pagamento === 'pago') t += tag('Pago', 'ok');
  else if (p.pagamento === 'sinal') t += tag('Sinal pago', 'ouro');
  else t += tag('Pagamento pendente', 'alerta');
  if (p.retirada) t += tag('Retira na loja');
  return t;
}

// ---------- Pedidos: fila do dia ----------
const FILTROS_FILA = [['todos', 'Todos'], ['montar', 'Para montar'], ['prontos', 'Prontos'], ['rota', 'Em rota'], ['feitos', 'Entregues'], ['bancada', 'Bancada']];
function telaFila() {
  const dia = estado.dia;
  const todos = pedidosDoDia(dia);
  const montar = todos.filter((p) => ['novo', 'montagem'].includes(statusDe(p)));
  const prontos = todos.filter((p) => statusDe(p) === 'pronto');
  const rota = todos.filter((p) => statusDe(p) === 'saiu');
  const feitos = todos.filter((p) => statusDe(p) === 'entregue');
  const pend = todos.filter((p) => p.pagamento !== 'pago');
  const atras = todos.filter((p) => atrasado(p));
  const conferir = lista('pedidos').filter((p) => p.origem === 'site' && !p.conferido && p.status !== 'cancelado');
  const f = estado.filtroFila;
  const mostrar = { todos, montar, prontos, rota, feitos, bancada: montar }[f] || todos;
  let h = seletorDia('campo-dia', dia, 'dia');
  h += `<div class="cards tres" style="margin-top:12px">
    ${card('Pedidos', String(todos.length), rotDia(dia))}
    ${card('Para montar', String(montar.length), '', 'rosa')}
    ${card('Prontos', String(prontos.length))}
    ${card('Em rota', String(rota.length), '', 'ouro')}
    ${card('Entregues', String(feitos.length))}
    ${card('Atrasados', String(atras.length), '', atras.length ? 'alerta' : '')}
  </div>`;
  if (conferir.length) {
    h += `<div class="dica"><strong>${conferir.length === 1 ? '1 pedido da vitrine' : conferir.length + ' pedidos da vitrine'} para conferir.</strong> Confira os itens, os valores e o pagamento antes de montar.
      <div class="linha-btn" style="margin-top:8px">${conferir.slice(0, 4).map((p) => `<button type="button" class="btn rosa peq" data-acao="abrir-pedido" data-v="${esc(p.id)}">${esc(codigoPedido(p.id))} · ${esc(fmtData(p.data))}</button>`).join('')}</div></div>`;
  }
  if (pend.length && f !== 'bancada') {
    h += `<div class="muted" style="margin:-4px 0 10px">${pend.length === 1 ? '1 pedido do dia ainda não está pago.' : pend.length + ' pedidos do dia ainda não estão pagos.'}</div>`;
  }
  h += `<div class="fichas">${FILTROS_FILA.map(([k, r]) => `<button type="button" class="${k === f ? 'ativa' : ''}" data-acao="filtro-fila" data-v="${k}">${esc(r)}</button>`).join('')}</div>`;
  if (!mostrar.length) return h + vazio(todos.length ? 'Nenhum pedido neste filtro.' : 'Nenhum pedido para este dia. Toque em Novo pedido para lançar.');
  if (f === 'bancada') return h + mostrar.map(cardBancada).join('');
  return h + mostrar.map(cardPedido).join('');
}
function horaRot(p) {
  if (p.urgente && p.velorioHora) return p.velorioHora;
  return p.faixa || 'Sem horário';
}
function cardPedido(p) {
  const s = statusDe(p);
  const { flores } = floresDoPedido(p);
  const destino = p.retirada ? 'Retira na loja' : [p.bairro, p.endereco].filter(Boolean).join(' · ');
  let acoes = '';
  if (s === 'novo') acoes += `<button type="button" class="btn peq" data-acao="status" data-v="${esc(p.id)}" data-s="montagem">Começar montagem</button>`;
  if (s === 'montagem') acoes += `<button type="button" class="btn peq" data-acao="status" data-v="${esc(p.id)}" data-s="pronto">Pronto</button>`;
  if (s === 'pronto' && p.retirada) acoes += `<button type="button" class="btn peq" data-acao="entregar" data-v="${esc(p.id)}">Retirado</button>`;
  if (s === 'pronto' && !p.retirada) acoes += `<button type="button" class="btn peq" data-acao="ir-entregas" data-v="${esc(p.id)}">Despachar</button>`;
  if (['pronto', 'montagem'].includes(s)) acoes += `<button type="button" class="btn sec peq" data-acao="foto-comprador" data-v="${esc(p.id)}">Foto ao comprador</button>`;
  if (p.pagamento !== 'pago') acoes += `<button type="button" class="btn sec peq" data-acao="pagar" data-v="${esc(p.id)}">Marcar pago</button>`;
  acoes += `<button type="button" class="btn sec peq" data-acao="abrir-pedido" data-v="${esc(p.id)}">Abrir</button>`;
  return `<div class="item${p.urgente ? ' urgente' : ''}${terminado(p) ? ' feito' : ''}">
    <div class="cab"><span class="hora">${esc(horaRot(p))}</span><span class="muted">${esc(codigoPedido(p.id))} · ${esc(ROT_ORIGEM[p.origem] || p.origem)}</span></div>
    <div class="nome">Para ${esc(p.destNome || p.compradorNome)}</div>
    <div class="linha muted">${esc(destino)}${p.urgente && p.velorioLocal ? ' · Velório: ' + esc(p.velorioLocal) : ''}</div>
    <div class="linha">${esc(resumoItens(p)) || '<span class="muted">Sem itens</span>'} · <strong>${esc(brl(totalPedido(p)))}</strong></div>
    ${flores.length ? `<div class="flores">${esc(flores.map((x) => `${fmtNum(x.q)} ${x.flor}`).join(', '))}</div>` : ''}
    ${p.cartao ? `<div class="cartao">${esc(p.cartao)}${p.anonimo ? ' (anônimo)' : ''}</div>` : ''}
    <div>${tagsPedido(p)}</div>
    <div class="acoes">${acoes}</div>
  </div>`;
}
// Visão da bancada: o que montar, com as flores, em letra grande.
function cardBancada(p) {
  const { flores } = floresDoPedido(p);
  const s = statusDe(p);
  return `<div class="item${p.urgente ? ' urgente' : ''}">
    <div class="cab"><span class="hora">${esc(horaRot(p))}</span>${p.urgente ? tag('Funeral', 'ruim') : ''}</div>
    <div class="nome">${esc(resumoItens(p))}</div>
    ${flores.length ? `<div class="flores" style="font-size:18px">${esc(flores.map((x) => `${fmtNum(x.q)} ${x.flor}`).join(', '))}</div>` : ''}
    ${p.cartao ? `<div class="cartao">${esc(p.cartao)}${p.anonimo ? ' (anônimo)' : ''}</div>` : ''}
    ${p.obs ? `<div class="linha muted">${esc(p.obs)}</div>` : ''}
    <div class="acoes">${s === 'novo' ? `<button type="button" class="btn peq" data-acao="status" data-v="${esc(p.id)}" data-s="montagem">Começar montagem</button>` : `<button type="button" class="btn peq" data-acao="status" data-v="${esc(p.id)}" data-s="pronto">Pronto</button>`}</div>
  </div>`;
}

function telaProximos() {
  const ini = hoje();
  const fim = addDias(ini, 30);
  const futuros = lista('pedidos').filter((p) => p.data >= ini && p.data <= fim && p.status !== 'cancelado');
  const porDia = new Map();
  for (const p of futuros) { if (!porDia.has(p.data)) porDia.set(p.data, []); porDia.get(p.data).push(p); }
  const dias = [...porDia.keys()].sort();
  const totalValor = futuros.reduce((s, p) => s + totalPedido(p), 0);
  let h = `<div class="cards tres">${card('Pedidos agendados', String(futuros.length), 'Próximos 30 dias')}${card('Valor', brl(totalValor))}${card('Funerais', String(futuros.filter((p) => p.urgente).length), '', 'alerta')}</div>`;
  if (!dias.length) return h + vazio('Nenhum pedido agendado para os próximos 30 dias.');
  for (const d of dias) {
    const ps = porDia.get(d).sort(ordenarFila);
    h += `<div class="grupo"><h3>${esc(rotDia(d))} · ${ps.length} ${ps.length === 1 ? 'pedido' : 'pedidos'}</h3>
      ${ps.map((p) => `<div class="item"><div class="cab"><span class="hora">${esc(horaRot(p))}</span><span>${tagsPedido(p)}</span></div>
        <div class="linha"><strong>${esc(p.destNome || p.compradorNome)}</strong> · ${esc(resumoItens(p))}</div>
        <div class="acoes"><button type="button" class="btn sec peq" data-acao="abrir-pedido" data-v="${esc(p.id)}">Abrir</button><button type="button" class="btn sec peq" data-acao="ver-dia" data-v="${esc(d)}">Ver na fila</button></div></div>`).join('')}
    </div>`;
  }
  return h;
}

// ---------- Pedidos: entregas ----------
function entregadoresAtivos() {
  return lista('equipe').filter((e) => e.ativo !== false && e.papel === 'entregador');
}
function nomeEntregador(id) {
  const e = pega('equipe', id);
  return e ? e.nome : '';
}
function telaEntregas() {
  const dia = estado.dia;
  const ps = pedidosDoDia(dia).filter((p) => !p.retirada);
  let h = seletorDia('campo-dia', dia, 'dia');
  const ents = entregadoresAtivos();
  const aguardando = ps.filter((p) => ['novo', 'montagem', 'pronto'].includes(statusDe(p)) && !entregaDo(p));
  const comEntregador = ps.filter((p) => entregaDo(p) && !['entregue'].includes(statusDe(p)));
  const feitas = ps.filter((p) => statusDe(p) === 'entregue');
  h += `<div class="cards tres" style="margin-top:12px">${card('Para despachar', String(aguardando.length), '', 'rosa')}${card('Com entregador', String(comEntregador.length), '', 'ouro')}${card('Entregues', String(feitas.length))}</div>`;
  if (!ents.length) h += `<div class="dica">Nenhum entregador cadastrado. Você pode marcar as entregas aqui mesmo ou cadastrar o entregador em Ajustes, Equipe.</div>`;
  if (!ps.length) return h + vazio('Nenhuma entrega para este dia.');
  const porBairro = new Map();
  for (const p of ps) { const b = p.bairro || 'Sem bairro'; if (!porBairro.has(b)) porBairro.set(b, []); porBairro.get(b).push(p); }
  for (const [bairro, lista_] of [...porBairro.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const abertos = lista_.filter((p) => !terminado(p));
    const rota = linkRota(abertos.map((p) => [p.endereco, p.bairro].filter(Boolean).join(', ')));
    h += `<div class="grupo"><div class="barra" style="margin:0 4px 8px"><h3 class="titulo">${esc(bairro)} · ${lista_.length}</h3>${rota && abertos.length > 1 ? `<a class="btn sec peq" href="${esc(rota)}" target="_blank" rel="noopener">Rota do bairro</a>` : ''}</div>
      ${lista_.map((p) => cardEntrega(p, ents)).join('')}</div>`;
  }
  return h;
}
function cardEntrega(p, ents) {
  const e = entregaDo(p);
  const s = statusDe(p);
  let acoes = '';
  if (!terminado(p)) {
    if (ents.length) {
      acoes += `<select id="ent-${esc(p.id)}" aria-label="Entregador">${opcoes(ents.map((x) => [x.id, x.nome]), e ? e.entregadorId : (ents.length === 1 ? ents[0].id : ''), 'Escolha o entregador')}</select>`;
      acoes += `<button type="button" class="btn peq" data-acao="despachar" data-v="${esc(p.id)}">${e ? 'Atualizar entrega' : 'Enviar ao entregador'}</button>`;
    }
    if (s !== 'saiu') acoes += `<button type="button" class="btn sec peq" data-acao="status" data-v="${esc(p.id)}" data-s="saiu">Saiu</button>`;
    acoes += `<button type="button" class="btn sec peq" data-acao="entregar" data-v="${esc(p.id)}">Entregue</button>`;
  }
  const quem = e ? `Entregador: ${nomeEntregador(e.entregadorId) || 'removido'}` : '';
  const recebeu = p.recebidoPor || (e && e.recebidoPor) ? `Recebido por ${p.recebidoPor || e.recebidoPor}` : '';
  return `<div class="item${p.urgente ? ' urgente' : ''}${terminado(p) ? ' feito' : ''}">
    <div class="cab"><span class="hora">${esc(horaRot(p))}</span><span class="muted">${esc(codigoPedido(p.id))}</span></div>
    <div class="nome">${esc(p.destNome || p.compradorNome)}</div>
    <div class="linha">${esc(p.endereco || 'Sem endereço')}${p.referencia ? ' · ' + esc(p.referencia) : ''}</div>
    ${p.urgente && p.velorioLocal ? `<div class="linha"><strong>Velório:</strong> ${esc(p.velorioLocal)}</div>` : ''}
    <div class="linha muted">${esc([quem, recebeu, e && e.motivo ? 'Motivo: ' + e.motivo : ''].filter(Boolean).join(' · '))}</div>
    <div>${tagsPedido(p)}</div>
    <div class="acoes">${acoes}<a class="btn sec peq" href="${esc(linkMapa(p.endereco, p.bairro))}" target="_blank" rel="noopener">Mapa</a></div>
  </div>`;
}
function dadosEntrega(p, entregadorId, anterior) {
  return {
    entregadorId, status: anterior && ['saiu', 'entregue', 'falhou'].includes(anterior.status) && anterior.entregadorId === entregadorId ? anterior.status : 'atribuida',
    data: p.data, faixa: p.faixa || '', urgente: !!p.urgente, destNome: p.destNome || p.compradorNome, destTel: p.destTel || '',
    bairro: p.bairro || '', endereco: p.endereco || 'Sem endereço', referencia: p.referencia || '', velorioLocal: p.velorioLocal || '',
    velorioHora: p.velorioHora || '', instrucao: p.obs || '', itensResumo: resumoItens(p).slice(0, 200),
    recebidoPor: anterior ? anterior.recebidoPor || '' : '', motivo: '',
    criadoEm: anterior ? anterior.criadoEm || Date.now() : Date.now(), atualizadoEm: Date.now(),
  };
}
async function despachar(id) {
  const p = pega('pedidos', id);
  const sel = $('ent-' + id);
  if (!p || !sel) return;
  if (!sel.value) { aviso('Escolha o entregador.', true); return; }
  const ant = entregaDo(p);
  try {
    await salvar('entregas', id, dadosEntrega(p, sel.value, ant));
    aviso('Entrega enviada para ' + nomeEntregador(sel.value) + '.');
  } catch (e) { falhou(e); }
}

// ---------- Mudanças de status ----------
async function mudarStatus(id, novo) {
  const p = pega('pedidos', id);
  if (!p) return;
  const dados = { ...semId(p), status: novo, atualizadoEm: Date.now() };
  const ops = [{ col: 'pedidos', id, dados }];
  // Ao ficar pronto, dá baixa das flores no estoque (se a loja usa a baixa automática).
  if (novo === 'pronto' && !p.baixaFeita && config().baixaAuto !== false) {
    const { flores } = floresDoPedido(p);
    if (flores.length) {
      const mapa = new Map(estado.dados.lotes);
      const mudados = new Set();
      for (const f of flores) for (const m of opsBaixa(f.flor, f.q, mapa).mudancas) mudados.add(m.id);
      for (const lid of mudados) ops.push({ col: 'lotes', id: lid, dados: mapa.get(lid) });
      dados.baixaFeita = true;
    }
  }
  try { await emLote(ops); } catch (e) { falhou(e); }
}
function formEntregue(id) {
  const p = pega('pedidos', id);
  if (!p) return;
  abrirJanela(p.retirada ? 'Pedido retirado' : 'Entrega feita', `
    <p><strong>${esc(p.destNome || p.compradorNome)}</strong> · ${esc(resumoItens(p))}</p>
    <label for="rec-nome">Quem recebeu</label><input id="rec-nome" maxlength="80" autocomplete="off">
    ${p.pagamento !== 'pago' ? `<label class="check"><input type="checkbox" id="rec-pago"> <span>Pagamento recebido agora</span></label>` : ''}
  `, [{ rot: 'Confirmar', fn: async () => {
    const atual = pega('pedidos', id);
    const dados = { ...semId(atual), status: 'entregue', recebidoPor: $('rec-nome').value, entregueEm: Date.now(), atualizadoEm: Date.now() };
    if ($('rec-pago') && $('rec-pago').checked) dados.pagamento = 'pago';
    const ops = [{ col: 'pedidos', id, dados }];
    const e = entregaDo(atual);
    if (e) ops.push({ col: 'entregas', id, dados: { ...e, status: 'entregue', recebidoPor: $('rec-nome').value, entregueEm: Date.now(), atualizadoEm: Date.now() } });
    try { await emLote(ops); fecharJanela(); aviso('Pedido concluído.'); } catch (er) { falhou(er); }
  } }]);
}
async function marcarPago(id) {
  const p = pega('pedidos', id);
  if (!p) return;
  abrirJanela('Marcar como pago', `
    <p>${esc(codigoPedido(id))} · ${esc(p.compradorNome)} · <strong>${esc(brl(totalPedido(p)))}</strong></p>
    <label for="pg-forma">Forma de pagamento</label><select id="pg-forma">${opcoes(FORMAS, p.formaPag || 'pix')}</select>
  `, [{ rot: 'Confirmar', fn: async () => {
    try { await salvar('pedidos', id, { ...semId(p), pagamento: 'pago', formaPag: $('pg-forma').value, atualizadoEm: Date.now() }); fecharJanela(); aviso('Pagamento registrado.'); } catch (e) { falhou(e); }
  } }]);
}

// ---------- Foto do arranjo ----------
// A foto não fica guardada no sistema: ela vai direto do celular para o WhatsApp.
function escolherFoto(depois) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment');
  i.hidden = true;
  i.addEventListener('change', () => { const f = i.files && i.files[0]; i.remove(); if (f) depois(f); });
  document.body.appendChild(i);
  i.click();
}
function janelaFoto(titulo, arquivo, texto, tel) {
  const url = URL.createObjectURL(arquivo);
  abrirJanela(titulo, `
    <img class="foto-previa" alt="Foto do arranjo" src="${esc(url)}">
    <label for="foto-texto">Mensagem</label><textarea id="foto-texto" maxlength="500">${esc(texto)}</textarea>
    <p class="muted">A foto não fica guardada no sistema. Ela vai direto do celular para o WhatsApp.</p>
  `, [{ rot: 'Enviar pelo WhatsApp', fn: async () => {
    const msg = $('foto-texto').value;
    try {
      if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo], text: msg });
        fecharJanela();
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    abrirLink(linkWhats(tel, msg));
    aviso('Anexe a foto na conversa do WhatsApp.');
  } }]);
  const fechar = $('janela-fechar');
  fechar.addEventListener('click', () => URL.revokeObjectURL(url), { once: true });
}
function fotoAoComprador(id) {
  const p = pega('pedidos', id);
  if (!p) return;
  const nome = config().nomeLoja || 'floricultura';
  escolherFoto((arq) => janelaFoto('Foto ao comprador', arq,
    `Oi, ${p.compradorNome.split(' ')[0]}! Seu pedido para ${p.destNome || 'a entrega'} está pronto. Que tal? ${nome}`, p.compradorTel));
}

// ---------- Formulário de pedido ----------
function linhaItem(i, idx) {
  const prods = lista('produtos').filter((p) => p.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
  return `<div class="linha-item" data-linha="${idx}">
    <select data-campo="pid" aria-label="Produto">${opcoes(prods.map((p) => [p.id, p.nome]), i.pid || '', i.pid ? undefined : 'Outro (escreva)')}</select>
    <input data-campo="q" type="number" inputmode="decimal" min="0" step="1" value="${esc(i.q ?? 1)}" aria-label="Quantidade">
    <input data-campo="p" inputmode="decimal" value="${esc(i.p !== undefined ? fmtValor(i.p) : '')}" aria-label="Preço" placeholder="Preço">
    <button type="button" class="btn sec" data-tirar="${idx}" aria-label="Tirar item">&times;</button>
    <input data-campo="n" maxlength="80" value="${esc(i.n || '')}" placeholder="Descrição do item" aria-label="Descrição do item" style="grid-column:1 / -1;${i.pid ? 'display:none' : ''}">
  </div>`;
}
function lerItens() {
  const r = [];
  document.querySelectorAll('#ped-itens [data-linha]').forEach((l) => {
    const pid = l.querySelector('[data-campo=pid]').value;
    const pr = produtoPorId(pid);
    const n = pr ? pr.nome : l.querySelector('[data-campo=n]').value.trim();
    const q = num(l.querySelector('[data-campo=q]').value);
    const p = num(l.querySelector('[data-campo=p]').value);
    if (!n || q <= 0) return;
    r.push({ pid: pr ? pid : '', n: n.slice(0, 80), q, p });
  });
  return r;
}
function atualizarTotais() {
  const itens = lerItens();
  const taxa = $('ped-retirada').checked ? 0 : num($('ped-taxa').value);
  const t = totalPedido({ itens, taxa, desconto: num($('ped-desconto').value) });
  $('ped-total').textContent = brl(t);
}
function opcoesFaixa(dia, sel, ignorarId) {
  const cont = ocupacaoLocal(dia);
  if (ignorarId) { const p = pega('pedidos', ignorarId); if (p && p.data === dia && p.faixa) cont[p.faixa] = Math.max(0, (cont[p.faixa] || 1) - 1); }
  const lim = cfgNum('limite', 0);
  const fx = faixas();
  const todas = sel && !fx.includes(sel) ? [...fx, sel] : fx;
  return todas.map((f) => {
    const c = cont[f] || 0;
    const det = lim ? ` (${c} de ${lim})` : (c ? ` (${c})` : '');
    return `<option value="${esc(f)}"${f === sel ? ' selected' : ''}>${esc(f + det)}</option>`;
  }).join('');
}
export function formPedido(p) {
  const novo = !p;
  const cfg = config();
  p = p || { origem: 'whatsapp', status: 'novo', data: estado.dia >= hoje() ? estado.dia : hoje(), faixa: faixas()[0], itens: [{ q: 1 }], pagamento: 'pendente', formaPag: 'pix' };
  if (p.origem === 'site' && !p.conferido) {
    // Pedido da vitrine: os preços vêm do catálogo atual, nunca do que o navegador do cliente mandou.
    p = { ...p, itens: (p.itens || []).map((i) => { const pr = produtoPorId(i.pid); return pr ? { ...i, n: pr.nome, p: pr.preco || 0 } : i; }) };
  }
  const bairros = (cfg.bairros || []).map((b) => [b.n, `${b.n} (${brl(b.t)})`]);
  const temBairro = p.bairro && !bairros.some((b) => b[0] === p.bairro);
  const clientesDl = lista('clientes').slice(0, 500).map((c) => `<option value="${esc(c.telefone || '')}">${esc(c.nome)}</option>`).join('');
  const html = `
    ${p.origem === 'site' && !p.conferido ? '<div class="dica">Pedido feito pela vitrine. Os preços foram atualizados pelo catálogo. Confira os itens, a taxa e o pagamento e toque em Salvar.</div>' : ''}
    <label>Por onde chegou</label>
    <div class="fichas" id="ped-origem">${ORIGENS.filter(([k]) => k !== 'site' || p.origem === 'site').map(([k, r]) => `<button type="button" class="${k === p.origem ? 'ativa' : ''}" data-origem="${k}">${esc(r)}</button>`).join('')}</div>
    ${novo ? `<label class="check"><input type="checkbox" id="ped-balcao"> <span>Venda no balcão: o cliente leva na hora</span></label>` : ''}

    <h3 class="secao">Quem compra</h3>
    <div class="grade2">
      <div><label for="ped-ctel">Telefone</label><input id="ped-ctel" type="tel" inputmode="tel" maxlength="20" list="dl-clientes" value="${esc(p.compradorTel || '')}"></div>
      <div><label for="ped-cnome">Nome</label><input id="ped-cnome" maxlength="80" value="${esc(p.compradorNome || '')}"></div>
    </div>
    <datalist id="dl-clientes">${clientesDl}</datalist>

    <div id="bloco-entrega">
    <h3 class="secao">Quem recebe</h3>
    <div class="grade2">
      <div><label for="ped-dnome">Nome</label><input id="ped-dnome" maxlength="80" value="${esc(p.destNome || '')}"></div>
      <div><label for="ped-dtel">Telefone</label><input id="ped-dtel" type="tel" inputmode="tel" maxlength="20" value="${esc(p.destTel || '')}"></div>
    </div>
    <label class="check"><input type="checkbox" id="ped-retirada" ${p.retirada ? 'checked' : ''}> <span>Retira na loja</span></label>
    <div id="bloco-endereco" ${p.retirada ? 'hidden' : ''}>
      <div class="grade2">
        <div><label for="ped-bairro">Bairro</label><select id="ped-bairro">${opcoes(temBairro ? [...bairros, [p.bairro, p.bairro]] : bairros, p.bairro || '', 'Escolha')}</select></div>
        <div><label for="ped-taxa">Taxa de entrega</label><input id="ped-taxa" inputmode="decimal" value="${esc(p.taxa !== undefined ? fmtValor(p.taxa) : '')}"></div>
      </div>
      <label for="ped-end">Endereço</label><input id="ped-end" maxlength="200" autocomplete="off" value="${esc(p.endereco || '')}">
      <label for="ped-ref">Ponto de referência</label><input id="ped-ref" maxlength="200" value="${esc(p.referencia || '')}">
    </div>
    <div class="grade2">
      <div><label for="ped-data">Data</label><input id="ped-data" type="date" value="${esc(p.data)}"></div>
      <div><label for="ped-faixa">Horário</label><select id="ped-faixa">${opcoesFaixa(p.data, p.faixa, p.id)}</select></div>
    </div>
    <label class="check"><input type="checkbox" id="ped-urg" ${p.urgente ? 'checked' : ''}> <span>Funeral ou urgente: vai para o topo da fila</span></label>
    <div id="bloco-velorio" ${p.urgente ? '' : 'hidden'}>
      <div class="grade2">
        <div><label for="ped-vlocal">Local do velório</label><input id="ped-vlocal" maxlength="150" value="${esc(p.velorioLocal || '')}"></div>
        <div><label for="ped-vhora">Horário do velório</label><input id="ped-vhora" type="time" value="${esc(p.velorioHora || '')}"></div>
      </div>
    </div>
    </div>

    <h3 class="secao">Itens</h3>
    <div id="ped-itens">${(p.itens && p.itens.length ? p.itens : [{ q: 1 }]).map((i, idx) => linhaItem(i, idx)).join('')}</div>
    <div class="linha-btn"><button type="button" class="btn sec peq" id="ped-mais">Mais um item</button></div>

    <div id="bloco-cartao">
    <h3 class="secao">Cartão</h3>
    <label for="ped-cartao">Mensagem do cartão</label><textarea id="ped-cartao" maxlength="400">${esc(p.cartao || '')}</textarea>
    <label class="check"><input type="checkbox" id="ped-anon" ${p.anonimo ? 'checked' : ''}> <span>Anônimo</span></label>
    <h3 class="secao">Data para lembrar no ano que vem</h3>
    <div class="grade2">
      <div><label for="ped-motivo">Motivo</label><select id="ped-motivo">${opcoes(MOTIVOS_DATA, p.motivoData || '', 'Nenhum')}</select></div>
      <div><label for="ped-md">Dia</label><input id="ped-md" type="date" value="${esc(p.dataEspecial ? hoje().slice(0, 4) + '-' + p.dataEspecial : '')}"></div>
    </div>
    </div>

    <h3 class="secao">Pagamento</h3>
    <div class="grade2">
      <div><label for="ped-pag">Situação</label><select id="ped-pag">${opcoes(PAGAMENTOS, p.pagamento || 'pendente')}</select></div>
      <div><label for="ped-forma">Forma</label><select id="ped-forma">${opcoes(FORMAS, p.formaPag || 'pix')}</select></div>
    </div>
    <label for="ped-desconto">Desconto</label><input id="ped-desconto" inputmode="decimal" value="${esc(p.desconto ? fmtValor(p.desconto) : '')}">
    <label for="ped-obs">Observações para a montagem e a entrega</label><textarea id="ped-obs" maxlength="500">${esc(p.obs || '')}</textarea>
    ${!novo ? `<label for="ped-status">Andamento</label><select id="ped-status">${opcoes(Object.entries(STATUS), p.status)}</select>` : ''}
    <div class="totais"><div><span>Total</span><span class="grande" id="ped-total">${esc(brl(totalPedido(p)))}</span></div></div>
  `;
  const botoes = [{ rot: 'Salvar', fn: () => salvarPedido(p, novo) }];
  if (!novo && p.status !== 'cancelado') botoes.unshift({ rot: 'Cancelar pedido', cls: 'sec', fn: () => cancelarPedido(p.id) });
  abrirJanela(novo ? 'Novo pedido' : `Pedido ${codigoPedido(p.id)}`, html, botoes);
  let contador = (p.itens || []).length || 1;
  const corpo = $('janela-corpo');
  corpo.addEventListener('click', (ev) => {
    const o = ev.target.closest('[data-origem]');
    if (o) { corpo.querySelectorAll('[data-origem]').forEach((x) => x.classList.toggle('ativa', x === o)); return; }
    const t = ev.target.closest('[data-tirar]');
    if (t) { t.closest('[data-linha]').remove(); atualizarTotais(); return; }
    if (ev.target.id === 'ped-mais') { $('ped-itens').insertAdjacentHTML('beforeend', linhaItem({ q: 1 }, contador++)); }
  });
  corpo.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.matches('[data-campo=pid]')) {
      const l = t.closest('[data-linha]');
      const pr = produtoPorId(t.value);
      l.querySelector('[data-campo=n]').style.display = pr ? 'none' : '';
      if (pr) l.querySelector('[data-campo=p]').value = fmtValor(pr.preco || 0);
    }
    if (t.id === 'ped-bairro') { const b = (config().bairros || []).find((x) => x.n === t.value); if (b) $('ped-taxa').value = fmtValor(b.t); }
    if (t.id === 'ped-retirada') $('bloco-endereco').hidden = t.checked;
    if (t.id === 'ped-urg') $('bloco-velorio').hidden = !t.checked;
    if (t.id === 'ped-data') $('ped-faixa').innerHTML = opcoesFaixa(t.value, $('ped-faixa').value, p.id);
    if (t.id === 'ped-balcao') {
      $('bloco-entrega').hidden = t.checked;
      $('bloco-cartao').hidden = t.checked;
      if (t.checked) { $('ped-pag').value = 'pago'; corpo.querySelectorAll('[data-origem]').forEach((x) => x.classList.toggle('ativa', x.dataset.origem === 'balcao')); }
    }
    if (t.id === 'ped-ctel') {
      const c = lista('clientes').find((x) => soDigitos(x.telefone) && soDigitos(x.telefone) === soDigitos(t.value));
      if (c && !$('ped-cnome').value) $('ped-cnome').value = c.nome;
    }
    atualizarTotais();
  });
  corpo.addEventListener('input', (ev) => { if (ev.target.matches('[data-campo=q],[data-campo=p],#ped-taxa,#ped-desconto')) atualizarTotais(); });
}
function lerPedidoDoForm(p, novo) {
  const balcao = novo && $('ped-balcao') && $('ped-balcao').checked;
  const origemBtn = document.querySelector('#ped-origem .ativa');
  const itens = lerItens();
  const retirada = balcao || $('ped-retirada').checked;
  const md = $('ped-md').value;
  const motivo = $('ped-motivo').value;
  const d = {
    ...(novo ? {} : semId(p)),
    origem: origemBtn ? origemBtn.dataset.origem : (p.origem || 'balcao'),
    status: balcao ? 'entregue' : (novo ? 'novo' : $('ped-status').value),
    data: balcao ? hoje() : ($('ped-data').value || hoje()),
    faixa: balcao ? '' : $('ped-faixa').value,
    urgente: !balcao && $('ped-urg').checked,
    velorioLocal: $('ped-urg').checked ? $('ped-vlocal').value : '',
    velorioHora: $('ped-urg').checked ? $('ped-vhora').value : '',
    compradorNome: $('ped-cnome').value.trim() || (balcao ? 'Cliente do balcão' : ''),
    compradorTel: $('ped-ctel').value,
    destNome: balcao ? '' : $('ped-dnome').value,
    destTel: balcao ? '' : $('ped-dtel').value,
    retirada,
    bairro: retirada ? '' : $('ped-bairro').value,
    endereco: retirada ? '' : $('ped-end').value,
    referencia: retirada ? '' : $('ped-ref').value,
    taxa: retirada ? 0 : num($('ped-taxa').value),
    cartao: balcao ? '' : $('ped-cartao').value,
    anonimo: !balcao && $('ped-anon').checked,
    itens,
    desconto: num($('ped-desconto').value),
    pagamento: $('ped-pag').value,
    formaPag: $('ped-forma').value,
    obs: $('ped-obs').value,
    dataEspecial: motivo && md ? md.slice(5) : '',
    motivoData: motivo && md ? motivo : '',
    conferido: true,
    criadoEm: p.criadoEm || Date.now(),
    atualizadoEm: Date.now(),
  };
  if (balcao) { d.entregueEm = Date.now(); d.recebidoPor = d.compradorNome; }
  d.total = totalPedido(d);
  return d;
}
async function salvarPedido(p, novo) {
  const d = lerPedidoDoForm(p, novo);
  if (!d.compradorNome) { aviso('Digite o nome de quem compra.', true); return; }
  if (!d.itens.length) { aviso('Coloque pelo menos um item.', true); return; }
  if (!d.retirada && !d.endereco) { aviso('Digite o endereço da entrega ou marque Retira na loja.', true); return; }
  const id = novo ? novoId('pedidos') : p.id;
  const ops = [];
  // Cliente: guarda quem compra e a data especial do destinatário desde o primeiro pedido.
  const tel = soDigitos(d.compradorTel);
  if (tel.length >= 8) {
    const cid = tel.slice(-11);
    const c = pega('clientes', cid);
    const datas = c && Array.isArray(c.datas) ? [...c.datas] : [];
    if (d.dataEspecial && !datas.some((x) => x.d === d.dataEspecial && normalizar(x.p) === normalizar(d.destNome))) {
      datas.push({ d: d.dataEspecial, m: d.motivoData, p: d.destNome || '' });
    }
    const contaPedido = novo || !p.clienteId ? 1 : 0;
    ops.push({ col: 'clientes', id: cid, dados: {
      nome: c ? (c.nome || d.compradorNome) : d.compradorNome, telefone: d.compradorTel, datas: datas.slice(-20),
      obs: c ? c.obs || '' : '', pedidos: (c ? c.pedidos || 0 : 0) + contaPedido,
      ultimo: !c || !c.ultimo || d.data > c.ultimo ? d.data : c.ultimo, criadoEm: c ? c.criadoEm || Date.now() : Date.now(),
    } });
    d.clienteId = cid;
  }
  // Baixa de estoque na venda de balcão, quando o produto tem receita.
  if (novo && d.status === 'entregue' && config().baixaAuto !== false) {
    const { flores } = floresDoPedido(d);
    if (flores.length) {
      const mapa = new Map(estado.dados.lotes);
      const mudados = new Set();
      for (const f of flores) for (const m of opsBaixa(f.flor, f.q, mapa).mudancas) mudados.add(m.id);
      for (const lid of mudados) ops.push({ col: 'lotes', id: lid, dados: mapa.get(lid) });
      d.baixaFeita = true;
    }
  }
  ops.unshift({ col: 'pedidos', id, dados: d });
  // Se o pedido já foi para o entregador, a entrega acompanha as mudanças de endereço e horário.
  const e = !novo ? entregaDo({ id }) : null;
  if (e && !['entregue'].includes(e.status)) ops.push({ col: 'entregas', id, dados: dadosEntrega({ ...d, id }, e.entregadorId, e) });
  try {
    await emLote(ops);
    estado.dados.pedidos.set(id, d);
    fecharJanela();
    aviso(novo ? `Pedido ${codigoPedido(id)} lançado.` : 'Pedido salvo.');
    await atualizarOcupacao([d.data, p.data]);
  } catch (er) { falhou(er); }
}
function cancelarPedido(id) {
  const p = pega('pedidos', id);
  if (!p) return;
  abrirJanela('Cancelar pedido', `
    <p>${esc(codigoPedido(id))} · ${esc(p.compradorNome)} · ${esc(resumoItens(p))}</p>
    <label for="can-motivo">Motivo</label><input id="can-motivo" maxlength="200">
    <p class="muted">O pedido continua no histórico como cancelado. Para apagar de vez, use o botão Apagar.</p>
  `, [
    { rot: 'Apagar', cls: 'perigo', fn: async () => {
      if (!window.confirm('Apagar este pedido de vez? Não dá para desfazer.')) return;
      try {
        const ops = [{ col: 'pedidos', id, apagar: true }];
        if (entregaDo({ id })) ops.push({ col: 'entregas', id, apagar: true });
        await emLote(ops);
        estado.dados.pedidos.delete(id);
        fecharJanela(); aviso('Pedido apagado.');
        await atualizarOcupacao([p.data]);
      } catch (e) { falhou(e); }
    } },
    { rot: 'Cancelar pedido', fn: async () => {
      try {
        const ops = [{ col: 'pedidos', id, dados: { ...semId(p), status: 'cancelado', motivoCancel: $('can-motivo').value, atualizadoEm: Date.now() } }];
        if (entregaDo({ id })) ops.push({ col: 'entregas', id, apagar: true });
        await emLote(ops);
        estado.dados.pedidos.set(id, { ...semId(p), status: 'cancelado' });
        fecharJanela(); aviso('Pedido cancelado.');
        await atualizarOcupacao([p.data]);
      } catch (e) { falhou(e); }
    } },
  ]);
}

// ---------- Flores: estoque ----------
function idadeLote(l) { return difDias(l.chegada || hoje(), hoje()); }
function situacaoLote(l) {
  const i = idadeLote(l);
  if (i <= cfgNum('diasFresco', 3)) return ['Fresco', 'ok'];
  if (i <= cfgNum('diasAlerta', 5)) return ['Vender logo', 'ouro'];
  return ['Passou do ponto', 'alerta'];
}
function lotesAtivos() {
  return lista('lotes').filter((l) => (l.quantidade || 0) > 0);
}
function nomesDeFlores() {
  const s = new Map();
  for (const l of lista('lotes')) s.set(normalizar(l.flor), l.flor);
  for (const p of lista('produtos')) for (const r of p.receita || []) if (r.f) s.set(normalizar(r.f), r.f);
  return [...s.values()].sort((a, b) => a.localeCompare(b));
}
function telaEstoque() {
  const lotes = lotesAtivos();
  const porFlor = new Map();
  for (const l of lotes) { const k = normalizar(l.flor); if (!porFlor.has(k)) porFlor.set(k, []); porFlor.get(k).push(l); }
  const vender = lotes.filter((l) => situacaoLote(l)[0] === 'Vender logo');
  const passou = lotes.filter((l) => situacaoLote(l)[0] === 'Passou do ponto');
  const valor = lotes.reduce((s, l) => s + (l.quantidade || 0) * (l.custo || 0), 0);
  let h = `<div class="barra"><h2 class="titulo">Estoque de flores</h2><button type="button" class="btn" data-acao="novo-lote">Chegada de flores</button></div>`;
  h += `<div class="cards">${card('Flores em estoque', String(porFlor.size))}${card('Vender logo', String(vender.length), 'lotes', vender.length ? 'ouro' : '')}${card('Passou do ponto', String(passou.length), 'lotes', passou.length ? 'alerta' : '')}${card('Valor parado', brl(valor), 'pelo custo')}</div>`;
  if (vender.length || passou.length) {
    const nomes = [...new Set([...vender, ...passou].map((l) => l.flor))];
    h += `<div class="dica">Flores para sair logo: <strong>${esc(nomes.join(', '))}</strong>. Um buquê do dia com essas flores transforma perda em venda.
      <div class="linha-btn" style="margin-top:8px"><button type="button" class="btn sec peq" data-acao="copiar-promo">Copiar texto de promoção</button></div></div>`;
  }
  if (!lotes.length) return h + vazio('Nenhuma flor em estoque. Toque em Chegada de flores para lançar a compra do atacado.');
  for (const [, ls] of [...porFlor.entries()].sort((a, b) => a[1][0].flor.localeCompare(b[1][0].flor))) {
    const total = ls.reduce((s, l) => s + (l.quantidade || 0), 0);
    ls.sort((a, b) => (a.chegada || '').localeCompare(b.chegada || ''));
    h += `<div class="item"><div class="cab"><span class="nome">${esc(ls[0].flor)}</span><strong>${esc(fmtNum(total))} ${esc(unidade(ls[0].unidade, total))}</strong></div>
      ${ls.map((l) => { const [rot, cls] = situacaoLote(l); const i = idadeLote(l); return `<div class="lote">
        <div>${tag(rot, cls)} ${esc(fmtNum(l.quantidade))} de ${esc(fmtNum(l.inicial || l.quantidade))} · chegou em ${esc(fmtData(l.chegada))}, há ${i} ${i === 1 ? 'dia' : 'dias'}${l.fornecedor ? ' · ' + esc(l.fornecedor) : ''}${l.custo ? ' · ' + esc(brl(l.custo)) + ' cada' : ''}</div>
        <div class="acoes"><button type="button" class="btn sec peq" data-acao="perda-lote" data-v="${esc(l.id)}">Registrar perda</button><button type="button" class="btn sec peq" data-acao="editar-lote" data-v="${esc(l.id)}">Ajustar</button></div></div>`; }).join('')}
    </div>`;
  }
  return h;
}
function formLote(l) {
  const novo = !l;
  l = l || { chegada: hoje(), unidade: 'haste' };
  const nomes = nomesDeFlores();
  abrirJanela(novo ? 'Chegada de flores' : 'Ajustar lote', `
    <label for="lt-flor">Flor</label><input id="lt-flor" maxlength="60" list="dl-flores" value="${esc(l.flor || '')}" placeholder="Rosa vermelha">
    <datalist id="dl-flores">${nomes.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="grade2">
      <div><label for="lt-qtd">${novo ? 'Quantidade' : 'Quantidade atual'}</label><input id="lt-qtd" type="number" inputmode="decimal" min="0" value="${esc(l.quantidade ?? '')}"></div>
      <div><label for="lt-un">Unidade</label><select id="lt-un">${opcoes(UNIDADES, l.unidade || 'haste')}</select></div>
      <div><label for="lt-custo">Custo de cada uma</label><input id="lt-custo" inputmode="decimal" value="${esc(l.custo !== undefined ? fmtValor(l.custo) : '')}"></div>
      <div><label for="lt-cheg">Chegada</label><input id="lt-cheg" type="date" value="${esc(l.chegada || hoje())}"></div>
    </div>
    <label for="lt-forn">Fornecedor</label><input id="lt-forn" maxlength="80" value="${esc(l.fornecedor || '')}">
  `, [
    ...(novo ? [] : [{ rot: 'Apagar', cls: 'sec', fn: async () => { if (!window.confirm('Apagar este lote?')) return; try { await apagar('lotes', l.id); fecharJanela(); } catch (e) { falhou(e); } } }]),
    { rot: 'Salvar', fn: async () => {
      const qtd = num($('lt-qtd').value);
      if (!$('lt-flor').value.trim() || qtd < 0) { aviso('Digite a flor e a quantidade.', true); return; }
      const dados = { flor: $('lt-flor').value, unidade: $('lt-un').value, quantidade: qtd, inicial: novo ? qtd : Math.max(l.inicial || 0, qtd), custo: num($('lt-custo').value), chegada: $('lt-cheg').value || hoje(), fornecedor: $('lt-forn').value, criadoEm: l.criadoEm || Date.now() };
      try { await salvar('lotes', novo ? novoId('lotes') : l.id, dados); fecharJanela(); aviso(novo ? 'Chegada registrada.' : 'Lote ajustado.'); } catch (e) { falhou(e); }
    } },
  ]);
}

// ---------- Flores: perdas ----------
function formPerda(florInicial) {
  const lotes = lotesAtivos();
  const flores = [...new Map(lotes.map((l) => [normalizar(l.flor), l.flor])).values()].sort((a, b) => a.localeCompare(b));
  let flor = florInicial || '';
  let motivo = 'Murchou';
  abrirJanela('Registrar perda', `
    <label>Flor</label>
    <div class="fichas" id="pd-flores">${flores.map((f) => `<button type="button" class="${normalizar(f) === normalizar(flor) ? 'ativa' : ''}" data-flor="${esc(f)}">${esc(f)}</button>`).join('') || '<span class="muted">Nenhuma flor em estoque. Escreva o nome abaixo.</span>'}</div>
    <input id="pd-outra" maxlength="60" placeholder="Outra flor" value="${esc(flores.some((f) => normalizar(f) === normalizar(flor)) ? '' : flor)}" aria-label="Outra flor">
    <label for="pd-qtd">Quantidade</label>
    <div class="fichas" id="pd-rapido">${[1, 3, 5, 10, 20].map((n) => `<button type="button" data-q="${n}">${n}</button>`).join('')}</div>
    <input id="pd-qtd" type="number" inputmode="decimal" min="0" value="1">
    <label>Motivo</label>
    <div class="fichas" id="pd-motivos">${MOTIVOS_PERDA.map((m) => `<button type="button" class="${m === motivo ? 'ativa' : ''}" data-motivo="${esc(m)}">${esc(m)}</button>`).join('')}</div>
    <label for="pd-obs">Observação</label><input id="pd-obs" maxlength="200">
  `, [{ rot: 'Registrar', fn: async () => {
    const f = $('pd-outra').value.trim() || flor;
    const q = num($('pd-qtd').value);
    if (!f || q <= 0) { aviso('Escolha a flor e a quantidade.', true); return; }
    const mapa = new Map(estado.dados.lotes);
    const plano = opsBaixa(f, q, mapa);
    const lote = lotes.find((l) => normalizar(l.flor) === normalizar(f));
    const ops = plano.mudancas.map((m) => ({ col: 'lotes', id: m.id, dados: mapa.get(m.id) }));
    ops.push({ col: 'perdas', id: novoId('perdas'), dados: { flor: f, quantidade: q, unidade: lote ? lote.unidade : 'haste', motivo, dia: hoje(), custo: plano.custo, obs: $('pd-obs').value, criadoEm: Date.now() } });
    try { await emLote(ops); fecharJanela(); aviso('Perda registrada.'); } catch (e) { falhou(e); }
  } }]);
  const corpo = $('janela-corpo');
  corpo.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-flor]');
    if (b) { flor = b.dataset.flor; $('pd-outra').value = ''; corpo.querySelectorAll('[data-flor]').forEach((x) => x.classList.toggle('ativa', x === b)); }
    const q = ev.target.closest('[data-q]');
    if (q) $('pd-qtd').value = q.dataset.q;
    const m = ev.target.closest('[data-motivo]');
    if (m) { motivo = m.dataset.motivo; corpo.querySelectorAll('[data-motivo]').forEach((x) => x.classList.toggle('ativa', x === m)); }
  });
}
function perdasNoPeriodo(ini, fim) {
  return lista('perdas').filter((p) => p.dia >= ini && p.dia <= fim);
}
function telaPerdas() {
  const ps = perdasNoPeriodo(estado.perIni, estado.perFim);
  const total = ps.reduce((s, p) => s + (p.custo || 0), 0);
  const qtd = ps.reduce((s, p) => s + (p.quantidade || 0), 0);
  const porFlor = new Map();
  const porMotivo = new Map();
  for (const p of ps) {
    const k = normalizar(p.flor);
    const a = porFlor.get(k) || { flor: p.flor, q: 0, v: 0 }; a.q += p.quantidade || 0; a.v += p.custo || 0; porFlor.set(k, a);
    const b = porMotivo.get(p.motivo || 'Outro') || { q: 0, v: 0 }; b.q += p.quantidade || 0; b.v += p.custo || 0; porMotivo.set(p.motivo || 'Outro', b);
  }
  const compras = lista('lotes').filter((l) => l.chegada >= estado.perIni && l.chegada <= estado.perFim).reduce((s, l) => s + (l.inicial || 0) * (l.custo || 0), 0);
  const flores = [...porFlor.values()].sort((a, b) => b.v - a.v || b.q - a.q);
  let h = `<div class="barra"><h2 class="titulo">Perdas</h2><button type="button" class="btn rosa" data-acao="nova-perda">Registrar perda</button></div>`;
  h += periodo();
  h += `<div class="cards tres">${card('Perdido', brl(total), 'pelo custo', total ? 'alerta' : '')}${card('Quantidade', fmtNum(qtd))}${card('Sobre as compras', compras ? fmtNum((total / compras) * 100) + '%' : 'sem compras', 'no período')}</div>`;
  if (!ps.length) return h + vazio('Nenhuma perda registrada no período. Registrar a perda em 3 toques mostra quanto dinheiro vai para o lixo.');
  h += `<h3 class="secao">Por flor</h3><table class="tab"><thead><tr><th>Flor</th><th class="num">Quantidade</th><th class="num">Valor</th></tr></thead><tbody>
    ${flores.map((f) => `<tr><td>${esc(f.flor)}</td><td class="num">${esc(fmtNum(f.q))}</td><td class="num">${esc(brl(f.v))}</td></tr>`).join('')}</tbody></table>`;
  h += `<h3 class="secao">Por motivo</h3><table class="tab"><thead><tr><th>Motivo</th><th class="num">Quantidade</th><th class="num">Valor</th></tr></thead><tbody>
    ${[...porMotivo.entries()].sort((a, b) => b[1].v - a[1].v).map(([m, v]) => `<tr><td>${esc(m)}</td><td class="num">${esc(fmtNum(v.q))}</td><td class="num">${esc(brl(v.v))}</td></tr>`).join('')}</tbody></table>`;
  h += `<h3 class="secao">Registros</h3>` + ps.sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0)).slice(0, 60).map((p) => `<div class="item"><div class="cab"><span><strong>${esc(fmtNum(p.quantidade))} ${esc(p.flor)}</strong> · ${esc(p.motivo || '')}</span><span class="muted">${esc(fmtData(p.dia))} · ${esc(brl(p.custo))}</span></div>${p.obs ? `<div class="muted">${esc(p.obs)}</div>` : ''}<div class="acoes"><button type="button" class="btn sec peq" data-acao="apagar-perda" data-v="${esc(p.id)}">Apagar registro</button></div></div>`).join('');
  return h;
}
function periodo() {
  return `<div class="grade2" style="margin-bottom:12px"><div><label for="per-ini">De</label><input type="date" id="per-ini" value="${esc(estado.perIni)}"></div><div><label for="per-fim">Até</label><input type="date" id="per-fim" value="${esc(estado.perFim)}"></div></div>`;
}

// ---------- Flores: lista de compras ----------
export function calcularCompras(pedidos, produtos, lotes, ini, fim, diasAlerta, dia = hoje()) {
  const precisa = new Map();
  let semReceita = 0;
  for (const p of pedidos) {
    if (p.data < ini || p.data > fim || !['novo', 'montagem'].includes(p.status) || p.baixaFeita) continue;
    const r = floresDoPedido(p, produtos);
    semReceita += r.semReceita;
    for (const f of r.flores) {
      const k = normalizar(f.flor);
      const a = precisa.get(k) || { flor: f.flor, q: 0 }; a.q += f.q; precisa.set(k, a);
    }
  }
  const tem = new Map();
  for (const l of lotes) {
    if ((l.quantidade || 0) <= 0 || difDias(l.chegada || dia, dia) > diasAlerta) continue;
    const k = normalizar(l.flor);
    tem.set(k, (tem.get(k) || 0) + l.quantidade);
  }
  const linhas = [...precisa.entries()].map(([k, v]) => ({ flor: v.flor, precisa: v.q, tem: tem.get(k) || 0, comprar: Math.max(0, v.q - (tem.get(k) || 0)) }))
    .sort((a, b) => b.comprar - a.comprar || a.flor.localeCompare(b.flor));
  return { linhas, semReceita };
}
function telaCompras() {
  const r = calcularCompras(lista('pedidos'), estado.dados.produtos, lotesAtivos(), estado.compIni, estado.compFim, cfgNum('diasAlerta', 5));
  const comprar = r.linhas.filter((l) => l.comprar > 0);
  let h = `<div class="barra"><h2 class="titulo">Lista de compras</h2>${comprar.length ? '<button type="button" class="btn" data-acao="copiar-compras">Copiar lista</button>' : ''}</div>`;
  h += `<div class="grade2" style="margin-bottom:12px"><div><label for="comp-ini">Pedidos de</label><input type="date" id="comp-ini" value="${esc(estado.compIni)}"></div><div><label for="comp-fim">Até</label><input type="date" id="comp-fim" value="${esc(estado.compFim)}"></div></div>`;
  h += `<div class="muted" style="margin-bottom:10px">Soma as flores das receitas dos pedidos agendados que ainda não foram montados e desconta o estoque que ainda está bom para usar.</div>`;
  if (r.semReceita) h += `<div class="dica">${r.semReceita === 1 ? '1 item de pedido não tem receita' : r.semReceita + ' itens de pedidos não têm receita'} no catálogo e não entraram na conta. Cadastre a receita em Ajustes, Catálogo.</div>`;
  if (!r.linhas.length) return h + vazio('Nenhum pedido agendado com receita neste período.');
  h += `<table class="tab"><thead><tr><th>Flor</th><th class="num">Precisa</th><th class="num">Tem</th><th class="num">Comprar</th></tr></thead><tbody>
    ${r.linhas.map((l) => `<tr><td>${esc(l.flor)}</td><td class="num">${esc(fmtNum(l.precisa))}</td><td class="num">${esc(fmtNum(l.tem))}</td><td class="num"><strong>${esc(fmtNum(l.comprar))}</strong></td></tr>`).join('')}</tbody></table>`;
  return h;
}

// ---------- Clientes ----------
function telaClientes() {
  const busca = normalizar(estado.buscaCli);
  const cs = lista('clientes').filter((c) => !busca || normalizar(c.nome).includes(busca) || soDigitos(c.telefone).includes(soDigitos(busca) || '§'))
    .sort((a, b) => (b.ultimo || '').localeCompare(a.ultimo || ''));
  const total = estado.dados.clientes.size;
  const datas = lista('clientes').reduce((s, c) => s + (c.datas || []).length, 0);
  let h = `<div class="cards tres">${card('Clientes', String(total))}${card('Datas guardadas', String(datas), 'para lembrar', 'rosa')}${card('Voltaram', String(lista('clientes').filter((c) => (c.pedidos || 0) > 1).length), 'mais de 1 pedido')}</div>`;
  h += `<div class="barra"><input id="busca-cli" type="search" placeholder="Buscar por nome ou telefone" value="${esc(estado.buscaCli)}" aria-label="Buscar cliente" style="flex:1"><button type="button" class="btn" data-acao="novo-cliente">Novo cliente</button></div>`;
  if (!cs.length) return h + vazio(total ? 'Nenhum cliente encontrado.' : 'Os clientes entram aqui sozinhos a cada pedido com telefone.');
  return h + cs.slice(0, 200).map((c) => `<div class="item"><div class="cab"><span class="nome">${esc(c.nome)}</span><span class="muted">${esc(c.pedidos || 0)} ${(c.pedidos || 0) === 1 ? 'pedido' : 'pedidos'}${c.ultimo ? ' · último em ' + esc(fmtData(c.ultimo)) : ''}</span></div>
    <div class="linha muted">${esc(c.telefone || '')}${(c.datas || []).length ? ' · ' + esc((c.datas || []).map((d) => `${d.m || 'Data'} ${d.p ? 'de ' + d.p : ''} em ${fmtMD(d.d)}`).join('; ')) : ''}</div>
    <div class="acoes"><button type="button" class="btn sec peq" data-acao="ver-cliente" data-v="${esc(c.id)}">Abrir</button>${c.telefone ? `<a class="btn sec peq" href="${esc(linkWhats(c.telefone, `Oi, ${c.nome.split(' ')[0]}!`))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></div>`).join('');
}
function formCliente(c) {
  const novo = !c;
  c = c || { datas: [] };
  const historico = c.id ? lista('pedidos').filter((p) => p.clienteId === c.id).sort((a, b) => b.data.localeCompare(a.data)) : [];
  let contador = (c.datas || []).length;
  const linhaData = (d, i) => `<div class="linha-item" data-ldata="${i}" style="grid-template-columns:1fr 1fr 44px">
    <select data-c="m" aria-label="Motivo">${opcoes(MOTIVOS_DATA, d.m || 'Aniversário')}</select>
    <input data-c="d" type="date" value="${esc(d.d ? hoje().slice(0, 4) + '-' + d.d : '')}" aria-label="Dia">
    <button type="button" class="btn sec" data-tirar-data="${i}" aria-label="Tirar data">&times;</button>
    <input data-c="p" maxlength="80" placeholder="De quem" value="${esc(d.p || '')}" aria-label="De quem" style="grid-column:1 / -1"></div>`;
  abrirJanela(novo ? 'Novo cliente' : c.nome, `
    <div class="grade2">
      <div><label for="cl-nome">Nome</label><input id="cl-nome" maxlength="80" value="${esc(c.nome || '')}"></div>
      <div><label for="cl-tel">Telefone</label><input id="cl-tel" type="tel" inputmode="tel" maxlength="20" value="${esc(c.telefone || '')}" ${novo ? '' : 'readonly'}></div>
    </div>
    <label for="cl-obs">Observações</label><textarea id="cl-obs" maxlength="300">${esc(c.obs || '')}</textarea>
    <h3 class="secao">Datas para lembrar</h3>
    <div id="cl-datas">${(c.datas || []).map(linhaData).join('')}</div>
    <div class="linha-btn"><button type="button" class="btn sec peq" id="cl-mais">Mais uma data</button></div>
    ${historico.length ? `<h3 class="secao">Pedidos</h3><table class="tab"><tbody>${historico.slice(0, 30).map((p) => `<tr><td>${esc(fmtData(p.data))}</td><td>${esc(resumoItens(p))}${p.destNome ? ' para ' + esc(p.destNome) : ''}</td><td class="num">${esc(brl(totalPedido(p)))}</td></tr>`).join('')}</tbody></table>` : ''}
  `, [
    ...(novo ? [] : [{ rot: 'Apagar', cls: 'sec', fn: async () => { if (!window.confirm('Apagar este cliente? Os pedidos continuam no histórico.')) return; try { await apagar('clientes', c.id); fecharJanela(); } catch (e) { falhou(e); } } }]),
    { rot: 'Salvar', fn: async () => {
      const nome = $('cl-nome').value.trim();
      const tel = soDigitos($('cl-tel').value);
      if (!nome) { aviso('Digite o nome.', true); return; }
      const datas = [];
      document.querySelectorAll('#cl-datas [data-ldata]').forEach((l) => {
        const d = l.querySelector('[data-c=d]').value;
        if (d) datas.push({ d: d.slice(5), m: l.querySelector('[data-c=m]').value, p: l.querySelector('[data-c=p]').value.trim().slice(0, 80) });
      });
      const id = c.id || (tel.length >= 8 ? tel.slice(-11) : novoId('clientes'));
      try {
        await salvar('clientes', id, { ...(novo ? {} : semId(c)), nome, telefone: $('cl-tel').value, obs: $('cl-obs').value, datas, pedidos: c.pedidos || 0, criadoEm: c.criadoEm || Date.now() });
        fecharJanela(); aviso('Cliente salvo.');
      } catch (e) { falhou(e); }
    } },
  ]);
  $('janela-corpo').addEventListener('click', (ev) => {
    if (ev.target.id === 'cl-mais') $('cl-datas').insertAdjacentHTML('beforeend', linhaData({}, contador++));
    const t = ev.target.closest('[data-tirar-data]');
    if (t) t.closest('[data-ldata]').remove();
  });
}
// Próxima vez que um dia e mês (MM-DD) acontece, a partir de hoje.
export function proximaOcorrencia(md, dia = hoje()) {
  const ano = Number(dia.slice(0, 4));
  let d = `${ano}-${md}`;
  if (md === '02-29' && !(ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0))) d = `${ano}-02-28`;
  if (d < dia) d = `${ano + 1}-${md === '02-29' ? '02-28' : md}`;
  return d;
}
function telaDatas() {
  const nome = config().nomeLoja || 'a floricultura';
  const ate = addDias(hoje(), 30);
  const proximas = [];
  for (const c of lista('clientes')) for (const d of c.datas || []) {
    if (!d.d) continue;
    const quando = proximaOcorrencia(d.d);
    if (quando <= ate) proximas.push({ c, d, quando });
  }
  proximas.sort((a, b) => a.quando.localeCompare(b.quando));
  // Quem comprou nesta época do ano passado e ainda não voltou.
  const iniAnt = addDias(hoje(), -365);
  const fimAnt = addDias(hoje(), -335);
  const voltar = new Map();
  for (const p of lista('pedidos')) {
    if (p.data < iniAnt || p.data > fimAnt || !p.clienteId || p.status === 'cancelado') continue;
    const c = pega('clientes', p.clienteId);
    if (!c || (c.ultimo && c.ultimo > fimAnt)) continue;
    if (!voltar.has(c.id)) voltar.set(c.id, { c, p });
  }
  let h = `<div class="cards tres">${card('Datas nos próximos 30 dias', String(proximas.length), '', 'rosa')}${card('Compraram nesta época', String(voltar.size), 'no ano passado')}</div>`;
  h += `<h3 class="secao">Datas que estão chegando</h3>`;
  h += proximas.length ? proximas.map(({ c, d, quando }) => {
    const msg = `Oi, ${c.nome.split(' ')[0]}! Aqui é da ${nome}. Dia ${fmtMD(d.d)} é ${(d.m || 'uma data especial').toLowerCase()}${d.p ? ' de ' + d.p : ''}. Quer que a gente prepare as flores?`;
    return `<div class="item"><div class="cab"><span class="hora">${esc(fmtMD(d.d))}</span><span class="muted">em ${difDias(hoje(), quando)} ${difDias(hoje(), quando) === 1 ? 'dia' : 'dias'}</span></div>
      <div class="linha"><strong>${esc(d.m || 'Data')}</strong>${d.p ? ' de ' + esc(d.p) : ''} · cliente ${esc(c.nome)}</div>
      <div class="acoes">${c.telefone ? `<a class="btn peq" href="${esc(linkWhats(c.telefone, msg))}" target="_blank" rel="noopener">Mandar lembrete</a>` : ''}<button type="button" class="btn sec peq" data-acao="ver-cliente" data-v="${esc(c.id)}">Abrir cliente</button></div></div>`;
  }).join('') : vazio('Nenhuma data nos próximos 30 dias. As datas entram pelo pedido, no campo Data para lembrar no ano que vem.');
  h += `<h3 class="secao">Compraram nesta época no ano passado e não voltaram</h3>`;
  h += voltar.size ? [...voltar.values()].map(({ c, p }) => {
    const msg = `Oi, ${c.nome.split(' ')[0]}! Aqui é da ${nome}. No ano passado, nesta época, você mandou flores com a gente. Quer que a gente prepare algo de novo?`;
    return `<div class="item"><div class="cab"><span class="nome">${esc(c.nome)}</span><span class="muted">${esc(fmtData(p.data))}</span></div><div class="linha muted">${esc(resumoItens(p))}${p.destNome ? ' para ' + esc(p.destNome) : ''}</div>
      <div class="acoes">${c.telefone ? `<a class="btn sec peq" href="${esc(linkWhats(c.telefone, msg))}" target="_blank" rel="noopener">Mandar mensagem</a>` : ''}</div></div>`;
  }).join('') : vazio('Ninguém nesta lista agora.');
  h += `<p class="muted">Mande lembretes só para quem já comprou e sempre com a opção de pedir para não receber mais.</p>`;
  return h;
}

// ---------- Resumo ----------
function telaResumoDia() {
  const dia = estado.dia;
  const ps = lista('pedidos').filter((p) => p.data === dia && p.status !== 'cancelado');
  const total = ps.reduce((s, p) => s + totalPedido(p), 0);
  const pagos = ps.filter((p) => p.pagamento === 'pago');
  const pend = ps.filter((p) => p.pagamento !== 'pago');
  const recebido = pagos.reduce((s, p) => s + totalPedido(p), 0);
  const perdas = lista('perdas').filter((p) => p.dia === dia).reduce((s, p) => s + (p.custo || 0), 0);
  const entregues = lista('entregas').filter((e) => e.data === dia && e.status === 'entregue');
  const comissao = entregues.reduce((s, e) => s + ((pega('equipe', e.entregadorId) || {}).comissao || 0), 0);
  const porForma = new Map();
  for (const p of pagos) porForma.set(p.formaPag || 'pix', (porForma.get(p.formaPag || 'pix') || 0) + totalPedido(p));
  let h = seletorDia('campo-dia', dia, 'dia');
  h += `<div class="cards" style="margin-top:12px">${card('Pedidos', String(ps.length), rotDia(dia))}${card('Vendido', brl(total))}${card('Recebido', brl(recebido), '', 'rosa')}${card('A receber', brl(total - recebido), pend.length + (pend.length === 1 ? ' pedido' : ' pedidos'), pend.length ? 'alerta' : '')}${card('Perdas', brl(perdas), 'pelo custo', perdas ? 'ouro' : '')}${card('Comissões', brl(comissao), entregues.length + (entregues.length === 1 ? ' entrega' : ' entregas'))}</div>`;
  h += `<h3 class="secao">Recebido por forma de pagamento</h3><table class="tab"><thead><tr><th>Forma</th><th class="num">Valor</th></tr></thead><tbody>
    ${FORMAS.map(([k, r]) => `<tr><td>${esc(r)}</td><td class="num">${esc(brl(porForma.get(k) || 0))}</td></tr>`).join('')}
    <tr class="total"><td>Total recebido</td><td class="num">${esc(brl(recebido))}</td></tr></tbody></table>`;
  h += `<div class="muted" style="margin:-4px 0 12px">Os valores são contados pela data do pedido.</div>`;
  if (pend.length) {
    h += `<h3 class="secao">Pagamentos pendentes</h3>` + pend.map((p) => `<div class="item"><div class="cab"><span><strong>${esc(p.compradorNome)}</strong> · ${esc(codigoPedido(p.id))}</span><strong>${esc(brl(totalPedido(p)))}</strong></div>
      <div class="acoes"><button type="button" class="btn peq" data-acao="pagar" data-v="${esc(p.id)}">Marcar pago</button>${p.compradorTel ? `<a class="btn sec peq" href="${esc(linkWhats(p.compradorTel, `Oi, ${p.compradorNome.split(' ')[0]}! Seu pedido ${codigoPedido(p.id)} ficou em ${brl(totalPedido(p))}.${config().pixChave ? ' Chave Pix: ' + config().pixChave : ''}`))}" target="_blank" rel="noopener">Cobrar pelo WhatsApp</a>` : ''}</div></div>`).join('');
  }
  return h;
}
function telaPeriodo() {
  const ini = estado.perIni; const fim = estado.perFim;
  const ps = lista('pedidos').filter((p) => p.data >= ini && p.data <= fim && p.status !== 'cancelado');
  const total = ps.reduce((s, p) => s + totalPedido(p), 0);
  const perdas = perdasNoPeriodo(ini, fim).reduce((s, p) => s + (p.custo || 0), 0);
  const compras = lista('lotes').filter((l) => l.chegada >= ini && l.chegada <= fim).reduce((s, l) => s + (l.inicial || 0) * (l.custo || 0), 0);
  const porOrigem = new Map();
  const porProduto = new Map();
  const porDia = new Map();
  for (const p of ps) {
    const o = porOrigem.get(p.origem) || { n: 0, v: 0 }; o.n++; o.v += totalPedido(p); porOrigem.set(p.origem, o);
    porDia.set(p.data, (porDia.get(p.data) || 0) + 1);
    for (const i of p.itens || []) { const a = porProduto.get(i.n) || { q: 0, v: 0 }; a.q += i.q || 0; a.v += (i.q || 0) * (i.p || 0); porProduto.set(i.n, a); }
  }
  let h = periodo();
  h += `<div class="cards">${card('Pedidos', String(ps.length))}${card('Vendido', brl(total))}${card('Ticket médio', brl(ps.length ? total / ps.length : 0))}${card('Compras de flores', brl(compras), '', 'ouro')}${card('Perdas', brl(perdas), compras ? fmtNum((perdas / compras) * 100) + '% das compras' : '', perdas ? 'alerta' : '')}${card('Funerais', String(ps.filter((p) => p.urgente).length))}</div>`;
  if (!ps.length) return h + vazio('Nenhum pedido no período.');
  h += `<h3 class="secao">Por onde os pedidos chegaram</h3><table class="tab"><thead><tr><th>Canal</th><th class="num">Pedidos</th><th class="num">Valor</th></tr></thead><tbody>
    ${[...porOrigem.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `<tr><td>${esc(ROT_ORIGEM[k] || k)}</td><td class="num">${v.n}</td><td class="num">${esc(brl(v.v))}</td></tr>`).join('')}</tbody></table>`;
  h += `<h3 class="secao">Mais vendidos</h3><table class="tab"><thead><tr><th>Item</th><th class="num">Quantidade</th><th class="num">Valor</th></tr></thead><tbody>
    ${[...porProduto.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 12).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${esc(fmtNum(v.q))}</td><td class="num">${esc(brl(v.v))}</td></tr>`).join('')}</tbody></table>`;
  h += `<h3 class="secao">Dias com mais pedidos</h3><table class="tab"><thead><tr><th>Dia</th><th class="num">Pedidos</th></tr></thead><tbody>
    ${[...porDia.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([d, n]) => `<tr><td>${esc(rotDia(d))}</td><td class="num">${n}</td></tr>`).join('')}</tbody></table>`;
  h += `<div class="muted">Use os dias de pico do ano passado para planejar compras e equipe das próximas datas fortes.</div>`;
  return h;
}
export function calcularComissoes(entregas, equipe, ini, fim) {
  const r = new Map();
  for (const e of entregas) {
    if (e.status !== 'entregue' || e.data < ini || e.data > fim) continue;
    const pessoa = equipe.get(e.entregadorId);
    const a = r.get(e.entregadorId) || { nome: pessoa ? pessoa.nome : 'Removido', n: 0, valor: 0 };
    a.n++; a.valor += pessoa ? pessoa.comissao || 0 : 0;
    r.set(e.entregadorId, a);
  }
  return [...r.values()].sort((a, b) => b.n - a.n);
}
function telaEntregadores() {
  const linhas = calcularComissoes(lista('entregas'), estado.dados.equipe, estado.perIni, estado.perFim);
  let h = periodo();
  if (!linhas.length) return h + vazio('Nenhuma entrega feita por entregador no período.');
  const total = linhas.reduce((s, l) => s + l.valor, 0);
  h += `<table class="tab"><thead><tr><th>Entregador</th><th class="num">Entregas</th><th class="num">Comissão</th></tr></thead><tbody>
    ${linhas.map((l) => `<tr><td>${esc(l.nome)}</td><td class="num">${l.n}</td><td class="num">${esc(brl(l.valor))}</td></tr>`).join('')}
    <tr class="total"><td>Total</td><td class="num">${linhas.reduce((s, l) => s + l.n, 0)}</td><td class="num">${esc(brl(total))}</td></tr></tbody></table>
    <div class="linha-btn"><button type="button" class="btn sec" data-acao="copiar-comissoes">Copiar fechamento</button></div>
    <p class="muted">A comissão é o valor por entrega cadastrado em Ajustes, Equipe. A relação de trabalho com o entregador é da loja.</p>`;
  return h;
}

// ---------- Ajustes: catálogo ----------
function telaCatalogo() {
  const ps = lista('produtos').sort((a, b) => CATEGORIAS.indexOf(a.categoria) - CATEGORIAS.indexOf(b.categoria) || a.nome.localeCompare(b.nome));
  let h = `<div class="barra"><h2 class="titulo">Catálogo</h2><button type="button" class="btn" data-acao="novo-produto">Novo produto</button></div>`;
  h += `<div class="muted" style="margin-bottom:10px">A receita (flores de cada produto) alimenta a lista de compras e a baixa do estoque. Os produtos marcados como Na vitrine aparecem para o cliente.</div>`;
  if (!ps.length) return h + vazio('Nenhum produto cadastrado.');
  let cat = null;
  for (const p of ps) {
    if (p.categoria !== cat) { cat = p.categoria; h += `<h3 class="secao">${esc(cat || 'Sem categoria')}</h3>`; }
    h += `<div class="item${p.ativo === false ? ' feito' : ''}"><div class="cab"><span class="nome">${esc(p.nome)}</span><strong>${esc(brl(p.preco))}</strong></div>
      <div class="linha muted">${(p.receita || []).length ? esc(p.receita.map((r) => `${fmtNum(r.q)} ${r.f}`).join(', ')) : 'Sem receita'}</div>
      <div>${p.online ? tag('Na vitrine', 'ok') : tag('Fora da vitrine')}${p.ativo === false ? tag('Inativo') : ''}</div>
      <div class="acoes"><button type="button" class="btn sec peq" data-acao="editar-produto" data-v="${esc(p.id)}">Editar</button></div></div>`;
  }
  return h;
}
function formProduto(p) {
  const novo = !p;
  p = p || { categoria: 'Buquês', receita: [], online: true, ativo: true };
  let contador = (p.receita || []).length;
  const nomes = nomesDeFlores();
  const linhaRec = (r, i) => `<div class="linha-item dois" data-lrec="${i}"><input data-r="f" maxlength="60" list="dl-flores-p" value="${esc(r.f || '')}" placeholder="Flor" aria-label="Flor"><input data-r="q" type="number" inputmode="decimal" min="0" value="${esc(r.q ?? '')}" placeholder="Qtd." aria-label="Quantidade"><button type="button" class="btn sec" data-tirar-rec="${i}" aria-label="Tirar flor">&times;</button></div>`;
  abrirJanela(novo ? 'Novo produto' : 'Editar produto', `
    <label for="pr-nome">Nome</label><input id="pr-nome" maxlength="80" value="${esc(p.nome || '')}">
    <div class="grade2">
      <div><label for="pr-cat">Categoria</label><select id="pr-cat">${opcoes(CATEGORIAS, p.categoria || 'Buquês')}</select></div>
      <div><label for="pr-preco">Preço</label><input id="pr-preco" inputmode="decimal" value="${esc(p.preco !== undefined ? fmtValor(p.preco) : '')}"></div>
    </div>
    <label for="pr-desc">Descrição para a vitrine</label><textarea id="pr-desc" maxlength="300">${esc(p.descricao || '')}</textarea>
    <h3 class="secao">Receita: flores usadas</h3>
    <datalist id="dl-flores-p">${nomes.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <div id="pr-rec">${(p.receita || []).map(linhaRec).join('')}</div>
    <div class="linha-btn"><button type="button" class="btn sec peq" id="pr-mais">Mais uma flor</button></div>
    <label class="check"><input type="checkbox" id="pr-online" ${p.online ? 'checked' : ''}> <span>Na vitrine (o cliente pode pedir pelo site)</span></label>
    <label class="check"><input type="checkbox" id="pr-ativo" ${p.ativo !== false ? 'checked' : ''}> <span>Ativo</span></label>
  `, [
    ...(novo ? [] : [{ rot: 'Apagar', cls: 'sec', fn: async () => { if (!window.confirm('Apagar este produto?')) return; try { await apagar('produtos', p.id); estado.dados.produtos.delete(p.id); fecharJanela(); await publicarVitrine(); } catch (e) { falhou(e); } } }]),
    { rot: 'Salvar', fn: async () => {
      const nome = $('pr-nome').value.trim();
      if (!nome) { aviso('Digite o nome do produto.', true); return; }
      const receita = [];
      document.querySelectorAll('#pr-rec [data-lrec]').forEach((l) => {
        const f = l.querySelector('[data-r=f]').value.trim().slice(0, 60);
        const q = num(l.querySelector('[data-r=q]').value);
        if (f && q > 0) receita.push({ f, q });
      });
      const id = novo ? novoId('produtos') : p.id;
      const dados = { nome, categoria: $('pr-cat').value, preco: num($('pr-preco').value), descricao: $('pr-desc').value, receita, online: $('pr-online').checked, ativo: $('pr-ativo').checked, criadoEm: p.criadoEm || Date.now() };
      try {
        const limpo = await salvar('produtos', id, dados);
        estado.dados.produtos.set(id, limpo);
        fecharJanela(); aviso('Produto salvo.');
        await publicarVitrine();
      } catch (e) { falhou(e); }
    } },
  ]);
  $('janela-corpo').addEventListener('click', (ev) => {
    if (ev.target.id === 'pr-mais') $('pr-rec').insertAdjacentHTML('beforeend', linhaRec({}, contador++));
    const t = ev.target.closest('[data-tirar-rec]');
    if (t) t.closest('[data-lrec]').remove();
  });
}

// ---------- Ajustes: vitrine e entrega ----------
export function criarEndereco(nome) {
  return normalizar(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}
function enderecoVitrine(slug) {
  return new URL('loja.html?l=' + encodeURIComponent(slug), location.href).href;
}
function telaVitrine() {
  const cfg = config();
  const fx = faixas();
  const bairros = cfg.bairros || [];
  let h = `<h2 class="secao" style="margin-top:0">Vitrine</h2>`;
  if (cfg.slug) {
    const url = enderecoVitrine(cfg.slug);
    h += `<div class="item"><div class="linha">Endereço da vitrine: <strong>${esc(url)}</strong></div>
      <div>${cfg.vitrineAtiva ? tag('Recebendo pedidos', 'ok') : tag('Fechada para pedidos', 'alerta')}</div>
      <div class="acoes"><button type="button" class="btn sec peq" data-acao="copiar-vitrine">Copiar link</button><a class="btn sec peq" href="loja.html?l=${esc(cfg.slug)}" target="_blank" rel="noopener">Abrir vitrine</a></div></div>`;
  } else {
    h += `<div class="dica">Escolha o endereço da vitrine. Ele vira o link que você coloca na bio do Instagram e manda pelo WhatsApp.</div>`;
  }
  h += `<label for="vt-slug">Endereço (só letras sem acento, números e hífen)</label>
    <div class="barra"><input id="vt-slug" maxlength="40" value="${esc(cfg.slug || criarEndereco(cfg.nomeLoja || ''))}" style="flex:1" autocapitalize="none"><button type="button" class="btn" data-acao="salvar-slug">${cfg.slug ? 'Trocar' : 'Criar vitrine'}</button></div>
    <label class="check"><input type="checkbox" id="vt-ativa" ${cfg.vitrineAtiva ? 'checked' : ''}> <span>Receber pedidos pela vitrine</span></label>
    <label for="vt-aviso">Aviso no alto da vitrine</label><input id="vt-aviso" maxlength="300" value="${esc(cfg.aviso || '')}" placeholder="Pedidos para o mesmo dia até as 15h">
    <div class="grade2">
      <div><label for="vt-pix">Chave Pix</label><input id="vt-pix" maxlength="100" value="${esc(cfg.pixChave || '')}"></div>
      <div><label for="vt-pixnome">Nome no Pix</label><input id="vt-pixnome" maxlength="80" value="${esc(cfg.pixNome || '')}"></div>
    </div>

    <h2 class="secao">Horários de entrega</h2>
    <div id="vt-faixas">${fx.map((f, i) => `<div class="linha-item dois" data-lfx="${i}" style="grid-template-columns:1fr 44px"><input data-fx value="${esc(f)}" maxlength="30" aria-label="Faixa de horário"><button type="button" class="btn sec" data-tirar-fx="${i}" aria-label="Tirar horário">&times;</button></div>`).join('')}</div>
    <div class="linha-btn"><button type="button" class="btn sec peq" data-acao="mais-faixa">Mais um horário</button></div>
    <div class="grade2">
      <div><label for="vt-lim">Limite de pedidos por horário (0 = sem limite)</label><input id="vt-lim" type="number" inputmode="numeric" min="0" max="500" value="${esc(cfg.limite ?? 8)}"></div>
      <div><label for="vt-hora">Pedido para o mesmo dia até</label><input id="vt-hora" type="time" value="${esc(cfg.horaLimite || '15:00')}"></div>
    </div>
    <label class="check"><input type="checkbox" id="vt-ret" ${cfg.retirada !== false ? 'checked' : ''}> <span>Aceitar retirada na loja</span></label>

    <h2 class="secao">Bairros e taxas</h2>
    <div id="vt-bairros">${bairros.map((b, i) => linhaBairro(b, i)).join('')}</div>
    <div class="linha-btn"><button type="button" class="btn sec peq" data-acao="mais-bairro">Mais um bairro</button></div>
    <div class="linha-btn" style="margin-top:16px"><button type="button" class="btn" data-acao="salvar-vitrine">Salvar vitrine e entrega</button></div>`;
  return h;
}
function linhaBairro(b, i) {
  return `<div class="linha-item dois" data-lbr="${i}"><input data-bn maxlength="60" value="${esc(b.n || '')}" placeholder="Bairro" aria-label="Bairro"><input data-bt inputmode="decimal" value="${esc(b.t !== undefined ? fmtValor(b.t) : '')}" placeholder="Taxa" aria-label="Taxa"><button type="button" class="btn sec" data-tirar-br="${i}" aria-label="Tirar bairro">&times;</button></div>`;
}
async function salvarVitrine() {
  const fx = [...document.querySelectorAll('#vt-faixas [data-fx]')].map((i) => i.value.trim().slice(0, 30)).filter(Boolean).slice(0, 12);
  const bairros = [];
  document.querySelectorAll('#vt-bairros [data-lbr]').forEach((l) => {
    const n = l.querySelector('[data-bn]').value.trim().slice(0, 60);
    if (n) bairros.push({ n, t: num(l.querySelector('[data-bt]').value) });
  });
  if (!fx.length) { aviso('Deixe pelo menos um horário de entrega.', true); return; }
  if (new Set(fx).size !== fx.length) { aviso('Há horários repetidos.', true); return; }
  if ($('vt-ativa').checked && !config().slug) { aviso('Crie o endereço da vitrine antes de abrir para pedidos.', true); return; }
  const mudouFaixas = JSON.stringify(fx) !== JSON.stringify(faixas());
  try {
    await salvarConfig({
      vitrineAtiva: $('vt-ativa').checked, aviso: $('vt-aviso').value, pixChave: $('vt-pix').value, pixNome: $('vt-pixnome').value,
      faixas: fx, limite: num($('vt-lim').value), horaLimite: $('vt-hora').value, retirada: $('vt-ret').checked, bairros: bairros.slice(0, 150),
    }, true);
    if (mudouFaixas) await atualizarOcupacao([...new Set(lista('pedidos').map((p) => p.data))]);
    aviso('Vitrine e entrega salvas.');
    render();
  } catch (e) { falhou(e); }
}
async function salvarEndereco() {
  const cfg = config();
  const slug = criarEndereco($('vt-slug').value);
  if (slug.length < 3) { aviso('O endereço precisa ter pelo menos 3 letras ou números.', true); return; }
  if (slug === cfg.slug) { aviso('Este já é o endereço da vitrine.'); return; }
  const antigo = cfg.slug;
  try {
    estado.dados.config.set('geral', { ...cfg, slug });
    await publicarVitrine();
  } catch (e) {
    estado.dados.config.set('geral', cfg);
    console.error(e);
    aviso('Este endereço já está em uso. Escolha outro.', true);
    return;
  }
  try {
    await salvarConfig({ slug }, false);
    if (antigo) {
      try {
        const oc = await getDocs(collection(db, 'vitrines', antigo, 'ocupacao'));
        const ops = []; oc.forEach((d) => ops.push({ ref: d.ref, apagar: true }));
        ops.push({ ref: doc(db, 'vitrines', antigo), apagar: true });
        await emLote(ops);
      } catch (e) { console.error(e); }
    }
    await atualizarOcupacao([...new Set(lista('pedidos').map((p) => p.data))]);
    aviso('Endereço da vitrine salvo.');
    render();
  } catch (e) { falhou(e); }
}

// ---------- Ajustes: equipe ----------
function telaEquipe() {
  const eq = lista('equipe').sort((a, b) => a.nome.localeCompare(b.nome));
  let h = `<div class="barra"><h2 class="titulo">Entregadores</h2><button type="button" class="btn" data-acao="novo-entregador">Cadastrar entregador</button></div>`;
  h += `<div class="dica">Como cadastrar: o entregador cria a conta dele neste mesmo endereço, toca em Sou entregador e manda o código para você. Ele vê só as entregas que você enviar para ele, com endereço e telefone de quem recebe.</div>`;
  if (!eq.length) return h + vazio('Nenhum entregador cadastrado.');
  return h + eq.map((e) => `<div class="item${e.ativo === false ? ' feito' : ''}"><div class="cab"><span class="nome">${esc(e.nome)}</span><span>${esc(brl(e.comissao || 0))} por entrega</span></div>
    <div class="linha muted">${esc(e.telefone || '')}</div><div>${e.ativo === false ? tag('Inativo') : tag('Ativo', 'ok')}</div>
    <div class="acoes"><button type="button" class="btn sec peq" data-acao="editar-entregador" data-v="${esc(e.id)}">Editar</button></div></div>`).join('');
}
function formEntregador(e) {
  const novo = !e;
  e = e || { ativo: true, comissao: cfgNum('comissaoPadrao', 0) };
  abrirJanela(novo ? 'Cadastrar entregador' : 'Editar entregador', `
    ${novo ? `<label for="eq-cod">Código do entregador</label><input id="eq-cod" maxlength="128" autocomplete="off" autocapitalize="none" spellcheck="false">` : ''}
    <label for="eq-nome">Nome</label><input id="eq-nome" maxlength="80" value="${esc(e.nome || '')}">
    <div class="grade2">
      <div><label for="eq-tel">Telefone</label><input id="eq-tel" type="tel" inputmode="tel" maxlength="20" value="${esc(e.telefone || '')}"></div>
      <div><label for="eq-com">Comissão por entrega</label><input id="eq-com" inputmode="decimal" value="${esc(fmtValor(e.comissao || 0))}"></div>
    </div>
    <label class="check"><input type="checkbox" id="eq-ativo" ${e.ativo !== false ? 'checked' : ''}> <span>Ativo (inativo não vê nenhuma entrega)</span></label>
  `, [
    ...(novo ? [] : [{ rot: 'Remover', cls: 'sec', fn: async () => {
      if (!window.confirm('Remover este entregador? Ele deixa de ver as entregas da loja.')) return;
      try { await deleteDoc(doc(db, 'vinculos', e.id)); } catch (er) { /* o entregador pode já ter saído */ }
      try { await apagar('equipe', e.id); fecharJanela(); aviso('Entregador removido.'); } catch (er) { falhou(er); }
    } }]),
    { rot: 'Salvar', fn: async () => {
      const nome = $('eq-nome').value.trim();
      const id = novo ? $('eq-cod').value.trim() : e.id;
      if (!nome) { aviso('Digite o nome.', true); return; }
      if (!/^[A-Za-z0-9]{20,128}$/.test(id)) { aviso('O código parece incompleto. Peça ao entregador para copiar de novo.', true); return; }
      if (id === estado.user.uid) { aviso('Este é o seu próprio código.', true); return; }
      const dados = { nome, papel: 'entregador', telefone: $('eq-tel').value, comissao: num($('eq-com').value), ativo: $('eq-ativo').checked, criadoEm: e.criadoEm || Date.now() };
      const cfg = config();
      try {
        const b = writeBatch(db);
        b.set(refLoja('equipe', id), limpar('equipe', dados));
        b.set(doc(db, 'vinculos', id), { lojaId: estado.user.uid, nomeLoja: (cfg.nomeLoja || 'Floricultura').slice(0, 80), whatsLoja: (cfg.whatsapp || '').slice(0, 20), criadoEm: Date.now() });
        await b.commit();
        fecharJanela(); aviso('Entregador salvo.');
      } catch (er) {
        console.error(er);
        aviso('Não foi possível salvar. Se o código estiver certo, ele pode estar ligado a outra floricultura: peça ao entregador para sair dela na tela Conta.', true);
      }
    } },
  ]);
}

// ---------- Ajustes: loja ----------
function telaLoja() {
  const cfg = config();
  return `<h2 class="secao" style="margin-top:0">Dados da loja</h2>
    <label for="lj-nome">Nome da floricultura</label><input id="lj-nome" maxlength="80" value="${esc(cfg.nomeLoja || '')}">
    <div class="grade2">
      <div><label for="lj-whats">WhatsApp</label><input id="lj-whats" type="tel" inputmode="tel" maxlength="20" value="${esc(cfg.whatsapp || '')}"></div>
      <div><label for="lj-com">Comissão padrão por entrega</label><input id="lj-com" inputmode="decimal" value="${esc(fmtValor(cfg.comissaoPadrao || 0))}"></div>
    </div>
    <label for="lj-end">Endereço da loja (aparece para quem retira)</label><input id="lj-end" maxlength="200" value="${esc(cfg.endereco || '')}">
    <h2 class="secao">Estoque</h2>
    <div class="grade2">
      <div><label for="lj-fresco">Flor fresca até (dias)</label><input id="lj-fresco" type="number" inputmode="numeric" min="1" max="30" value="${esc(cfgNum('diasFresco', 3))}"></div>
      <div><label for="lj-alerta">Vender logo até (dias)</label><input id="lj-alerta" type="number" inputmode="numeric" min="1" max="60" value="${esc(cfgNum('diasAlerta', 5))}"></div>
    </div>
    <label class="check"><input type="checkbox" id="lj-baixa" ${cfg.baixaAuto !== false ? 'checked' : ''}> <span>Dar baixa das flores no estoque quando o pedido ficar pronto</span></label>
    <h2 class="secao">Prazo de guarda dos pedidos</h2>
    <label for="lj-prazo">Guardar pedidos por (meses)</label><input id="lj-prazo" type="number" inputmode="numeric" min="1" max="120" value="${esc(cfgNum('prazoMeses', 24))}">
    <p class="muted">Pedidos têm nome, endereço e telefone de quem recebe. Guardar só pelo tempo necessário protege os seus clientes. Confirme o prazo com o seu contador.</p>
    <div class="linha-btn"><button type="button" class="btn sec" data-acao="ver-antigos">Ver pedidos antigos para apagar</button></div>
    <div class="linha-btn" style="margin-top:16px"><button type="button" class="btn" data-acao="salvar-loja">Salvar dados da loja</button></div>
    <div class="linha-btn" style="margin-top:8px"><button type="button" class="btn sec" data-acao="abrir-conta">Minha conta</button></div>`;
}
async function salvarLoja() {
  const nome = $('lj-nome').value.trim();
  if (!nome) { aviso('Digite o nome da floricultura.', true); return; }
  const fresco = num($('lj-fresco').value) || 3;
  try {
    await salvarConfig({
      nomeLoja: nome, whatsapp: $('lj-whats').value, endereco: $('lj-end').value, comissaoPadrao: num($('lj-com').value),
      diasFresco: fresco, diasAlerta: Math.max(fresco, num($('lj-alerta').value) || 5), baixaAuto: $('lj-baixa').checked,
      prazoMeses: num($('lj-prazo').value) || 24,
    }, true);
    aviso('Dados da loja salvos.');
    render();
  } catch (e) { falhou(e); }
}
async function verAntigos() {
  const limite = addMeses(hoje(), -cfgNum('prazoMeses', 24));
  try {
    const s = await getDocs(query(collection(db, 'lojas', estado.user.uid, 'pedidos'), where('data', '<', limite)));
    const ids = []; s.forEach((d) => ids.push(d.id));
    const clientes = lista('clientes').filter((c) => !c.ultimo || c.ultimo < limite);
    abrirJanela('Pedidos antigos', `
      <p>Pedidos de antes de ${esc(fmtData(limite))}: <strong>${ids.length}</strong>.</p>
      <p>Clientes sem pedido desde ${esc(fmtData(limite))}: <strong>${clientes.length}</strong>.</p>
      <p class="muted">Se quiser guardar uma cópia, use Baixar meus dados em Minha conta antes de apagar. Apagar não tem volta.</p>
    `, ids.length || clientes.length ? [{ rot: 'Apagar', cls: 'perigo', fn: async () => {
      if (!window.confirm('Apagar os pedidos e clientes antigos? Não dá para desfazer.')) return;
      const ops = [];
      for (const id of ids) { ops.push({ col: 'pedidos', id, apagar: true }); ops.push({ col: 'entregas', id, apagar: true }); }
      for (const c of clientes) ops.push({ col: 'clientes', id: c.id, apagar: true });
      try { await emLote(ops); fecharJanela(); aviso('Registros antigos apagados.'); } catch (e) { falhou(e); }
    } }] : []);
  } catch (e) { falhou(e); }
}

// ---------- Minha conta (dona) ----------
function abrirConta() {
  const p = estado.perfil || {};
  abrirJanela('Minha conta', `
    <div class="muted">${esc(estado.user.email || '')}${estado.user.emailVerified ? '' : ' · e-mail ainda não confirmado'}</div>
    ${estado.user.emailVerified ? '' : '<div class="linha-btn" style="margin-top:8px"><button type="button" class="btn sec peq" data-conta="verificar">Mandar de novo o link de confirmação</button></div>'}
    <h3 class="secao">Minhas escolhas</h3>
    <label class="check"><input type="checkbox" id="cf-mkt" ${p.marketing ? 'checked' : ''}> <span>Quero receber novidades por e-mail</span></label>
    <div class="linha-btn" style="margin-top:10px"><button type="button" class="btn sec" data-conta="escolhas">Mudar minhas escolhas</button></div>
    <div class="muted" style="margin-top:6px">Termos aceitos na versão ${esc(p.termosVersao || '')}${p.termosAceitoEm ? ', em ' + esc(new Date(p.termosAceitoEm).toLocaleString('pt-BR')) : ''}.</div>
    <h3 class="secao">Meus dados</h3>
    <div class="linha-btn"><button type="button" class="btn sec" data-conta="baixar">Baixar meus dados</button></div>
    <div class="muted" style="margin-top:6px">O arquivo tem nomes, endereços e telefones de clientes. Guarde em local com senha e evite mandar por grupos.</div>
    <h3 class="secao">Excluir minha conta</h3>
    <div class="muted">Apaga a conta, a vitrine e todos os dados da floricultura, sem volta. Baixe seus dados antes, se quiser guardar uma cópia.</div>
    <label for="ex-conf">Digite EXCLUIR para confirmar</label><input id="ex-conf" autocomplete="off" autocapitalize="characters">
    <label for="ex-senha">Sua senha</label><input id="ex-senha" type="password" autocomplete="current-password">
    <div class="erro" id="ex-erro"></div>
    <div class="linha-btn" style="margin-top:10px"><button type="button" class="btn perigo" data-conta="excluir">Excluir minha conta</button></div>
  `, []);
  $('janela-corpo').addEventListener('click', acaoConta);
}
async function acaoConta(ev) {
  const b = ev.target.closest('[data-conta]');
  if (!b) return;
  const ac = b.dataset.conta;
  const p = estado.perfil || {};
  if (ac === 'escolhas') {
    const novo = { termosVersao: p.termosVersao || TERMOS_VERSAO, termosAceitoEm: p.termosAceitoEm || Date.now(), marketing: $('cf-mkt').checked };
    try { await setDoc(doc(db, 'usuarios', estado.user.uid, 'perfil', 'conta'), novo); estado.perfil = novo; aviso('Escolhas salvas.'); } catch (e) { falhou(e); }
  } else if (ac === 'verificar') {
    try { await sendEmailVerification(auth.currentUser); aviso('Link enviado. Confira a caixa de entrada.'); } catch (e) { aviso('Não foi possível enviar agora. Tente mais tarde.', true); }
  } else if (ac === 'baixar') {
    baixarDados();
  } else if (ac === 'excluir') {
    excluirConta();
  } else if (ac === 'sair-loja') {
    sairDaLoja();
  }
}
// Cópia completa: lê todas as coleções de novo, sem os filtros de data da tela.
export async function montarCopia() {
  const saida = { geradoEm: new Date().toISOString(), conta: estado.user ? estado.user.email : '', perfil: estado.perfil || {}, dados: {} };
  if (estado.modo === 'entregador') {
    saida.vinculo = estado.vinculo || {};
    saida.dados.entregas = [...estado.entregasEnt.entries()].map(([id, d]) => ({ id, ...d }));
    return saida;
  }
  for (const c of COLECOES) {
    const s = await getDocs(collection(db, 'lojas', estado.user.uid, c));
    saida.dados[c] = [];
    s.forEach((d) => saida.dados[c].push({ id: d.id, ...d.data() }));
  }
  const cfg = config();
  if (cfg.slug) {
    try { const v = await getDoc(doc(db, 'vitrines', cfg.slug)); if (v.exists()) saida.vitrine = v.data(); } catch (e) { /* sem vitrine */ }
  }
  return saida;
}
async function baixarDados() {
  if (!window.confirm('O arquivo tem nomes, endereços e telefones de clientes. Guarde em local com senha e evite mandar por grupos. Baixar agora?')) return;
  try {
    const copia = await montarCopia();
    const blob = new Blob([JSON.stringify(copia, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `meus dados floricultura ${hoje()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) { console.error(e); aviso('Não foi possível gerar o arquivo.', true); }
}
async function reautenticar() {
  const erro = $('ex-erro');
  erro.textContent = '';
  if ($('ex-conf').value.trim() !== 'EXCLUIR') { erro.textContent = 'Digite EXCLUIR, em letras maiúsculas, para confirmar.'; return null; }
  const senha = $('ex-senha').value;
  if (!senha) { erro.textContent = 'Digite a sua senha.'; return null; }
  const user = auth.currentUser;
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, senha));
    return user;
  } catch (e) { erro.textContent = 'Senha incorreta.'; return null; }
}
async function excluirConta() {
  const user = await reautenticar();
  if (!user) return;
  try {
    // Primeiro os dados, depois o login: sem o login, as regras não deixam mais apagar.
    const ops = [];
    if (estado.modo === 'dona') {
      for (const c of COLECOES) {
        const s = await getDocs(collection(db, 'lojas', user.uid, c));
        s.forEach((d) => ops.push({ ref: d.ref, apagar: true }));
      }
      const cfg = config();
      if (cfg.slug) {
        const oc = await getDocs(collection(db, 'vitrines', cfg.slug, 'ocupacao'));
        oc.forEach((d) => ops.push({ ref: d.ref, apagar: true }));
        ops.push({ ref: doc(db, 'vitrines', cfg.slug), apagar: true });
      }
      for (const id of estado.dados.equipe.keys()) { try { await deleteDoc(doc(db, 'vinculos', id)); } catch (e) { /* o entregador já saiu */ } }
    } else if (estado.vinculo) {
      ops.push({ ref: doc(db, 'vinculos', user.uid), apagar: true });
    }
    ops.push({ ref: doc(db, 'usuarios', user.uid, 'perfil', 'conta'), apagar: true });
    cancelarAssinaturas();
    await emLote(ops);
    await deleteUser(user);
    // Demonstração: em vez da tela de login, volta ao exemplo.
    location.reload();
  } catch (e) {
    console.error(e);
    $('ex-erro').textContent = 'Não foi possível concluir a exclusão. Tente de novo.';
  }
}

// ---------- Entregador ----------
function entrarComoEntregador(v) {
  estado.modo = 'entregador';
  estado.vinculo = v;
  gravarPref('papel', 'entregador');
  mostrarTela('entregador');
  $('nome-loja-ent').textContent = v.nomeLoja || 'Entregas';
  cancelarAssinaturas();
  const q = query(collection(db, 'lojas', v.lojaId, 'entregas'), where('entregadorId', '==', estado.user.uid));
  const un = onSnapshot(q, (snap) => {
    const m = new Map();
    snap.forEach((d) => m.set(d.id, d.data()));
    estado.entregasEnt = m;
    agendarRender();
  }, (e) => {
    console.error(e);
    $('conteudo-ent').innerHTML = vazio('Você ainda não tem acesso às entregas. Confirme com a floricultura se o seu cadastro está ativo.');
  });
  estado.assinaturas.push(un);
  // Se a loja remover o vínculo, a tela volta para o código.
  const un2 = onSnapshot(doc(db, 'vinculos', estado.user.uid), (s) => {
    if (!s.exists() && estado.modo === 'entregador') { cancelarAssinaturas(); estado.entregasEnt = new Map(); estado.vinculo = null; mostrarEscolha(); }
  }, () => { /* sem acesso */ });
  estado.assinaturas.push(un2);
  renderEntregador();
}
function renderEntregador() {
  if (estado.modo !== 'entregador') return;
  const todas = [...estado.entregasEnt.entries()].map(([id, e]) => ({ id, ...e }));
  const d = hoje();
  const ord = (a, b) => (!!b.urgente - !!a.urgente) || ((a.urgente && a.velorioHora ? minutos(a.velorioHora) : inicioFaixa(a.faixa)) ?? 9999) - ((b.urgente && b.velorioHora ? minutos(b.velorioHora) : inicioFaixa(b.faixa)) ?? 9999);
  const deHoje = todas.filter((e) => e.data <= d && !['entregue'].includes(e.status) || (e.data === d && e.status === 'entregue')).sort(ord);
  const pendHoje = deHoje.filter((e) => e.status !== 'entregue');
  const proximas = todas.filter((e) => e.data > d).sort((a, b) => a.data.localeCompare(b.data) || ord(a, b));
  const feitas = todas.filter((e) => e.status === 'entregue' && e.data >= addDias(d, -7)).sort((a, b) => (b.entregueEm || 0) - (a.entregueEm || 0));
  const aba = estado.abaEnt;
  let h = `<div class="cards tres">${card('Para entregar', String(pendHoje.length), 'hoje', 'rosa')}${card('Entregues hoje', String(deHoje.filter((e) => e.status === 'entregue').length))}${card('Próximos dias', String(proximas.length))}</div>`;
  h += `<div class="fichas">${[['hoje', 'Hoje'], ['proximas', 'Próximos dias'], ['feitas', 'Feitas']].map(([k, r]) => `<button type="button" class="${k === aba ? 'ativa' : ''}" data-ent="aba" data-v="${k}">${esc(r)}</button>`).join('')}</div>`;
  const mostrar = aba === 'proximas' ? proximas : aba === 'feitas' ? feitas : deHoje;
  if (aba === 'hoje' && pendHoje.length > 1) {
    const rota = linkRota(pendHoje.map((e) => [e.endereco, e.bairro].filter(Boolean).join(', ')));
    if (rota) h += `<div class="linha-btn" style="margin-bottom:10px"><a class="btn sec" href="${esc(rota)}" target="_blank" rel="noopener">Rota com todas as entregas de hoje</a></div>`;
  }
  if (!mostrar.length) { $('conteudo-ent').innerHTML = h + vazio(aba === 'feitas' ? 'Nenhuma entrega feita nos últimos 7 dias.' : 'Nenhuma entrega por aqui.'); return; }
  h += mostrar.map((e) => {
    const feita = e.status === 'entregue';
    const hora = e.urgente && e.velorioHora ? e.velorioHora : (e.faixa || '');
    let acoes = '';
    if (!feita) {
      if (e.status !== 'saiu') acoes += `<button type="button" class="btn peq" data-ent="saiu" data-v="${esc(e.id)}">Saí para entrega</button>`;
      acoes += `<button type="button" class="btn ${e.status === 'saiu' ? '' : 'sec'} peq" data-ent="entregue" data-v="${esc(e.id)}">Entregue</button>`;
      acoes += `<button type="button" class="btn sec peq" data-ent="falhou" data-v="${esc(e.id)}">Não consegui</button>`;
    }
    acoes += `<a class="btn sec peq" href="${esc(linkMapa(e.endereco, e.bairro))}" target="_blank" rel="noopener">Mapa</a>`;
    if (e.destTel) acoes += `<a class="btn sec peq" href="tel:${esc(soDigitos(e.destTel))}">Ligar</a>`;
    const st = { atribuida: tag('A entregar', 'rosa'), saiu: tag('Em rota', 'ouro'), entregue: tag('Entregue', 'ok'), falhou: tag('Não entregue', 'ruim') }[e.status] || '';
    return `<div class="item${e.urgente ? ' urgente' : ''}${feita ? ' feito' : ''}">
      <div class="cab"><span class="hora">${esc(hora)}</span><span class="muted">${e.data !== d ? esc(rotDia(e.data)) : ''}</span></div>
      <div class="nome">${esc(e.destNome || '')}</div>
      <div class="linha"><strong>${esc(e.endereco)}</strong>${e.bairro ? ' · ' + esc(e.bairro) : ''}</div>
      ${e.referencia ? `<div class="linha muted">Referência: ${esc(e.referencia)}</div>` : ''}
      ${e.urgente && e.velorioLocal ? `<div class="linha"><strong>Velório:</strong> ${esc(e.velorioLocal)}</div>` : ''}
      ${e.itensResumo ? `<div class="linha">${esc(e.itensResumo)}</div>` : ''}
      ${e.instrucao ? `<div class="linha muted">${esc(e.instrucao)}</div>` : ''}
      ${e.recebidoPor ? `<div class="linha muted">Recebido por ${esc(e.recebidoPor)}</div>` : ''}
      ${e.motivo ? `<div class="linha muted">Motivo: ${esc(e.motivo)}</div>` : ''}
      <div>${st}${e.urgente ? tag('Funeral', 'ruim') : ''}</div>
      <div class="acoes">${acoes}</div></div>`;
  }).join('');
  $('conteudo-ent').innerHTML = h;
}
async function atualizarEntrega(id, mudancas) {
  const v = estado.vinculo;
  try {
    await updateDoc(doc(db, 'lojas', v.lojaId, 'entregas', id), { ...mudancas, atualizadoEm: Date.now() });
    return true;
  } catch (e) { falhou(e); return false; }
}
function formEntregaFeita(id) {
  const e = estado.entregasEnt.get(id);
  if (!e) return;
  abrirJanela('Entrega feita', `
    <p><strong>${esc(e.destNome || '')}</strong> · ${esc(e.endereco)}</p>
    <label for="ef-nome">Quem recebeu</label><input id="ef-nome" maxlength="80" autocomplete="off">
    <p class="muted">Se quiser, tire uma foto do arranjo entregue (só do arranjo, sem pessoas) e mande para a floricultura pelo WhatsApp. A foto não fica guardada no sistema.</p>
    <div class="linha-btn"><button type="button" class="btn sec" id="ef-foto">Tirar foto e mandar para a loja</button></div>
  `, [{ rot: 'Confirmar entrega', fn: async () => {
    const nome = $('ef-nome').value.trim();
    if (!nome) { aviso('Digite o nome de quem recebeu.', true); return; }
    if (await atualizarEntrega(id, { status: 'entregue', recebidoPor: nome.slice(0, 80), entregueEm: Date.now() })) { fecharJanela(); aviso('Entrega confirmada.'); }
  } }]);
  $('ef-foto').addEventListener('click', () => {
    const nome = $('ef-nome').value.trim();
    escolherFoto((arq) => janelaFoto('Foto da entrega', arq,
      `Entrega feita: ${e.destNome || ''}, ${e.endereco}.${nome ? ' Recebido por ' + nome + '.' : ''}`, (estado.vinculo || {}).whatsLoja));
  });
}
function formNaoEntregue(id) {
  abrirJanela('Não consegui entregar', `
    <label for="nf-motivo">O que aconteceu</label>
    <div class="fichas" id="nf-rapido">${['Ninguém em casa', 'Endereço não encontrado', 'Recusaram', 'Local fechado'].map((m) => `<button type="button" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>
    <input id="nf-motivo" maxlength="200">
    <p class="muted">Avise a floricultura pelo WhatsApp para combinar a nova tentativa.</p>
  `, [{ rot: 'Confirmar', fn: async () => {
    const m = $('nf-motivo').value.trim();
    if (!m) { aviso('Escreva o que aconteceu.', true); return; }
    if (await atualizarEntrega(id, { status: 'falhou', motivo: m.slice(0, 200) })) {
      fecharJanela();
      const e = estado.entregasEnt.get(id) || {};
      const w = (estado.vinculo || {}).whatsLoja;
      if (w) abrirLink(linkWhats(w, `Não consegui entregar para ${e.destNome || ''} (${e.endereco || ''}): ${m}`));
    }
  } }]);
  $('janela-corpo').addEventListener('click', (ev) => { const b = ev.target.closest('[data-m]'); if (b) $('nf-motivo').value = b.dataset.m; });
}
$('conteudo-ent').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-ent]');
  if (!b) return;
  const v = b.dataset.v;
  switch (b.dataset.ent) {
    case 'aba': estado.abaEnt = v; renderEntregador(); break;
    case 'saiu': if (await atualizarEntrega(v, { status: 'saiu' })) aviso('Boa entrega.'); break;
    case 'entregue': formEntregaFeita(v); break;
    case 'falhou': formNaoEntregue(v); break;
    default: break;
  }
});
function abrirContaEntregador() {
  const p = estado.perfil || {};
  const v = estado.vinculo || {};
  abrirJanela('Minha conta', `
    <div class="muted">${esc(estado.user.email || '')}</div>
    <p>Você faz entregas para <strong>${esc(v.nomeLoja || '')}</strong>.</p>
    <div class="linha-btn"><button type="button" class="btn sec" data-conta="sair-loja">Deixar de entregar para esta floricultura</button></div>
    <h3 class="secao">Minhas escolhas</h3>
    <label class="check"><input type="checkbox" id="cf-mkt" ${p.marketing ? 'checked' : ''}> <span>Quero receber novidades por e-mail</span></label>
    <div class="linha-btn" style="margin-top:10px"><button type="button" class="btn sec" data-conta="escolhas">Mudar minhas escolhas</button></div>
    <h3 class="secao">Meus dados</h3>
    <div class="linha-btn"><button type="button" class="btn sec" data-conta="baixar">Baixar meus dados</button></div>
    <div class="muted" style="margin-top:6px">O arquivo tem endereços e telefones de quem recebe. Guarde em local com senha.</div>
    <h3 class="secao">Excluir minha conta</h3>
    <label for="ex-conf">Digite EXCLUIR para confirmar</label><input id="ex-conf" autocomplete="off" autocapitalize="characters">
    <label for="ex-senha">Sua senha</label><input id="ex-senha" type="password" autocomplete="current-password">
    <div class="erro" id="ex-erro"></div>
    <div class="linha-btn" style="margin-top:10px"><button type="button" class="btn perigo" data-conta="excluir">Excluir minha conta</button></div>
  `, []);
  $('janela-corpo').addEventListener('click', acaoConta);
}
async function sairDaLoja() {
  if (!window.confirm('Deixar de entregar para esta floricultura? Você deixa de ver as entregas dela.')) return;
  try {
    await deleteDoc(doc(db, 'vinculos', estado.user.uid));
    fecharJanela();
    cancelarAssinaturas();
    estado.entregasEnt = new Map();
    estado.vinculo = null;
    mostrarEscolha();
  } catch (e) { falhou(e); }
}

// ---------- Janela ----------
let botoesJanela = [];
function abrirJanela(titulo, html, botoes) {
  // Recria o corpo para não acumular ouvintes de janelas anteriores.
  const antigo = $('janela-corpo');
  const novo = antigo.cloneNode(false);
  antigo.replaceWith(novo);
  $('janela-titulo').textContent = titulo;
  novo.innerHTML = html;
  botoesJanela = botoes;
  $('janela-pe').innerHTML = botoes.map((b, i) => `<button type="button" class="btn ${b.cls || ''}" data-jb="${i}">${esc(b.rot)}</button>`).join('');
  $('janela-pe').hidden = !botoes.length;
  $('janela').hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => { const f = novo.querySelector('input:not([readonly]):not([type=checkbox]),select,textarea'); if (f && window.innerWidth > 760) f.focus(); }, 30);
}
function fecharJanela() {
  $('janela').hidden = true;
  $('janela-corpo').innerHTML = '';
  $('janela-pe').innerHTML = '';
  botoesJanela = [];
  document.body.style.overflow = '';
}
$('janela-fechar').addEventListener('click', fecharJanela);
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('janela').hidden) fecharJanela(); });
$('janela-pe').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-jb]');
  if (!b || b.disabled) return;
  const f = botoesJanela[Number(b.dataset.jb)];
  if (!f) return;
  b.disabled = true;
  try { await f.fn(); } finally { b.disabled = false; }
});

// ---------- Ações da tela da dona ----------
$('conteudo').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-acao]');
  if (!b) return;
  const v = b.dataset.v;
  switch (b.dataset.acao) {
    case 'sub': estado.sub[estado.aba] = v; gravarPref('sub', estado.sub); render(); break;
    case 'dia': estado.dia = v === '0' ? hoje() : addDias(estado.dia, Number(v)); render(); break;
    case 'ver-dia': estado.dia = v; estado.sub.pedidos = 'fila'; render(); window.scrollTo(0, 0); break;
    case 'filtro-fila': estado.filtroFila = v; render(); break;
    case 'abrir-pedido': { const p = pega('pedidos', v); if (p) formPedido(p); break; }
    case 'status': await mudarStatus(v, b.dataset.s); break;
    case 'entregar': formEntregue(v); break;
    case 'pagar': marcarPago(v); break;
    case 'foto-comprador': fotoAoComprador(v); break;
    case 'ir-entregas': estado.sub.pedidos = 'entregas'; render(); break;
    case 'despachar': await despachar(v); break;
    case 'novo-lote': formLote(); break;
    case 'editar-lote': formLote(pega('lotes', v)); break;
    case 'perda-lote': { const l = pega('lotes', v); formPerda(l ? l.flor : ''); break; }
    case 'nova-perda': formPerda(); break;
    case 'apagar-perda': if (window.confirm('Apagar este registro de perda? O estoque não volta sozinho.')) { try { await apagar('perdas', v); } catch (e) { falhou(e); } } break;
    case 'copiar-promo': {
      const nomes = [...new Set(lotesAtivos().filter((l) => situacaoLote(l)[0] !== 'Fresco').map((l) => l.flor))];
      copiar(`Buquê do dia na ${config().nomeLoja || 'floricultura'}: ${nomes.join(', ')} com preço especial, só hoje ou enquanto durar. Peça pelo WhatsApp.`, 'Texto copiado.');
      break;
    }
    case 'copiar-compras': {
      const r = calcularCompras(lista('pedidos'), estado.dados.produtos, lotesAtivos(), estado.compIni, estado.compFim, cfgNum('diasAlerta', 5));
      copiar(`Lista de compras (pedidos de ${fmtData(estado.compIni)} a ${fmtData(estado.compFim)})\n` + r.linhas.filter((l) => l.comprar > 0).map((l) => `${l.flor}: ${fmtNum(l.comprar)}`).join('\n'), 'Lista copiada.');
      break;
    }
    case 'novo-cliente': formCliente(); break;
    case 'ver-cliente': { const c = pega('clientes', v); if (c) formCliente(c); break; }
    case 'copiar-comissoes': {
      const linhas = calcularComissoes(lista('entregas'), estado.dados.equipe, estado.perIni, estado.perFim);
      copiar(`Entregas de ${fmtData(estado.perIni)} a ${fmtData(estado.perFim)}\n` + linhas.map((l) => `${l.nome}: ${l.n} entregas, ${brl(l.valor)}`).join('\n'), 'Fechamento copiado.');
      break;
    }
    case 'novo-produto': formProduto(); break;
    case 'editar-produto': formProduto(pega('produtos', v)); break;
    case 'salvar-slug': await salvarEndereco(); break;
    case 'copiar-vitrine': copiar(enderecoVitrine(config().slug), 'Link copiado.'); break;
    case 'mais-faixa': {
      const n = document.querySelectorAll('#vt-faixas [data-lfx]').length;
      $('vt-faixas').insertAdjacentHTML('beforeend', `<div class="linha-item dois" data-lfx="${n}" style="grid-template-columns:1fr 44px"><input data-fx maxlength="30" placeholder="18:00 às 20:00" aria-label="Faixa de horário"><button type="button" class="btn sec" data-tirar-fx="${n}" aria-label="Tirar horário">&times;</button></div>`);
      break;
    }
    case 'mais-bairro': $('vt-bairros').insertAdjacentHTML('beforeend', linhaBairro({}, document.querySelectorAll('#vt-bairros [data-lbr]').length)); break;
    case 'salvar-vitrine': await salvarVitrine(); break;
    case 'novo-entregador': formEntregador(); break;
    case 'editar-entregador': formEntregador(pega('equipe', v)); break;
    case 'salvar-loja': await salvarLoja(); break;
    case 'ver-antigos': await verAntigos(); break;
    case 'abrir-conta': abrirConta(); break;
    default: break;
  }
});
$('conteudo').addEventListener('click', (ev) => {
  const fx = ev.target.closest('[data-tirar-fx]');
  if (fx) fx.closest('[data-lfx]').remove();
  const br = ev.target.closest('[data-tirar-br]');
  if (br) br.closest('[data-lbr]').remove();
});
$('conteudo').addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.id === 'campo-dia' && t.value) { estado.dia = t.value; render(); }
  if (t.id === 'per-ini' && t.value) { estado.perIni = t.value; render(); }
  if (t.id === 'per-fim' && t.value) { estado.perFim = t.value; render(); }
  if (t.id === 'comp-ini' && t.value) { estado.compIni = t.value; render(); }
  if (t.id === 'comp-fim' && t.value) { estado.compFim = t.value; render(); }
});
$('conteudo').addEventListener('input', (ev) => {
  if (ev.target.id === 'busca-cli') { estado.buscaCli = ev.target.value; render(); }
});

// Mantém o SCHEMA acessível para os testes.
export { SCHEMA };
