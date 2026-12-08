/* ============================================================
   crm beleza, painel de gestão
   Cada profissional tem a própria conta, com os dados isolados
   na nuvem, protegidos por login e pelas regras do Firestore.
   ============================================================ */
import { initializeApp } from "./_firebase/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, setPersistence, browserLocalPersistence, browserSessionPersistence,
  reauthenticateWithCredential, EmailAuthProvider, deleteUser }
  from "./_firebase/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc, onSnapshot, writeBatch, __semear }
  from "./_firebase/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const TERMOS_VERSAO = '2026-12-01';
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let uid = null;
let marketingAtual = false;

function refCol(nome){ return collection(db, 'usuarios', uid, nome); }
function refDoc(nome, docId){ return doc(db, 'usuarios', uid, nome, docId); }
function soDigitos(s){ return (s||'').replace(/\D/g,''); }

/* Lista branca de campos por coleção, igual à das regras do Firestore */
const CAMPOS = {
  clientes:['nome','telefone','aniversario','origem','observacoes','dataCadastro','etapa','etapaEm','reativacaoEm'],
  atendimentos:['clienteId','data','servico','valor','formaPagamento','parcelas','observacoes','avaliacaoPedida'],
  agendamentos:['clienteId','data','horario','servico','status','nome','telefone','origem','confirmacaoEnviada','confirmado'],
  espera:['clienteId','servico','preferencia','entrada','avisadaEm']
};
const COLECOES = ['clientes','atendimentos','agendamentos','espera'];
function limpa(nome, obj){
  const out = {};
  (CAMPOS[nome]||[]).forEach(k=>{ if(obj[k] !== undefined && obj[k] !== null) out[k] = obj[k]; });
  return out;
}
function limpaConfig(c){
  return {
    servicos: Array.isArray(c.servicos) ? c.servicos : [],
    diasSemRetorno: parseInt(c.diasSemRetorno)||45,
    telaInicial: c.telaInicial || 'painel',
    negocio: (c.negocio && typeof c.negocio==='object') ? {nome:(c.negocio.nome||''), telefone:(c.negocio.telefone||'')} : {nome:'',telefone:''},
    mensagensAniversario: Array.isArray(c.mensagensAniversario) ? c.mensagensAniversario : mensagensAnivPadrao(),
    reativacao1: parseInt(c.reativacao1)||30,
    reativacao2: parseInt(c.reativacao2)||60,
    linkAvaliacao: (c.linkAvaliacao||'').slice(0,500),
    mensagens: Object.assign(mensagensPadrao(), (c.mensagens && typeof c.mensagens==='object') ? c.mensagens : {})
  };
}

/* ---------- Etapas do funil ---------- */
const ETAPAS = [
  {id:'sem',        nome:'Sem etapa',                   cor:'#9A868D'},
  {id:'esperando',  nome:'Esperando responder',         cor:'#C9A15A'},
  {id:'respondeu',  nome:'Respondeu a mensagem',        cor:'#B07BA0'},
  {id:'marcou',     nome:'Marcou',                      cor:'#CB777A'},
  {id:'para_fazer', nome:'Para fazer o serviço',        cor:'#7E9B86'},
  {id:'fez',        nome:'Fez o serviço',               cor:'#5E8C7B'},
  {id:'para_pagar', nome:'Para pagar',                  cor:'#C9A15A'},
  {id:'pagou',      nome:'Pagou',                       cor:'#5E9C6A'},
  {id:'nao_pagou',  nome:'Não pagou',                   cor:'#C56A55'},
  {id:'recontato',  nome:'Hora de entrar em contato',   cor:'#B07BA0'}
];
function etapaDe(c){ return (c && c.etapa) ? c.etapa : 'sem'; }
function etapaInfo(idEtapa){ return ETAPAS.find(e=>e.id===idEtapa) || ETAPAS[0]; }
function marcarEtapa(clienteId, idEtapa){ const c = estado.clientes.find(x=>x.id===clienteId); if(c){ c.etapa = idEtapa; c.etapaEm = isoDeData(hoje()); } }
function definirEtapa(clienteId, idEtapa){ marcarEtapa(clienteId, idEtapa); salvar(); fecharModal(); renderizar(); }

/* ---------- Configuração padrão ---------- */
function configPadrao(){
  return {
    servicos:[
      {nome:'Extensão de cílios', diasRetorno:18},
      {nome:'Manutenção de cílios', diasRetorno:18},
      {nome:'Manicure', diasRetorno:15},
      {nome:'Pedicure', diasRetorno:20},
      {nome:'Design de sobrancelhas', diasRetorno:21},
      {nome:'Limpeza de pele', diasRetorno:30},
      {nome:'Massagem', diasRetorno:15},
      {nome:'Drenagem linfática', diasRetorno:7},
      {nome:'Consulta de emagrecimento', diasRetorno:7},
      {nome:'Depilação', diasRetorno:25}
    ],
    diasSemRetorno:45,
    telaInicial:'painel',
    negocio:{nome:'',telefone:''},
    mensagensAniversario:mensagensAnivPadrao(),
    reativacao1:30,
    reativacao2:60,
    linkAvaliacao:'',
    mensagens:mensagensPadrao()
  };
}
function mensagensPadrao(){
  return {
    reativacao:'Oi [nome], tudo bem? Faz um tempinho que você não vem e senti a sua falta. Que tal reservar um horário para se cuidar? Tenho horários livres nos próximos dias.',
    retorno:'Oi [nome], tudo bem? Está chegando a hora do seu retorno de [servico]. Quer que eu reserve um horário para você?',
    confirmacao:'Oi [nome], tudo bem? Passando para confirmar o seu horário de amanhã, [data], às [horario], para [servico]. Posso confirmar?',
    vaga:'Oi [nome], tudo bem? Abriu um horário no dia [data], às [horario], para [servico]. Você está na minha lista de espera. Quer ficar com ele?',
    avaliacao:'Oi [nome], obrigada pela confiança no atendimento de [servico]. Se puder, deixe a sua avaliação neste link: [link]. A sua opinião ajuda muito o meu trabalho.'
  };
}
function mensagensAnivPadrao(){
  return [
    'Oi [nome], passando para te desejar um feliz aniversário 🎉 Que o seu dia seja lindo e cheio de coisas boas 💛 Um beijo.',
    'Feliz aniversário, [nome] 🥳 Desejo um ano cheio de saúde e alegrias. E se quiser se presentear, vou adorar te receber para um momento só seu 🌸',
    'Oi [nome], feliz aniversário 🎂 Para comemorar com você, preparei um cuidado especial no seu próximo atendimento deste mês ✨ Vai ser um prazer te receber.',
    '[nome], que este novo ano venha leve e feliz 🌷 Obrigada por confiar no meu trabalho 💕 Te desejo tudo de bom.'
  ];
}

/* ---------- Estado ---------- */
let estado = {
  clientes:[], atendimentos:[], agendamentos:[], espera:[],
  config:configPadrao(),
  telaAtual:'inicio', filtroCliente:'todas', buscaCliente:'', mesFinanceiro:new Date()
};
const remoto = { clientes:{}, atendimentos:{}, agendamentos:{}, espera:{} };
let configRemota = null;
const assinaturas = [];

/* ---------- Carga inicial ---------- */
async function carregarColecao(nome){
  const snap = await getDocs(refCol(nome));
  const arr = []; remoto[nome] = {};
  snap.forEach(docu=>{ const obj = docu.data(); obj.id = docu.id; arr.push(obj); remoto[nome][docu.id] = JSON.stringify(limpa(nome,obj)); });
  return arr;
}
async function carregarTudo(){
  estado.clientes = await carregarColecao('clientes');
  estado.atendimentos = await carregarColecao('atendimentos');
  estado.agendamentos = await carregarColecao('agendamentos');
  estado.espera = await carregarColecao('espera');
  const cfg = await getDoc(refDoc('config','app'));
  estado.config = cfg.exists() ? Object.assign(configPadrao(), cfg.data()) : configPadrao();
  configRemota = JSON.stringify(limpaConfig(estado.config));
}

/* ---------- Gravação, só o que mudou ---------- */
function salvar(){ persistir(); }
let salvandoAgora = false, salvarDeNovo = false;
async function persistir(){
  if(!uid) return;
  if(salvandoAgora){ salvarDeNovo = true; return; }
  salvandoAgora = true;
  try{
    await Promise.all([
      sincronizarColecao('clientes', estado.clientes),
      sincronizarColecao('atendimentos', estado.atendimentos),
      sincronizarColecao('agendamentos', estado.agendamentos),
      sincronizarColecao('espera', estado.espera),
      salvarConfig()
    ]);
    marcarSalvo();
  }catch(e){ console.error('Falha ao salvar na nuvem', e); marcarErroSalvar(e); }
  salvandoAgora = false;
  if(salvarDeNovo){ salvarDeNovo = false; persistir(); }
}
async function sincronizarColecao(nome, lista){
  const listaFoto = lista.slice();
  const remotoFoto = Object.assign({}, remoto[nome]);
  const presentes = {};
  const ops = [];
  for(const obj of listaFoto){
    if(!obj.id) obj.id = id();
    presentes[obj.id] = true;
    const corpo = limpa(nome, obj);
    const json = JSON.stringify(corpo);
    if(remotoFoto[obj.id] !== json){
      const alvo = obj.id;
      ops.push(setDoc(refDoc(nome, alvo), corpo).then(()=>{ remoto[nome][alvo] = json; }));
    }
  }
  for(const rid of Object.keys(remotoFoto)){
    if(!presentes[rid]) ops.push(deleteDoc(refDoc(nome, rid)).then(()=>{ delete remoto[nome][rid]; }));
  }
  await Promise.all(ops);
}
async function salvarConfig(){
  const corpo = limpaConfig(estado.config);
  const json = JSON.stringify(corpo);
  if(json === configRemota) return;
  await setDoc(refDoc('config','app'), corpo);
  configRemota = json;
}

/* ---------- Ouvintes ao vivo, para sincronizar entre aparelhos ---------- */
function ouvirColecoes(){
  COLECOES.forEach(nome=>{
    assinaturas.push(onSnapshot(refCol(nome), snap=>{
      const arr = []; remoto[nome] = {};
      snap.forEach(docu=>{ const o = docu.data(); o.id = docu.id; arr.push(o); remoto[nome][docu.id] = JSON.stringify(limpa(nome,o)); });
      estado[nome] = arr;
      if(!salvandoAgora) renderizar();
    }, err=>console.warn('Ouvinte de '+nome+' falhou', err)));
  });
  assinaturas.push(onSnapshot(refDoc('config','app'), docu=>{
    if(docu.exists()){ estado.config = Object.assign(configPadrao(), docu.data()); configRemota = JSON.stringify(limpaConfig(estado.config)); if(!salvandoAgora) renderizar(); }
  }, err=>console.warn('Ouvinte de config falhou', err)));
}
function pararOuvintes(){ while(assinaturas.length){ try{ assinaturas.pop()(); }catch(e){} } }

/* ---------- Agendamentos vindos de fora ---------- */
function ehAgendamentoDoSite(a){ return !a.clienteId && !!(a.nome || a.telefone); }
function nomeDoAgendamento(a){ return a.clienteId ? nomeCliente(a.clienteId) : (a.nome || 'Cliente'); }
function converterAgendamento(agId){
  const ag = estado.agendamentos.find(a=>a.id===agId);
  if(!ag) return null;
  let cli = null;
  if(ag.telefone){ const tel = soDigitos(ag.telefone); if(tel) cli = estado.clientes.find(c=>c.telefone && soDigitos(c.telefone)===tel); }
  if(!cli){
    cli = { id:id(), nome:(ag.nome||'Cliente'), telefone:(ag.telefone||''), aniversario:'', origem:'Agendou pela página pública', observacoes:'', dataCadastro:isoDeData(hoje()) };
    estado.clientes.push(cli);
  }
  ag.clienteId = cli.id; ag.nome=''; ag.telefone='';
  marcarEtapa(cli.id, 'marcou');
  salvar();
  return cli;
}
function verAgendamentoSite(agId){
  const a = estado.agendamentos.find(x=>x.id===agId); if(!a) return;
  let html = '<div class="modal-cabe"><h2>Agendamento pela página</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div style="padding:4px 2px 2px">';
  html += '<div class="linha-nome" style="font-size:18px">'+escapar(a.nome||'Cliente')+'</div>';
  html += '<div class="linha-det" style="margin:6px 0 2px">'+escapar(a.servico||'')+' · '+formatarData(a.data)+' às '+escapar(a.horario||'')+'</div>';
  if(a.telefone) html += '<div class="linha-det">Telefone: '+escapar(a.telefone)+'</div>';
  html += '<button class="btn btn-primario btn-largo" style="margin-top:16px" data-clique="registrarDoSite(\''+a.id+'\')">Criar cadastro e registrar atendimento</button>';
  html += '<button class="btn btn-suave btn-largo" style="margin-top:8px" data-clique="soCriarCadastro(\''+a.id+'\')">Só criar o cadastro</button>';
  html += '</div>';
  abrirModal(html);
}
function registrarDoSite(agId){
  const cli = converterAgendamento(agId);
  if(!cli) return;
  const ag = estado.agendamentos.find(a=>a.id===agId);
  const dataAg = ag ? ag.data : isoDeData(hoje());
  const servAg = ag ? (ag.servico||'') : '';
  if(ag){ ag.status='concluido'; salvar(); }
  fecharModal();
  formAtendimento(cli.id, dataAg, servAg);
}

/* ---------- Avisos de salvamento ---------- */
function marcarSalvo(){ const e=document.getElementById('aviso-nuvem'); if(e){ e.textContent='Salvo só nesta demonstração'; e.style.color='var(--sage)'; e.style.opacity='1'; clearTimeout(e._t); e._t=setTimeout(()=>{ e.style.opacity='0'; },1600); } }
let jaAvisouPermissao = false;
function marcarErroSalvar(err){
  const el=document.getElementById('aviso-nuvem'); if(!el) return;
  let t='Sem conexão. Tentando salvar...';
  if(err && err.code==='permission-denied'){
    t='Não salvou. Publique as regras do Firestore e confira a chave.';
    if(!jaAvisouPermissao){ jaAvisouPermissao=true; alert('Não consegui salvar na nuvem. Causa: a gravação foi recusada (permission-denied). Verifique duas coisas no Firebase do projeto sistema-crm-beleza: 1) as regras do Firestore foram publicadas; 2) na chave do Google Cloud, em Restrições de API, está em Não restringir a chave, para não bloquear o Cloud Firestore.'); }
  } else if(err && err.code){ t='Não salvou. Código: '+err.code; }
  el.textContent=t; el.style.color='var(--alert)'; el.style.opacity='1'; clearTimeout(el._t);
}

/* ---------- Utilidades ---------- */
const brl = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
function id(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function hoje(){ const d=new Date(); return new Date(d.getFullYear(),d.getMonth(),d.getDate()); }
function dataDeIso(iso){ if(!iso) return null; const p=iso.split('-'); return new Date(+p[0],+p[1]-1,+p[2]); }
function isoDeData(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function formatarData(iso){ const d=dataDeIso(iso); if(!d) return ''; return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0'); }
function diasEntre(a,b){ return Math.round((b-a)/86400000); }
function iniciais(nome){ const p=(nome||'').trim().split(/\s+/); return ((p[0]||'')[0]||'')+((p[1]||'')[0]||''); }
function escapar(t){ return (t||'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s])); }
function semAcento(s){ return (s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim(); }
function meses(){ return ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']; }
function diasSemana(){ return ['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado']; }

/* ---------- Regras de retorno e pagamento ---------- */
function atendimentosDe(clienteId){ return estado.atendimentos.filter(a=>a.clienteId===clienteId).sort((x,y)=>y.data.localeCompare(x.data)); }
function ultimoAtendimento(clienteId){ const a = atendimentosDe(clienteId); return a.length ? a[0] : null; }
function parcelasDe(a){
  if(Array.isArray(a.parcelas) && a.parcelas.length) return a.parcelas;
  const pago = !(a.status==='aReceber' || a.formaPagamento==='A receber');
  return [{ valor:(+a.valor||0), vencimento:a.data, pago, dataPagamento: pago?a.data:null }];
}
function valorPago(a){ return parcelasDe(a).reduce((s,p)=>s+(p.pago?(+p.valor||0):0),0); }
function valorAberto(a){ return parcelasDe(a).reduce((s,p)=>s+(!p.pago?(+p.valor||0):0),0); }
function quitado(a){ return valorAberto(a) < 0.005; }
function ehParcelado(a){ return Array.isArray(a.parcelas) && a.parcelas.length>1; }
function statusPagamento(a){ return quitado(a) ? 'pago' : 'aReceber'; }
function gerarParcelas(total, n, dataBase, primeiraPaga){
  const parcelas=[]; const centavos=Math.round((+total||0)*100); const base=Math.floor(centavos/n);
  for(let i=0;i<n;i++){ const c = (i===n-1) ? (centavos - base*(n-1)) : base; parcelas.push({ valor:c/100, vencimento:addMeses(dataBase,i), pago:(i===0 && primeiraPaga), dataPagamento:(i===0 && primeiraPaga)?isoDeData(hoje()):null }); }
  return parcelas;
}
function addMeses(iso, n){ const d = dataDeIso(iso) || hoje(); const alvo = new Date(d.getFullYear(), d.getMonth()+n, d.getDate()); return isoDeData(alvo); }
function totaisCliente(clienteId){
  const h = atendimentosDe(clienteId); let total=0, recebido=0, aReceber=0;
  h.forEach(a=>{ total += (+a.valor||0); recebido += valorPago(a); aReceber += valorAberto(a); });
  return {total, recebido, aReceber, qtd:h.length};
}
function diasRetornoServico(nomeServico){ const s = estado.config.servicos.find(s=>s.nome===nomeServico); return s ? s.diasRetorno : 21; }
function situacaoCliente(cliente){
  const ult = ultimoAtendimento(cliente.id);
  if(!ult) return {tipo:'nova', diasDesde:null, previsto:null};
  const d = diasEntre(dataDeIso(ult.data), hoje());
  const previsto = diasRetornoServico(ult.servico);
  const r1 = parseInt(estado.config.reativacao1)||30, r2 = parseInt(estado.config.reativacao2)||60;
  if(d >= r1 && d >= previsto) return {tipo:'sumida', diasDesde:d, previsto, faixa:(d>=r2?r2:r1)};
  if(d >= previsto) return {tipo:'pendente', diasDesde:d, previsto};
  return {tipo:'emdia', diasDesde:d, previsto};
}
function proximoRetornoIso(cliente){ const ult = ultimoAtendimento(cliente.id); if(!ult) return null; const d = dataDeIso(ult.data); d.setDate(d.getDate()+diasRetornoServico(ult.servico)); return isoDeData(d); }
function mesAniversario(a){ if(!a) return null; const p=String(a).split('-'); return p.length===2?(+p[0]):(+p[1]); }
function diaAniversario(a){ if(!a) return null; const p=String(a).split('-'); return p.length===2?(+p[1]):(+p[2]); }
function formatarAniversario(a){ const d=diaAniversario(a), m=mesAniversario(a); if(!d||!m) return ''; return String(d).padStart(2,'0')+'/'+String(m).padStart(2,'0'); }
function ehAniversarianteDoMes(cliente){ if(!cliente.aniversario) return false; return mesAniversario(cliente.aniversario) === (hoje().getMonth()+1); }

function linkWhatsapp(telefone, texto){ let n = (telefone||'').replace(/\D/g,''); if(n.length>0 && n.length<=11 && !n.startsWith('55')) n = '55'+n; return 'https://wa.me/'+n+(texto?('?text='+encodeURIComponent(texto)):''); }

/* ============================================================ NAVEGAÇÃO ============================================================ */
function irPara(tela){
  estado.telaAtual = tela;
  document.querySelectorAll('.tela').forEach(t=>t.classList.remove('ativa'));
  document.getElementById('tela-'+tela).classList.add('ativa');
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('on', n.dataset.tela===tela));
  const titulos={inicio:['Início','Sua agenda de cuidado com as clientes'],clientes:['Clientes','Toque em uma cliente para ver o histórico'],agenda:['Agenda','Seus próximos atendimentos'],etapas:['Etapas','Em que ponto está cada cliente'],financeiro:['Financeiro','Acompanhe o seu faturamento']};
  document.getElementById('topo-titulo').textContent = titulos[tela][0];
  document.getElementById('topo-sub').textContent = titulos[tela][1];
  document.getElementById('fab').style.display = (tela==='financeiro'||tela==='etapas')?'none':'flex';
  renderizar(); window.scrollTo(0,0);
}
function acaoFab(){ if(estado.telaAtual==='agenda') formAgendamento(); else formCliente(); }

/* ============================================================ RENDERIZAÇÃO ============================================================ */
function renderizar(){
  if(estado.telaAtual==='inicio') renderInicio();
  if(estado.telaAtual==='clientes') renderClientes();
  if(estado.telaAtual==='agenda') renderAgenda();
  if(estado.telaAtual==='etapas') renderEtapas();
  if(estado.telaAtual==='financeiro') renderFinanceiro();
}

function telaInicialConfig(){ return (estado.config && estado.config.telaInicial) || 'painel'; }
function renderInicio(){
  const alvo = document.getElementById('tela-inicio');
  if(telaInicialConfig()==='hub'){ alvo.innerHTML = htmlHub(); return; }
  if(estado.clientes.length===0){ alvo.innerHTML = vazioBoasVindas(); return; }
  const pendentes = estado.clientes.filter(c=>situacaoCliente(c).tipo==='pendente').sort((a,b)=>situacaoCliente(b).diasDesde-situacaoCliente(a).diasDesde);
  const aniversariantes = estado.clientes.filter(ehAniversarianteDoMes).sort((a,b)=>diaAniversario(a.aniversario)-diaAniversario(b.aniversario));
  const hojeIso = isoDeData(hoje());
  const agHoje = estado.agendamentos.filter(a=>a.data===hojeIso && a.status==='marcado').sort((a,b)=>(a.horario||'').localeCompare(b.horario||''));
  let html = '';
  html += cartaoConfirmarAmanha();
  html += '<div class="card"><div class="card-titulo">Na hora de chamar de volta';
  if(pendentes.length) html += '<span class="conta">'+pendentes.length+'</span>';
  html += '</div>';
  if(pendentes.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Nenhuma cliente em atraso de retorno agora. Está tudo em dia.</p>'; }
  else { pendentes.slice(0,5).forEach(c=>{ const s = situacaoCliente(c); html += linhaComBotao(c,'<span class="selo pendente">há '+s.diasDesde+' dias</span>', c.telefone?('<button class="btn-parabens" data-clique="event.stopPropagation();lembrarRetorno(\''+c.id+'\')">Lembrar</button>'):''); }); if(pendentes.length>5) html += botaoVerTodas('pendente'); }
  html += '</div>';
  html += '<div class="card"><div class="card-titulo">Aniversariantes de '+meses()[hoje().getMonth()];
  if(aniversariantes.length) html += '<span class="conta">'+aniversariantes.length+'</span>';
  html += '</div>';
  if(aniversariantes.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Nenhuma aniversariante neste mês.</p>'; }
  else { aniversariantes.slice(0,5).forEach(c=>{ html += linhaAniversariante(c); }); }
  html += '</div>';
  html += cartaoReativacao();
  html += cartaoAvaliacoes();
  html += '<div class="card"><div class="card-titulo">Agenda de hoje';
  if(agHoje.length) html += '<span class="conta">'+agHoje.length+'</span>';
  html += '</div>';
  if(agHoje.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Sem atendimentos marcados para hoje.</p>'; }
  else { agHoje.forEach(a=>{
    const doSite = ehAgendamentoDoSite(a);
    const acao = doSite ? 'verAgendamentoSite(\''+a.id+'\')' : 'verCliente(\''+a.clienteId+'\')';
    const tag = doSite ? ' <span class="selo pendente" style="font-size:10px">pela página</span>' : '';
    html += '<div class="linha" data-clique="'+acao+'"><div class="agenda-hora">'+(a.horario||'--')+'</div>';
    html += '<div class="linha-info"><div class="linha-nome">'+escapar(nomeDoAgendamento(a))+tag+'</div><div class="linha-det">'+escapar(a.servico||'')+'</div></div></div>';
  }); }
  html += '</div>';
  alvo.innerHTML = html;
}
function botaoVerTodas(filtro){ return '<button class="btn btn-suave btn-pequeno" style="margin-top:10px" data-clique="verTodasFiltro(\''+filtro+'\')">Ver todas</button>'; }
function verTodasFiltro(filtro){ estado.filtroCliente = (filtro==='pendente'||filtro==='sumida')?filtro:'todas'; irPara('clientes'); }

function mensagensAniv(){ return (estado.config && Array.isArray(estado.config.mensagensAniversario) && estado.config.mensagensAniversario.length) ? estado.config.mensagensAniversario : mensagensAnivPadrao(); }
function linhaAniversariante(c){
  const dia = diaAniversario(c.aniversario);
  let lado = '<span class="selo aniversario">dia '+dia+'</span>';
  if(c.telefone) lado += '<button class="btn-parabens" data-clique="event.stopPropagation();parabenizar(\''+c.id+'\')">Parabenizar</button>';
  return '<div class="linha" data-clique="verCliente(\''+c.id+'\')"><div class="avatar">'+escapar(iniciais(c.nome).toUpperCase())+'</div>'
    +'<div class="linha-info"><div class="linha-nome">'+escapar(c.nome)+'</div><div class="linha-det">'+escapar(c.telefone||'Sem telefone')+'</div></div>'
    +'<div class="linha-lado" style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">'+lado+'</div></div>';
}
function parabenizar(clienteId){
  const c = estado.clientes.find(x=>x.id===clienteId); if(!c) return;
  const primeiro = c.nome.split(' ')[0];
  let html = '<div class="modal-cabe"><h2>Parabenizar '+escapar(primeiro)+'</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<p style="font-size:13.5px;color:var(--muted);margin-bottom:14px">Escolha a mensagem. O WhatsApp abre com o texto já escrito.</p>';
  mensagensAniv().forEach(m=>{ const texto = m.replace(/\[nome\]/g, primeiro);
    html += '<div class="card" style="margin-bottom:12px;padding:14px"><div style="font-size:14px;line-height:1.5;margin-bottom:12px">'+escapar(texto)+'</div>';
    html += '<a class="btn wpp btn-largo" href="'+linkWhatsapp(c.telefone,texto)+'" target="_blank" rel="noopener" data-clique="fecharModal()">Enviar no WhatsApp</a></div>'; });
  abrirModal(html);
}

function htmlHub(){
  const pendentes = estado.clientes.filter(c=>situacaoCliente(c).tipo==='pendente').length;
  const hojeIso = isoDeData(hoje());
  const agHoje = estado.agendamentos.filter(a=>a.data===hojeIso && a.status==='marcado').length;
  let html = '<div class="hub">';
  html += '<button class="hub-btn" data-clique="formCliente()"><span class="hub-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="8" r="3.4"/><path d="M4 20c0-3.2 2.7-5.6 6-5.6M17 8v6M20 11h-6"/></svg></span><span class="hub-tx"><span class="hub-t">Cadastrar cliente</span><span class="hub-s">Adicionar uma cliente nova</span></span></button>';
  html += '<button class="hub-btn" data-clique="irPara(\'agenda\')"><span class="hub-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v3M16 3v3"/></svg></span><span class="hub-tx"><span class="hub-t">Agenda de hoje</span><span class="hub-s">'+(agHoje?agHoje+(agHoje>1?' atendimentos marcados':' atendimento marcado'):'Ver os próximos atendimentos')+'</span></span></button>';
  html += '<button class="hub-btn" data-clique="irParaBuscar()"><span class="hub-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg></span><span class="hub-tx"><span class="hub-t">Buscar cliente</span><span class="hub-s">Abrir a ficha de uma cliente</span></span></button>';
  html += '</div>';
  if(pendentes>0){ html += '<button class="hub-nota" data-clique="verTodasFiltro(\'pendente\')">'+pendentes+(pendentes>1?' clientes na hora de chamar de volta':' cliente na hora de chamar de volta')+'</button>'; }
  return html;
}
function irParaBuscar(){ estado.filtroCliente='todas'; estado.buscaCliente=''; irPara('clientes'); setTimeout(()=>{ const b=document.getElementById('campo-busca'); if(b) b.focus(); },80); }
function aplicarTelaInicial(){
  const ancora = (location.hash||'').replace('#','');
  const t = (ancora==='cadastro' || ancora==='agenda' || ancora==='buscar') ? ancora : telaInicialConfig();
  if(t==='agenda'){ irPara('agenda'); } else if(t==='buscar'){ irParaBuscar(); } else if(t==='cadastro'){ irPara('clientes'); formCliente(); } else { irPara('inicio'); }
}

function linhaCliente(c, lado){
  return '<div class="linha" data-clique="verCliente(\''+c.id+'\')"><div class="avatar">'+escapar(iniciais(c.nome).toUpperCase())+'</div>'
    +'<div class="linha-info"><div class="linha-nome">'+escapar(c.nome)+'</div><div class="linha-det">'+escapar(c.telefone||'Sem telefone')+'</div></div>'
    +'<div class="linha-lado">'+(lado||'')+'</div></div>';
}

function renderClientes(){
  const alvo = document.getElementById('tela-clientes');
  let html = '';
  html += '<input class="busca" id="campo-busca" placeholder="Buscar por nome ou telefone" value="'+escapar(estado.buscaCliente)+'" data-digitar="atualizarBusca(this.value)">';
  const filtros=[['todas','Todas'],['pendente','Retorno pendente'],['sumida','Para reativar'],['aniversario','Aniversariantes'],['nova','Novas']];
  html += '<div class="filtros">';
  filtros.forEach(f=>{ html += '<button class="chip'+(estado.filtroCliente===f[0]?' on':'')+'" data-clique="setFiltro(\''+f[0]+'\')">'+f[1]+'</button>'; });
  html += '</div>';
  let lista = estado.clientes.slice();
  const termo = estado.buscaCliente.toLowerCase().trim();
  if(termo) lista = lista.filter(c=>c.nome.toLowerCase().includes(termo)||(c.telefone||'').replace(/\D/g,'').includes(termo.replace(/\D/g,'')));
  if(estado.filtroCliente==='pendente') lista = lista.filter(c=>situacaoCliente(c).tipo==='pendente');
  if(estado.filtroCliente==='sumida') lista = lista.filter(c=>situacaoCliente(c).tipo==='sumida');
  if(estado.filtroCliente==='nova') lista = lista.filter(c=>situacaoCliente(c).tipo==='nova');
  if(estado.filtroCliente==='aniversario') lista = lista.filter(ehAniversarianteDoMes);
  lista.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  if(estado.clientes.length===0){ html += vazioBoasVindas(); }
  else if(lista.length===0){ html += '<div class="vazio"><p>Nenhuma cliente encontrada com esse filtro.</p></div>'; }
  else { html += '<div class="card">'; lista.forEach(c=>{ html += linhaCliente(c, seloSituacao(c)); }); html += '</div>'; }
  alvo.innerHTML = html;
}
function seloSituacao(c){
  const s = situacaoCliente(c);
  if(s.tipo==='pendente') return '<span class="selo pendente">retorno</span>';
  if(s.tipo==='sumida') return '<span class="selo sumida">reativar '+s.faixa+'+</span>';
  if(s.tipo==='nova') return '<span class="selo nova">nova</span>';
  return '<span class="selo emdia">em dia</span>';
}
function atualizarBusca(v){ estado.buscaCliente=v; renderClientes(); const cb=document.getElementById('campo-busca'); if(cb){cb.focus();cb.setSelectionRange(v.length,v.length);} }
function setFiltro(f){ estado.filtroCliente=f; renderClientes(); }

function verCliente(clienteId){
  const c = estado.clientes.find(x=>x.id===clienteId); if(!c) return;
  const hist = atendimentosDe(clienteId);
  const t = totaisCliente(clienteId);
  const s = situacaoCliente(c);
  const prox = proximoRetornoIso(c);
  let html = '';
  html += '<div class="modal-cabe"><h2>Ficha da cliente</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div class="perfil"><div class="avatar-grande">'+escapar(iniciais(c.nome).toUpperCase())+'</div><h2>'+escapar(c.nome)+'</h2>';
  html += '<div class="contato">'+escapar(c.telefone||'Sem telefone')+(c.aniversario?(' · aniversário '+formatarAniversario(c.aniversario)):'')+'</div></div>';
  const _ei = etapaInfo(etapaDe(c));
  html += '<div style="text-align:center;margin:-2px 0 14px"><span class="etapa-tag" style="background:'+_ei.cor+'22;color:'+_ei.cor+'">'+_ei.nome+'</span> <button class="btn btn-suave" style="padding:5px 11px;font-size:11.5px;border-radius:9px;width:auto;min-height:0;display:inline-flex" data-clique="abrirCartao(\''+c.id+'\')">Mudar etapa</button></div>';
  html += '<div class="acoes-perfil">';
  if(c.telefone){ const msg = 'Olá '+c.nome.split(' ')[0]+', tudo bem? '; html += '<a class="btn wpp" href="'+linkWhatsapp(c.telefone,msg)+'" target="_blank" rel="noopener">WhatsApp</a>'; }
  html += '<button class="btn btn-primario" data-clique="formAtendimento(\''+c.id+'\')">Novo atendimento</button></div>';
  if(c.telefone && ehAniversarianteDoMes(c)){ html += '<button class="btn btn-suave btn-largo" style="margin-bottom:4px" data-clique="parabenizar(\''+c.id+'\')">Parabenizar pelo aniversário</button>'; }
  html += '<div class="resumo-perfil"><div class="bloco"><div class="n">'+t.qtd+'</div><div class="l">atendimentos</div></div>';
  html += '<div class="bloco"><div class="n" style="color:var(--sage)">'+brl.format(t.recebido)+'</div><div class="l">já recebido</div></div>';
  html += '<div class="bloco"><div class="n" style="color:'+(t.aReceber>0?'var(--alert)':'var(--muted)')+'">'+brl.format(t.aReceber)+'</div><div class="l">a receber</div></div></div>';
  if(s.tipo!=='nova'){
    let txt=''; if(s.tipo==='pendente') txt='Retorno em atraso há '+s.diasDesde+' dias. Bom momento para chamar.'; else if(s.tipo==='sumida') txt='Sem vir há '+s.diasDesde+' dias. Está na lista de reativação de '+s.faixa+' dias'+(c.reativacaoEm?(' e recebeu mensagem em '+formatarData(c.reativacaoEm)):'')+'.'; else txt='Em dia. Retorno previsto para '+formatarData(prox)+'.';
    html += '<div class="obs-box" style="background:'+(s.tipo==='pendente'?'#FBE3DC':s.tipo==='sumida'?'#EFE6E2':'#E6EFE8')+';color:'+(s.tipo==='pendente'?'#9c4d3a':s.tipo==='sumida'?'#6d5560':'#4d6b56')+'">'+txt+'</div>';
  }
  if(c.origem) html += '<div style="font-size:13px;color:var(--muted);margin-bottom:6px">Conheceu por: <strong style="color:var(--ink)">'+escapar(c.origem)+'</strong></div>';
  if(c.observacoes) html += '<div class="obs-box">'+escapar(c.observacoes)+'</div>';
  html += '<h3 style="font-family:var(--font-display);font-size:19px;color:var(--ink);margin:16px 2px 6px">Histórico</h3>';
  if(hist.length===0){ html += '<p style="color:var(--muted);font-size:13.5px;padding:6px 2px">Ainda não há atendimentos registrados.</p>'; }
  else { hist.forEach(a=>{
    const aberto = valorAberto(a); const parc = parcelasDe(a);
    html += '<div class="hist-item"><div style="flex:1;min-width:0"><div class="hist-serv">'+escapar(a.servico)+'</div>';
    html += '<div class="hist-data">'+formatarData(a.data)+(a.formaPagamento && !ehParcelado(a) && aberto<0.005?(' · '+escapar(a.formaPagamento)):'')+(ehParcelado(a)?(' · '+parc.length+'x'):'')+'</div>';
    if(aberto>=0.005){ html += '<div style="margin-top:6px">'; parc.forEach((p,i)=>{ if(p.pago) return;
      html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:5px"><span class="selo pendente">'+(ehParcelado(a)?('parcela '+(i+1)):'a receber')+' · '+brl.format(+p.valor||0)+'</span>';
      html += '<span style="font-size:11.5px;color:var(--muted)">vence '+formatarData(p.vencimento)+'</span>';
      html += '<button class="btn btn-suave" style="padding:4px 10px;font-size:11.5px;border-radius:9px;min-height:0" data-clique="marcarParcela(\''+a.id+'\','+i+',\''+clienteId+'\')">Marcar paga</button></div>'; });
      html += '</div>'; }
    if(a.observacoes) html += '<div class="hist-obs">'+escapar(a.observacoes)+'</div>';
    html += '</div><div class="hist-valor" style="color:'+(aberto>=0.005?'var(--alert)':'var(--sage)')+'">'+brl.format(+a.valor||0)+'</div></div>';
  }); }
  html += '<button class="btn btn-suave btn-largo" style="margin-top:16px" data-clique="relatorioCliente(\''+c.id+'\')">Gerar relatório da cliente</button>';
  html += '<div style="display:flex;gap:10px;margin-top:10px"><button class="btn btn-contorno btn-largo" data-clique="formCliente(\''+c.id+'\')">Editar dados</button>';
  html += '<button class="btn btn-contorno btn-pequeno" style="color:var(--alert);border-color:#F1D5CD" data-clique="excluirCliente(\''+c.id+'\')">Excluir</button></div>';
  abrirModal(html);
}
function marcarParcela(atId, indice, clienteId){
  const a = estado.atendimentos.find(x=>x.id===atId); if(!a) return;
  const parc = parcelasDe(a);
  if(!Array.isArray(a.parcelas) || !a.parcelas.length) a.parcelas = parc;
  a.parcelas[indice].pago = true; a.parcelas[indice].dataPagamento = isoDeData(hoje());
  if(quitado(a)) marcarEtapa(a.clienteId,'pagou');
  salvar(); verCliente(clienteId);
}
function relatorioCliente(clienteId){
  const c = estado.clientes.find(x=>x.id===clienteId); if(!c) return;
  const hist = atendimentosDe(clienteId).slice().sort((a,b)=>a.data.localeCompare(b.data));
  const t = totaisCliente(clienteId);
  const neg = (estado.config.negocio && estado.config.negocio.nome) ? estado.config.negocio.nome : 'Meu negócio';
  let linhas = '';
  hist.forEach(a=>{ const aberto = valorAberto(a); let pag;
    if(ehParcelado(a)){ const parc=parcelasDe(a); const pagas=parc.filter(p=>p.pago).length; pag = 'Parcelado '+pagas+' de '+parc.length; }
    else if(aberto>=0.005) pag = 'A receber'; else pag = escapar(a.formaPagamento||'Pago');
    linhas += '<tr><td>'+formatarData(a.data)+'</td><td>'+escapar(a.servico)+'</td><td>'+pag+'</td><td class="v">'+brl.format(+a.valor||0)+'</td></tr>'; });
  if(hist.length===0) linhas = '<tr><td colspan="4" style="color:#999;padding:14px 6px">Nenhum atendimento registrado.</td></tr>';
  let html = '<div class="rel-doc"><div class="rel-cabe"><div class="neg">'+escapar(neg)+'</div><div class="tt">Relatório de atendimentos</div></div>';
  html += '<div class="rel-cliente"><strong>Cliente:</strong> '+escapar(c.nome)+(c.telefone?('<br><strong>Telefone:</strong> '+escapar(c.telefone)):'')+'<br><strong>Emitido em:</strong> '+formatarData(isoDeData(hoje()))+'</div>';
  html += '<table class="rel-tabela"><thead><tr><th>Data</th><th>Serviço</th><th>Pagamento</th><th style="text-align:right">Valor</th></tr></thead><tbody>'+linhas+'</tbody></table>';
  html += '<div class="rel-totais"><div class="lin"><span>Atendimentos</span><span>'+t.qtd+'</span></div><div class="lin"><span>Total geral</span><span>'+brl.format(t.total)+'</span></div><div class="lin"><span>Já recebido</span><span>'+brl.format(t.recebido)+'</span></div><div class="lin forte"><span>A receber</span><span class="'+(t.aReceber>0?'rel-areceber':'')+'">'+brl.format(t.aReceber)+'</span></div></div></div>';
  html += '<div id="rel-acoes"><button class="btn btn-primario" data-clique="window.print()">Imprimir ou salvar em PDF</button>';
  if(c.telefone && t.aReceber>0){ const msg = 'Olá '+c.nome.split(' ')[0]+', segue o resumo dos seus atendimentos. Valor a receber de '+brl.format(t.aReceber)+'. Qualquer dúvida estou à disposição.'; html += '<a class="btn wpp" href="'+linkWhatsapp(c.telefone,msg)+'" target="_blank" rel="noopener">Enviar no WhatsApp</a>'; }
  html += '<button class="btn btn-contorno" data-clique="fecharRelatorio()">Fechar</button></div>';
  const ov = document.getElementById('relatorio-overlay'); ov.innerHTML = html; ov.style.display='block'; document.body.style.overflow='hidden'; fecharModal(); window.scrollTo(0,0);
}
function fecharRelatorio(){ const ov = document.getElementById('relatorio-overlay'); ov.style.display='none'; ov.innerHTML=''; document.body.style.overflow=''; }
function excluirCliente(clienteId){
  if(!confirm('Excluir esta cliente e todo o histórico dela? Esta ação não pode ser desfeita.')) return;
  estado.clientes = estado.clientes.filter(c=>c.id!==clienteId);
  estado.atendimentos = estado.atendimentos.filter(a=>a.clienteId!==clienteId);
  estado.agendamentos = estado.agendamentos.filter(a=>a.clienteId!==clienteId);
  salvar(); fecharModal(); renderizar();
}

function formCliente(clienteId){
  const c = clienteId ? estado.clientes.find(x=>x.id===clienteId) : null;
  let html = '<div class="modal-cabe"><h2>'+(c?'Editar cliente':'Nova cliente')+'</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div class="campo"><label>Nome completo</label><input id="f-nome" value="'+escapar(c?c.nome:'')+'" placeholder="Nome da cliente"></div>';
  html += '<div class="campo"><label>Telefone com WhatsApp</label><input id="f-tel" type="tel" inputmode="tel" value="'+escapar(c?c.telefone:'')+'" placeholder="21 99999-9999"></div>';
  const aDia = c&&c.aniversario ? diaAniversario(c.aniversario) : '';
  const aMes = c&&c.aniversario ? mesAniversario(c.aniversario) : '';
  let optDia = '<option value="">Dia</option>'; for(let d=1;d<=31;d++){ optDia += '<option value="'+d+'"'+(aDia===d?' selected':'')+'>'+d+'</option>'; }
  let optMes = '<option value="">Mês</option>'; meses().forEach((nm,i)=>{ optMes += '<option value="'+(i+1)+'"'+(aMes===(i+1)?' selected':'')+'>'+nm+'</option>'; });
  html += '<div class="campo"><label>Aniversário</label><div class="dois"><select id="f-aniv-dia">'+optDia+'</select><select id="f-aniv-mes">'+optMes+'</select></div></div>';
  html += '<div class="campo"><label>Conheceu por</label><input id="f-origem" value="'+escapar(c?c.origem:'')+'" placeholder="Indicação, Instagram"></div>';
  html += '<div class="campo"><label>Observações</label><textarea id="f-obs" placeholder="Preferências, alergias, cuidados especiais">'+escapar(c?c.observacoes:'')+'</textarea></div>';
  html += '<button class="btn btn-primario btn-largo" data-clique="salvarCliente('+(c?'\''+c.id+'\'':'null')+')">Salvar cliente</button>';
  abrirModal(html);
  setTimeout(()=>{const el=document.getElementById('f-nome');if(el)el.focus();},60);
}
function montarAniversario(){ const d = document.getElementById('f-aniv-dia').value; const m = document.getElementById('f-aniv-mes').value; if(!d || !m) return ''; return String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'); }
let clientePendente = null;
function salvarCliente(clienteId){
  const nome = document.getElementById('f-nome').value.trim();
  if(!nome){ alert('Informe o nome da cliente.'); return; }
  const dados = { nome, telefone: document.getElementById('f-tel').value.trim(), aniversario: montarAniversario(), origem: document.getElementById('f-origem').value.trim(), observacoes: document.getElementById('f-obs').value.trim() };
  if(clienteId){ const c = estado.clientes.find(x=>x.id===clienteId); Object.assign(c, dados); salvar(); fecharModal(); verCliente(clienteId); return; }
  const existente = acharClienteExistente(dados.nome, dados.telefone);
  if(existente){ clientePendente = dados; avisarDuplicado(existente); return; }
  finalizarNovoCliente(dados);
}
function finalizarNovoCliente(dados){ dados.id = id(); dados.dataCadastro = isoDeData(hoje()); estado.clientes.push(dados); salvar(); fecharModal(); renderizar(); }
function acharClienteExistente(nome, tel){ const n = semAcento(nome); const t = (tel||'').replace(/\D/g,''); return estado.clientes.find(c => semAcento(c.nome)===n || (t && (c.telefone||'').replace(/\D/g,'')===t)); }
function avisarDuplicado(existente){
  let html = '<div class="modal-cabe"><h2>Contato já existe</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div class="obs-box">Já existe um cadastro com esse nome ou telefone, de '+escapar(existente.nome)+'.</div>';
  html += '<button class="btn btn-primario btn-largo" style="margin-bottom:10px" data-clique="fecharModal();verCliente(\''+existente.id+'\')">Abrir cadastro existente</button>';
  html += '<button class="btn btn-contorno btn-largo" data-clique="cadastrarMesmoAssim()">Cadastrar assim mesmo</button>';
  abrirModal(html);
}
function cadastrarMesmoAssim(){ if(clientePendente){ finalizarNovoCliente(clientePendente); clientePendente = null; } }

function formAtendimento(clienteId, preData, preServico){
  const c = estado.clientes.find(x=>x.id===clienteId);
  let html = '<div class="modal-cabe"><h2>Novo atendimento</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div style="font-size:14px;color:var(--muted);margin-bottom:14px">Cliente: <strong style="color:var(--ink)">'+escapar(c.nome)+'</strong></div>';
  html += '<div class="dois"><div class="campo"><label>Data</label><input id="a-data" type="date" value="'+(preData||isoDeData(hoje()))+'"></div>';
  html += '<div class="campo"><label>Valor</label><input id="a-valor" type="number" inputmode="decimal" step="0.01" placeholder="0,00"></div></div>';
  html += '<div class="campo"><label>Serviço</label><select id="a-serv">';
  estado.config.servicos.forEach(s=>{ html += '<option'+(preServico===s.nome?' selected':'')+'>'+escapar(s.nome)+'</option>'; });
  html += '</select></div>';
  html += '<div class="dois"><div class="campo"><label>Forma de pagamento</label><select id="a-pag"><option>Pix</option><option>Dinheiro</option><option>Cartão de débito</option><option>Cartão de crédito</option></select></div>';
  html += '<div class="campo"><label>Situação</label><select id="a-status" data-mudanca="alternarParcelas()"><option value="pago">Pago</option><option value="aReceber">A receber</option><option value="parcelado">Parcelado</option></select></div></div>';
  html += '<div id="bloco-parcelas" style="display:none"><div class="dois"><div class="campo"><label>Número de parcelas</label><input id="a-nparcelas" type="number" min="2" value="2"></div>';
  html += '<div class="campo" style="display:flex;align-items:flex-end;padding-bottom:12px"><label style="display:flex;align-items:center;gap:8px;margin:0;font-weight:500"><input type="checkbox" id="a-primeira" style="width:auto;margin:0"> Primeira parcela já paga</label></div></div>';
  html += '<p style="font-size:12.5px;color:var(--muted);margin-top:-4px;margin-bottom:12px">O valor é dividido em partes iguais com vencimento mês a mês.</p></div>';
  html += '<div class="campo"><label>Observações</label><textarea id="a-obs" placeholder="Detalhes do atendimento"></textarea></div>';
  html += '<button class="btn btn-primario btn-largo" data-clique="salvarAtendimento(\''+clienteId+'\')">Registrar atendimento</button>';
  abrirModal(html);
}
function alternarParcelas(){ const st = document.getElementById('a-status').value; document.getElementById('bloco-parcelas').style.display = (st==='parcelado')?'block':'none'; }
function salvarAtendimento(clienteId){
  const data = document.getElementById('a-data').value || isoDeData(hoje());
  const valor = parseFloat(document.getElementById('a-valor').value)||0;
  const st = document.getElementById('a-status').value;
  let parcelas;
  if(st==='parcelado'){ let n = parseInt(document.getElementById('a-nparcelas').value)||2; if(n<2) n=2; parcelas = gerarParcelas(valor, n, data, document.getElementById('a-primeira').checked); }
  else if(st==='aReceber'){ parcelas = [{valor, vencimento:data, pago:false, dataPagamento:null}]; }
  else { parcelas = [{valor, vencimento:data, pago:true, dataPagamento:data}]; }
  const at = { id:id(), clienteId, data, servico: document.getElementById('a-serv').value, valor, formaPagamento: document.getElementById('a-pag').value, parcelas, observacoes: document.getElementById('a-obs').value.trim() };
  estado.atendimentos.push(at);
  marcarEtapa(clienteId, quitado(at) ? 'pagou' : 'para_pagar');
  salvar(); fecharModal(); verCliente(clienteId);
}

function renderAgenda(){
  const alvo = document.getElementById('tela-agenda');
  const futuros = estado.agendamentos.filter(a=>a.status==='marcado' && a.data>=isoDeData(hoje())).sort((a,b)=>(a.data+a.horario).localeCompare(b.data+b.horario));
  let html = '';
  if(estado.clientes.length===0 && estado.agendamentos.length===0){ html += vazioBoasVindas(); alvo.innerHTML = html; return; }
  html += barraListaEspera();
  if(futuros.length===0){ html += '<div class="vazio"><div class="icone"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v3M16 3v3"/></svg></div><p>Nenhum atendimento marcado.<br>Toque no botão de mais para agendar.</p><button class="btn btn-primario" data-clique="formAgendamento()">Novo agendamento</button></div>'; alvo.innerHTML = html; return; }
  const grupos = {}; futuros.forEach(a=>{ (grupos[a.data]=grupos[a.data]||[]).push(a); });
  Object.keys(grupos).sort().forEach(data=>{
    const d = dataDeIso(data);
    const diaNome = data===isoDeData(hoje()) ? 'hoje' : (data===amanhaIso() ? 'amanhã' : diasSemana()[d.getDay()]);
    const rotulo = diaNome.charAt(0).toUpperCase()+diaNome.slice(1)+', '+d.getDate()+' de '+meses()[d.getMonth()];
    html += '<div class="dia-grupo"><div class="dia-cabe">'+rotulo+'</div>';
    grupos[data].forEach(a=>{
      const doSite = ehAgendamentoDoSite(a);
      const infoAcao = doSite ? 'verAgendamentoSite(\''+a.id+'\')' : 'verCliente(\''+a.clienteId+'\')';
      const botaoAcao = doSite ? 'registrarDoSite(\''+a.id+'\')' : 'concluirAgendamento(\''+a.id+'\')';
      const tag = doSite ? ' <span class="selo pendente" style="font-size:10px">pela página</span>' : '';
      html += '<div class="agenda-item"><div class="agenda-hora">'+(a.horario||'--')+'</div>';
      html += '<div class="agenda-info" data-clique="'+infoAcao+'"><div class="n">'+escapar(nomeDoAgendamento(a))+tag+'</div><div class="s">'+escapar(a.servico||'')+'</div></div>';
      if(!doSite && a.data===amanhaIso()) html += '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;align-self:center">'+seloConfirmacao(a)+'</div>';
      html += '<div class="agenda-botoes"><button class="agenda-acao" data-clique="'+botaoAcao+'">Registrar</button><button class="agenda-desmarcar" data-clique="desmarcarAgendamento(\''+a.id+'\')">Desmarcar</button></div></div>';
    });
    html += '</div>';
  });
  alvo.innerHTML = html;
}
function formAgendamento(){
  if(estado.clientes.length===0){ alert('Cadastre uma cliente primeiro.'); return; }
  let html = '<div class="modal-cabe"><h2>Novo agendamento</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div class="campo"><label>Cliente</label><select id="g-cliente">';
  estado.clientes.slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).forEach(c=>{ html += '<option value="'+c.id+'">'+escapar(c.nome)+'</option>'; });
  html += '</select></div>';
  html += '<div class="dois"><div class="campo"><label>Data</label><input id="g-data" type="date" value="'+isoDeData(hoje())+'"></div>';
  html += '<div class="campo"><label>Horário</label><input id="g-hora" type="time"></div></div>';
  html += '<div class="campo"><label>Serviço</label><select id="g-serv">';
  estado.config.servicos.forEach(s=>{ html += '<option>'+escapar(s.nome)+'</option>'; });
  html += '</select></div>';
  html += '<button class="btn btn-primario btn-largo" data-clique="salvarAgendamento()">Salvar agendamento</button>';
  abrirModal(html);
}
function salvarAgendamento(){
  const ag = { id:id(), clienteId: document.getElementById('g-cliente').value, data: document.getElementById('g-data').value || isoDeData(hoje()), horario: document.getElementById('g-hora').value, servico: document.getElementById('g-serv').value, status:'marcado' };
  estado.agendamentos.push(ag);
  if(ag.clienteId) marcarEtapa(ag.clienteId, 'marcou');
  salvar(); fecharModal(); renderizar();
}
function concluirAgendamento(agId){ const ag = estado.agendamentos.find(a=>a.id===agId); if(!ag) return; ag.status='concluido'; salvar(); formAtendimento(ag.clienteId, ag.data, ag.servico); }

function nomeCliente(cid){ const c=estado.clientes.find(x=>x.id===cid); return c?c.nome:'Cliente'; }
function dadosMes(ano, mes){
  const doMes = estado.atendimentos.filter(a=>{ const d=dataDeIso(a.data); return d && d.getFullYear()===ano && d.getMonth()===mes; }).sort((a,b)=>a.data.localeCompare(b.data));
  const faturamento = doMes.reduce((s,a)=>s+(+a.valor||0),0);
  const recebido = doMes.reduce((s,a)=>s+valorPago(a),0);
  const aReceber = doMes.reduce((s,a)=>s+valorAberto(a),0);
  const qtd = doMes.length; const ticket = qtd?faturamento/qtd:0;
  const porServico = {}; doMes.forEach(a=>{ porServico[a.servico]=(porServico[a.servico]||0)+(+a.valor||0); });
  const mapa = {}; doMes.forEach(a=>{ (mapa[a.clienteId]=mapa[a.clienteId]||{qtd:0,total:0}); mapa[a.clienteId].qtd++; mapa[a.clienteId].total+=(+a.valor||0); });
  const atendidas = Object.entries(mapa).map(([cid,v])=>({cid,nome:nomeCliente(cid),qtd:v.qtd,total:v.total})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  const pagos = doMes.filter(a=>quitado(a));
  const pendentes = doMes.filter(a=>valorAberto(a)>=0.005).map(a=>{ const pend = parcelasDe(a).map((p,i)=>({i,valor:p.valor,vencimento:p.vencimento,pago:p.pago})).filter(p=>!p.pago); return {a, pend, aberto:valorAberto(a)}; });
  return {doMes, faturamento, recebido, aReceber, qtd, ticket, porServico, atendidas, pagos, pendentes};
}
function renderFinanceiro(){
  const alvo = document.getElementById('tela-financeiro');
  const ref = estado.mesFinanceiro; const ano = ref.getFullYear(), mes = ref.getMonth();
  const D = dadosMes(ano, mes);
  let html = '<div class="mes-nav"><button data-clique="mudarMes(-1)">‹</button><div class="rotulo">'+meses()[mes]+' de '+ano+'</div><button data-clique="mudarMes(1)">›</button></div>';
  html += '<div class="metricas"><div class="metrica destaque"><div class="rot">Faturamento do mês</div><div class="val">'+brl.format(D.faturamento)+'</div></div>';
  html += '<div class="metrica"><div class="rot">Atendimentos</div><div class="val">'+D.qtd+'</div></div>';
  html += '<div class="metrica"><div class="rot">Ticket médio</div><div class="val">'+brl.format(D.ticket)+'</div></div>';
  html += '<div class="metrica"><div class="rot">Recebido no mês</div><div class="val" style="color:var(--sage)">'+brl.format(D.recebido)+'</div></div>';
  html += '<div class="metrica"><div class="rot">A receber no mês</div><div class="val" style="color:'+(D.aReceber>0?'var(--alert)':'var(--ink)')+'">'+brl.format(D.aReceber)+'</div></div></div>';
  html += '<button class="btn btn-primario btn-largo" style="margin-bottom:16px" data-clique="relatorioMensal('+ano+','+mes+')">Gerar relatório mensal</button>';
  const aReceberGeral = estado.atendimentos.reduce((s,a)=>s+valorAberto(a),0);
  if(aReceberGeral>0.005){ html += '<div class="card" style="border-color:#F1D5CD;background:#FBF3F0"><div style="display:flex;justify-content:space-between;align-items:center"><div><div style="font-size:12.5px;color:var(--alert);font-weight:600">Total a receber</div><div style="font-size:12px;color:var(--muted);margin-top:2px">Somando todas as clientes e todos os meses</div></div><div style="font-family:var(--font-display);font-size:24px;font-weight:700;color:var(--alert)">'+brl.format(aReceberGeral)+'</div></div></div>'; }
  html += '<div class="card"><div class="card-titulo">Atendidas no mês'; if(D.atendidas.length) html += '<span class="conta">'+D.atendidas.length+'</span>'; html += '</div>';
  if(D.atendidas.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Nenhum atendimento neste mês.</p>'; }
  else D.atendidas.forEach(x=>{ html += '<div class="linha" data-clique="verCliente(\''+x.cid+'\')"><div class="avatar">'+escapar(iniciais(x.nome).toUpperCase())+'</div><div class="linha-info"><div class="linha-nome">'+escapar(x.nome)+'</div><div class="linha-det">'+x.qtd+(x.qtd>1?' atendimentos':' atendimento')+'</div></div><div class="linha-lado"><strong>'+brl.format(x.total)+'</strong></div></div>'; });
  html += '</div>';
  html += '<div class="card"><div class="card-titulo">Já pagaram'; if(D.pagos.length) html += '<span class="conta">'+D.pagos.length+'</span>'; html += '</div>';
  if(D.pagos.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Nenhum atendimento quitado neste mês.</p>'; }
  else D.pagos.forEach(a=>{ html += '<div class="linha" data-clique="verCliente(\''+a.clienteId+'\')"><div class="linha-info"><div class="linha-nome">'+escapar(nomeCliente(a.clienteId))+'</div><div class="linha-det">'+escapar(a.servico)+' · '+formatarData(a.data)+'</div></div><div class="linha-lado"><span class="hist-valor" style="color:var(--sage)">'+brl.format(+a.valor||0)+'</span></div></div>'; });
  html += '</div>';
  html += '<div class="card"><div class="card-titulo">Falta pagar'; if(D.pendentes.length) html += '<span class="conta">'+D.pendentes.length+'</span>'; html += '</div>';
  if(D.pendentes.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Não há valores pendentes deste mês.</p>'; }
  else D.pendentes.forEach(item=>{ const a = item.a;
    html += '<div style="padding:11px 4px;border-bottom:1px solid var(--line);cursor:pointer" data-clique="verCliente(\''+a.clienteId+'\')"><div style="display:flex;justify-content:space-between;align-items:baseline"><div class="linha-nome">'+escapar(nomeCliente(a.clienteId))+'</div><strong style="color:var(--alert)">'+brl.format(item.aberto)+'</strong></div>';
    html += '<div class="linha-det" style="margin-bottom:6px">'+escapar(a.servico)+' · '+formatarData(a.data)+(item.pend.length>1||ehParcelado(a)?(' · parcelado'):'')+'</div>';
    item.pend.forEach(p=>{ html += '<div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--muted);padding:2px 0"><span>'+(ehParcelado(a)?('Parcela '+(p.i+1)):'Valor')+' · vence '+formatarData(p.vencimento)+'</span><span>'+brl.format(+p.valor||0)+'</span></div>'; });
    html += '</div>'; });
  html += '</div>';
  const lista = Object.entries(D.porServico).sort((a,b)=>b[1]-a[1]);
  html += '<div class="card"><div class="card-titulo">Faturamento por serviço</div>';
  if(lista.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Nenhum atendimento registrado neste mês.</p>'; }
  else { const maior = lista[0][1]||1; lista.forEach(([serv,val])=>{ const pct = Math.round(val/maior*100); html += '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:4px"><span>'+escapar(serv)+'</span><strong>'+brl.format(val)+'</strong></div><div style="height:8px;background:var(--rose-soft);border-radius:8px;overflow:hidden"><div style="height:100%;width:'+pct+'%;background:var(--espresso);border-radius:8px"></div></div></div>'; }); }
  html += '</div>';
  alvo.innerHTML = html;
}
function mudarMes(delta){ const d = estado.mesFinanceiro; estado.mesFinanceiro = new Date(d.getFullYear(), d.getMonth()+delta, 1); renderFinanceiro(); }
function relatorioMensal(ano, mes){
  const D = dadosMes(ano, mes);
  const neg = (estado.config.negocio && estado.config.negocio.nome) ? estado.config.negocio.nome : 'Meu negócio';
  const mesRef = meses()[mes]+' de '+ano;
  let linhas = '';
  D.doMes.forEach(a=>{ let pag; if(ehParcelado(a)){ const parc=parcelasDe(a); pag='Parcelado '+parc.filter(p=>p.pago).length+' de '+parc.length; } else if(valorAberto(a)>=0.005) pag='A receber'; else pag=escapar(a.formaPagamento||'Pago'); linhas += '<tr><td>'+formatarData(a.data)+'</td><td>'+escapar(nomeCliente(a.clienteId))+'</td><td>'+escapar(a.servico)+'</td><td>'+pag+'</td><td class="v">'+brl.format(+a.valor||0)+'</td></tr>'; });
  if(D.doMes.length===0) linhas = '<tr><td colspan="5" style="color:#999;padding:14px 6px">Nenhum atendimento neste mês.</td></tr>';
  let pend = '';
  D.pendentes.forEach(item=>{ const a=item.a; item.pend.forEach(p=>{ pend += '<tr><td>'+escapar(nomeCliente(a.clienteId))+'</td><td>'+escapar(a.servico)+'</td><td>'+(ehParcelado(a)?('Parcela '+(p.i+1)+' de '+parcelasDe(a).length):'Valor único')+'</td><td>'+formatarData(p.vencimento)+'</td><td class="v">'+brl.format(+p.valor||0)+'</td></tr>'; }); });
  let html = '<div class="rel-doc"><div class="rel-cabe"><div class="neg">'+escapar(neg)+'</div><div class="tt">Relatório mensal · '+mesRef+'</div></div>';
  html += '<div class="rel-totais" style="width:100%;margin-bottom:20px"><div class="lin"><span>Atendimentos</span><span>'+D.qtd+'</span></div><div class="lin"><span>Faturamento do mês</span><span>'+brl.format(D.faturamento)+'</span></div><div class="lin"><span>Ticket médio</span><span>'+brl.format(D.ticket)+'</span></div><div class="lin"><span>Já recebido</span><span>'+brl.format(D.recebido)+'</span></div><div class="lin forte"><span>A receber</span><span class="'+(D.aReceber>0?'rel-areceber':'')+'">'+brl.format(D.aReceber)+'</span></div></div>';
  html += '<h3 style="font-size:16px;color:var(--ink);margin:10px 0 8px">Atendimentos do mês</h3><table class="rel-tabela"><thead><tr><th>Data</th><th>Cliente</th><th>Serviço</th><th>Pagamento</th><th style="text-align:right">Valor</th></tr></thead><tbody>'+linhas+'</tbody></table>';
  if(pend){ html += '<h3 style="font-size:16px;color:var(--ink);margin:16px 0 8px">Valores a receber e parcelas</h3><table class="rel-tabela"><thead><tr><th>Cliente</th><th>Serviço</th><th>Parcela</th><th>Vencimento</th><th style="text-align:right">Valor</th></tr></thead><tbody>'+pend+'</tbody></table>'; }
  html += '</div><div id="rel-acoes"><button class="btn btn-primario" data-clique="window.print()">Imprimir ou salvar em PDF</button><button class="btn btn-contorno" data-clique="fecharRelatorio()">Fechar</button></div>';
  const ov = document.getElementById('relatorio-overlay'); ov.innerHTML = html; ov.style.display='block'; document.body.style.overflow='hidden'; window.scrollTo(0,0);
}

function vazioBoasVindas(){
  return '<div class="vazio"><div class="icone"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><path d="M16 6.5a3 3 0 0 1 0 5.5"/></svg></div>'
    +'<p>Bem-vinda ao seu CRM.<br>Comece cadastrando a sua primeira cliente.</p>'
    +'<button class="btn btn-primario" data-clique="formCliente()">Cadastrar cliente</button></div>';
}

/* ============================================================ AJUSTES ============================================================ */
function abrirAjustes(){
  let html = '<div class="modal-cabe"><h2>Ajustes</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div class="bloco-ajuste"><h3>Serviços e retorno</h3><p style="font-size:13px;color:var(--muted);margin-bottom:8px">Defina de quantos em quantos dias cada serviço costuma pedir retorno.</p>';
  estado.config.servicos.forEach((s,i)=>{ html += '<div class="serv-linha"><div class="nome">'+escapar(s.nome)+'</div><div class="dias">'+s.diasRetorno+' dias</div><button class="rem" data-clique="removerServico('+i+')">×</button></div>'; });
  html += '<div class="dois" style="margin-top:12px"><div class="campo" style="margin-bottom:0"><input id="s-nome" placeholder="Nome do serviço"></div><div class="campo" style="margin-bottom:0"><input id="s-dias" type="number" placeholder="Dias"></div></div>';
  html += '<button class="btn btn-suave btn-pequeno btn-largo" style="margin-top:10px" data-clique="adicionarServico()">Adicionar serviço</button></div>';
  html += '<div class="bloco-ajuste"><h3>Reativação de clientes</h3><p style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Quem não vem há esse número de dias entra sozinha na lista para reativar.</p><div class="dois"><div class="campo"><label>Primeira faixa, em dias</label><input type="number" min="1" value="'+(estado.config.reativacao1||30)+'" data-mudanca="salvarReativacao(1, this.value)"></div><div class="campo"><label>Segunda faixa, em dias</label><input type="number" min="1" value="'+(estado.config.reativacao2||60)+'" data-mudanca="salvarReativacao(2, this.value)"></div></div></div>';
  html += '<div class="bloco-ajuste"><h3>Pedido de avaliação</h3><div class="campo"><label>Link para a cliente avaliar o atendimento</label><input type="url" value="'+escapar(estado.config.linkAvaliacao||'')+'" placeholder="Link do Google, do Instagram ou de um formulário" data-mudanca="salvarLinkAvaliacao(this.value)"></div><p style="font-size:12.5px;color:var(--muted)">Esse link entra no lugar de [link] na mensagem de avaliação.</p></div>';
  html += '<div class="bloco-ajuste"><h3>Mensagens prontas</h3><p style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Textos de reativação, retorno, confirmação, vaga da lista de espera e avaliação, que abrem já escritos no WhatsApp.</p><button class="btn btn-suave btn-largo btn-pequeno" data-clique="modalMensagensProntas()">Editar mensagens prontas</button></div>';
  html += '<div class="bloco-ajuste"><h3>Tela inicial</h3><p style="font-size:12.5px;color:var(--muted);margin-bottom:8px">Escolha o que aparece quando você abre o aplicativo.</p>';
  const ti = telaInicialConfig();
  html += '<div class="campo"><select id="s-telainicial" data-mudanca="salvarTelaInicial(this.value)">';
  [['painel','Painel do dia, retornos e aniversários'],['hub','Três botões, cadastrar, agenda e buscar'],['agenda','Agenda de hoje'],['buscar','Buscar cliente'],['cadastro','Cadastro rápido de cliente']].forEach(o=>{ html += '<option value="'+o[0]+'"'+(ti===o[0]?' selected':'')+'>'+o[1]+'</option>'; });
  html += '</select></div></div>';
  html += '<div class="bloco-ajuste"><h3>Seus dados</h3><div class="campo"><label>Nome do seu negócio</label><input id="s-negocio" value="'+escapar((estado.config.negocio&&estado.config.negocio.nome)||'')+'" placeholder="Como aparece no relatório" data-mudanca="salvarNegocio(this.value)"></div><p style="font-size:12.5px;color:var(--muted)">Esse nome aparece no topo do relatório que você envia para a cliente.</p></div>';
  html += '<div class="bloco-ajuste"><h3>Mensagens de aniversário</h3><p style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Textos prontos que abrem no WhatsApp ao parabenizar. Use [nome] onde entra o primeiro nome da cliente.</p><button class="btn btn-suave btn-largo btn-pequeno" data-clique="modalMensagens()">Editar mensagens de aniversário</button></div>';
  html += '<div class="bloco-ajuste"><h3>Importar clientes de planilha</h3><p style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Suba um arquivo CSV com as colunas nome, telefone, aniversario, origem e observacoes. Só o nome é obrigatório. Contatos que já existem são atualizados.</p>';
  html += '<button class="btn btn-suave btn-largo btn-pequeno" style="margin-bottom:8px" data-clique="baixarModeloCSV()">Baixar planilha modelo</button>';
  html += '<label class="btn btn-primario btn-largo btn-pequeno">Importar planilha CSV<input type="file" accept=".csv,text/csv" style="display:none" data-mudanca="importarClientesPlanilha(event)"></label></div>';
  html += '<div class="bloco-ajuste"><h3>Outros</h3><button class="btn btn-contorno btn-largo btn-pequeno" style="margin-bottom:8px" data-clique="carregarExemplos()">Carregar dados de exemplo</button><button class="btn btn-contorno btn-largo btn-pequeno" style="color:var(--alert);border-color:#F1D5CD" data-clique="limparTudo()">Apagar todos os dados</button></div>';
  abrirModal(html);
}
function adicionarServico(){ const nome = document.getElementById('s-nome').value.trim(); const dias = parseInt(document.getElementById('s-dias').value)||21; if(!nome){ alert('Informe o nome do serviço.'); return; } estado.config.servicos.push({nome, diasRetorno:dias}); salvar(); abrirAjustes(); }
function removerServico(i){ estado.config.servicos.splice(i,1); salvar(); abrirAjustes(); }
function salvarLimite(v){ estado.config.diasSemRetorno = parseInt(v)||45; salvar(); }
function salvarNegocio(v){ if(!estado.config.negocio) estado.config.negocio={nome:'',telefone:''}; estado.config.negocio.nome = v.trim(); salvar(); }
function salvarTelaInicial(v){ estado.config.telaInicial = v; salvar(); fecharModal(); aplicarTelaInicial(); }

function avisoExportacao(){ return 'Atenção: o arquivo tem nomes e telefones das suas clientes. Guarde em um lugar com senha e evite enviar por grupos.'; }
function exportarDados(){
  alert(avisoExportacao());
  const dados = { versao:2, exportadoEm:new Date().toISOString(), clientes:estado.clientes, atendimentos:estado.atendimentos, agendamentos:estado.agendamentos, espera:estado.espera, config:estado.config };
  const blob = new Blob([JSON.stringify(dados,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'backup crm '+isoDeData(hoje())+'.json'; a.click(); URL.revokeObjectURL(url);
}
function importarDados(ev){
  const arq = ev.target.files[0]; if(!arq) return;
  const leitor = new FileReader();
  leitor.onload = e=>{ try{ const d = JSON.parse(e.target.result); if(!confirm('Isso vai substituir todos os dados atuais pelos do arquivo. Deseja continuar?')) return; estado.clientes = d.clientes||[]; estado.atendimentos = d.atendimentos||[]; estado.agendamentos = d.agendamentos||[]; estado.espera = d.espera||[]; estado.config = Object.assign(configPadrao(), d.config||{}); salvar(); fecharModal(); renderizar(); alert('Dados importados com sucesso.'); }catch(err){ alert('Não foi possível ler o arquivo. Verifique se é um backup válido.'); } };
  leitor.readAsText(arq);
}

function parseCSV(texto){
  const primeira = (texto.split(/\r?\n/)[0]||'');
  const cont = { ';':primeira.split(';').length, ',':primeira.split(',').length, '\t':primeira.split('\t').length };
  let delim = ','; if(cont[';']>=cont[','] && cont[';']>=cont['\t']) delim=';'; else if(cont['\t']>cont[',']) delim='\t';
  const linhas=[]; let campo='', linha=[], aspas=false;
  for(let i=0;i<texto.length;i++){ const ch=texto[i];
    if(aspas){ if(ch==='"'){ if(texto[i+1]==='"'){ campo+='"'; i++; } else aspas=false; } else campo+=ch; }
    else { if(ch==='"') aspas=true; else if(ch===delim){ linha.push(campo); campo=''; } else if(ch==='\n'){ linha.push(campo); linhas.push(linha); linha=[]; campo=''; } else if(ch!=='\r') campo+=ch; }
  }
  if(campo.length||linha.length){ linha.push(campo); linhas.push(linha); }
  return linhas;
}
function acharColuna(headers, aliases){ for(let i=0;i<headers.length;i++){ if(aliases.includes(semAcento(headers[i]))) return i; } return -1; }
function parseAniversarioCelula(v){
  if(!v) return ''; v = String(v).trim();
  let m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.]\d{2,4})?$/);
  if(m){ const dia=+m[1], mes=+m[2]; if(mes>=1&&mes<=12&&dia>=1&&dia<=31) return String(mes).padStart(2,'0')+'-'+String(dia).padStart(2,'0'); }
  let m2 = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if(m2){ const mes=+m2[2], dia=+m2[3]; if(mes>=1&&mes<=12) return String(mes).padStart(2,'0')+'-'+String(dia).padStart(2,'0'); }
  return '';
}
function importarClientesPlanilha(ev){
  const arq = ev.target.files[0]; if(!arq) return;
  const leitor = new FileReader();
  leitor.onload = e=>{
    const linhas = parseCSV(e.target.result).filter(l=>l.some(c=>c&&c.trim())); ev.target.value='';
    if(linhas.length<2){ alert('A planilha parece vazia ou sem cabeçalho. A primeira linha precisa ter os títulos das colunas.'); return; }
    const headers = linhas[0];
    const iNome = acharColuna(headers,['nome','cliente','nome completo','nome da cliente']);
    const iTel = acharColuna(headers,['telefone','celular','whatsapp','fone','tel','contato']);
    const iAniv = acharColuna(headers,['aniversario','nascimento','data de nascimento','aniv','data de aniversario','niver']);
    const iOrig = acharColuna(headers,['origem','como conheceu','indicacao','origem do contato']);
    const iObs = acharColuna(headers,['observacoes','obs','observacao','notas','anotacoes']);
    if(iNome<0){ alert('Não encontrei a coluna nome na planilha. A primeira linha precisa ter os títulos das colunas, com uma coluna chamada nome.'); return; }
    let novas=0, ignoradas=0; const duplicadas=new Set();
    for(let r=1;r<linhas.length;r++){ const l = linhas[r]; const nome = (l[iNome]||'').trim(); if(!nome){ ignoradas++; continue; }
      const tel = iTel>=0?(l[iTel]||'').trim():''; const aniv = iAniv>=0?parseAniversarioCelula(l[iAniv]||''):''; const orig = iOrig>=0?(l[iOrig]||'').trim():''; const obs = iObs>=0?(l[iObs]||'').trim():'';
      const existente = acharClienteExistente(nome, tel);
      if(existente){ existente.nome = nome; if(tel) existente.telefone = tel; if(aniv) existente.aniversario = aniv; if(orig) existente.origem = orig; if(obs) existente.observacoes = obs; duplicadas.add(existente.id); }
      else { estado.clientes.push({id:id(), nome, telefone:tel, aniversario:aniv, origem:orig, observacoes:obs, dataCadastro:isoDeData(hoje())}); novas++; }
    }
    salvar(); mostrarResultadoImportacao(novas, Array.from(duplicadas), ignoradas);
  };
  leitor.readAsText(arq,'UTF-8');
}
function mostrarResultadoImportacao(novas, duplicadas, ignoradas){
  let html = '<div class="modal-cabe"><h2>Importação concluída</h2><button class="fechar" data-clique="fecharModal();renderizar()">×</button></div>';
  html += '<div class="resumo-perfil"><div class="bloco"><div class="n" style="color:var(--sage)">'+novas+'</div><div class="l">novas</div></div><div class="bloco"><div class="n" style="color:var(--rose-strong)">'+duplicadas.length+'</div><div class="l">já existiam</div></div></div>';
  if(ignoradas>0) html += '<p style="font-size:13px;color:var(--muted);margin-bottom:12px">'+ignoradas+(ignoradas>1?' linhas sem nome foram ignoradas.':' linha sem nome foi ignorada.')+'</p>';
  if(duplicadas.length){ html += '<div class="obs-box">Estes contatos já existiam e foram atualizados. Toque para abrir o cadastro original.</div>'; duplicadas.forEach(cid=>{ const c=estado.clientes.find(x=>x.id===cid); if(c) html += linhaCliente(c,'<span class="selo emdia">atualizada</span>'); }); }
  html += '<button class="btn btn-primario btn-largo" style="margin-top:16px" data-clique="fecharModal();irPara(\'clientes\')">Ver todas as clientes</button>';
  abrirModal(html);
}
function baixarModeloCSV(){
  const linhas = [ 'nome;telefone;aniversario;origem;observacoes', 'Cliente Exemplo Um;21 90000-0091;15/03;Indicação;Cliente de cílios', 'Cliente Exemplo Dois;21 90000-0092;02/07;Instagram;Prefere horário da tarde' ];
  const blob = new Blob(['﻿'+linhas.join('\r\n')],{type:'text/csv;charset=utf-8'}); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'planilha modelo clientes.csv'; a.click(); URL.revokeObjectURL(url);
}
function modalMensagens(){
  const msgs = mensagensAniv();
  let html = '<div class="modal-cabe"><h2>Mensagens de aniversário</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<p style="font-size:12.5px;color:var(--muted);margin-bottom:14px">Use [nome] onde entra o primeiro nome da cliente. Deixe um texto em branco para remover.</p><div id="lista-msgs">';
  msgs.forEach((m,i)=>{ html += '<div class="campo"><label>Mensagem '+(i+1)+'</label><textarea class="msg-aniv" style="min-height:88px">'+escapar(m)+'</textarea></div>'; });
  html += '</div><button class="btn btn-suave btn-largo btn-pequeno" style="margin-bottom:10px" data-clique="adicionarCampoMensagem()">Adicionar mensagem</button><button class="btn btn-primario btn-largo" data-clique="salvarMensagens()">Salvar mensagens</button>';
  abrirModal(html);
}
function adicionarCampoMensagem(){ const lista = document.getElementById('lista-msgs'); const div = document.createElement('div'); div.className = 'campo'; div.innerHTML = '<label>Nova mensagem</label><textarea class="msg-aniv" style="min-height:88px" placeholder="Escreva a mensagem usando [nome]"></textarea>'; lista.appendChild(div); }
function salvarMensagens(){ const textos = Array.from(document.querySelectorAll('.msg-aniv')).map(t=>t.value.trim()).filter(t=>t); estado.config.mensagensAniversario = textos.length ? textos : mensagensAnivPadrao(); salvar(); fecharModal(); abrirAjustes(); }
function limparTudo(){ if(!confirm('Apagar todos os dados de clientes, atendimentos e agendamentos? Esta ação não pode ser desfeita.')) return; estado.clientes=[]; estado.atendimentos=[]; estado.agendamentos=[]; estado.espera=[]; estado.config=configPadrao(); salvar(); fecharModal(); renderizar(); }
function carregarExemplos(){
  if(estado.clientes.length && !confirm('Isso adiciona clientes de exemplo aos dados atuais. Continuar?')) return;
  const h = hoje(); const mesAtual = h.getMonth()+1;
  const dAtras = n=>{ const d=new Date(h); d.setDate(d.getDate()-n); return isoDeData(d); };
  const dFrente = n=>{ const d=new Date(h); d.setDate(d.getDate()+n); return isoDeData(d); };
  const mm = m=> ((m-1+12)%12)+1;
  const anivMMDD = (mes,dia)=> String(mes).padStart(2,'0')+'-'+String(dia).padStart(2,'0');
  const base = [
    ['Ana Beatriz Souza','21 90000-0001', mesAtual, 5, 'Indicação','Prefere horário da manhã', [['Extensão de cílios',20,'pago',180]]],
    ['Camila Ribeiro','21 90000-0002', mesAtual, 12, 'Instagram','Usar sempre a cola hipoalergênica', [['Manutenção de cílios',22,'aReceber',90],['Extensão de cílios',60,'pago',180]]],
    ['Juliana Martins','21 90000-0003', mesAtual, 24, 'Indicação','', [['Manicure',16,'pago',60]]],
    ['Patrícia Gomes','21 90000-0004', mm(mesAtual+1), 8, 'Google','Gosta de tons neutros', [['Design de sobrancelhas',25,'pago',70]]],
    ['Renata Ferreira','21 90000-0005', mm(mesAtual+2), 15, 'Instagram','', [['Limpeza de pele',12,'pago',150]]],
    ['Larissa Duarte','21 90000-0006', mm(mesAtual+3), 3, 'Indicação','Cliente antiga, sempre pontual', [['Massagem',18,'parcelado',240]]],
    ['Fernanda Lima','21 90000-0007', mm(mesAtual+4), 20, 'Indicação','', [['Drenagem linfática',9,'aReceber',110]]],
    ['Bruna Alves','21 90000-0008', mesAtual, 28, 'Instagram','Fez pacote de emagrecimento', [['Consulta de emagrecimento',8,'pago',130],['Consulta de emagrecimento',16,'pago',130]]],
    ['Tatiane Rocha','21 90000-0009', mm(mesAtual+5), 11, 'Google','', [['Depilação',50,'pago',90]]],
    ['Vanessa Pinto','21 90000-0010', mm(mesAtual+6), 6, 'Indicação','Não retorna faz um tempo', [['Manicure',70,'pago',55]]],
    ['Aline Castro','21 90000-0011', mm(mesAtual+7), 19, 'Instagram','', [['Pedicure',21,'pago',65],['Manicure',21,'aReceber',60]]],
    ['Débora Nunes','21 90000-0012', mesAtual, 30, 'Indicação','Prefere fim de tarde', [['Extensão de cílios',5,'pago',180]]]
  ];
  const criados = [];
  base.forEach(b=>{ const cid = id(); criados.push(cid);
    estado.clientes.push({id:cid, nome:b[0], telefone:b[1], aniversario:anivMMDD(b[2],b[3]), origem:b[4], observacoes:b[5], dataCadastro:dAtras(120)});
    b[6].forEach(at=>{ const servico=at[0], diasAtras=at[1], sit=at[2], valor=at[3]; const data = dAtras(diasAtras); let parcelas;
      if(sit==='parcelado') parcelas = gerarParcelas(valor, 3, data, true);
      else if(sit==='aReceber') parcelas = [{valor, vencimento:data, pago:false, dataPagamento:null}];
      else parcelas = [{valor, vencimento:data, pago:true, dataPagamento:data}];
      estado.atendimentos.push({id:id(), clienteId:cid, data, servico, valor, formaPagamento:'Pix', parcelas, observacoes:''});
    });
  });
  estado.agendamentos.push({id:id(), clienteId:criados[0], data:isoDeData(h), horario:'10:00', servico:'Extensão de cílios', status:'marcado'});
  estado.agendamentos.push({id:id(), clienteId:criados[2], data:isoDeData(h), horario:'14:30', servico:'Manicure', status:'marcado'});
  estado.agendamentos.push({id:id(), clienteId:criados[4], data:dFrente(1), horario:'09:00', servico:'Limpeza de pele', status:'marcado'});
  estado.agendamentos.push({id:id(), clienteId:criados[7], data:dFrente(2), horario:'16:00', servico:'Consulta de emagrecimento', status:'marcado'});
  estado.espera.push({id:id(), clienteId:criados[5], servico:'Massagem', preferencia:'Fim de tarde', entrada:dAtras(3)});
  salvar(); fecharModal(); renderizar();
}

/* Demonstração: espalha as clientes de exemplo pelas etapas e põe alguns atendimentos no mês atual,
   para o funil e o financeiro já aparecerem preenchidos. */
function completarExemploDemonstracao(){
  const etapas = ['marcou','fez','para_pagar','pagou','esperando','recontato','respondeu','para_pagar','pagou','recontato','nao_pagou','para_fazer'];
  const porNome = estado.clientes.slice(0,12);
  porNome.forEach((c,i)=>{ c.etapa = etapas[i]||'sem'; const d = hoje(); d.setDate(d.getDate()-(i%5)); c.etapaEm = isoDeData(d); });
  const h = hoje(); const inicioMes = new Date(h.getFullYear(), h.getMonth(), 1);
  const noMes = n=>{ const d = new Date(h); d.setDate(d.getDate()-n); return isoDeData(d < inicioMes ? inicioMes : d); };
  const extras = [[2,'Manutenção de cílios',90,true,0],[3,'Manicure',60,true,1],[8,'Consulta de emagrecimento',130,true,2],[6,'Pedicure',65,false,3],[9,'Design de sobrancelhas',70,true,4],[11,'Limpeza de pele',150,true,6]];
  extras.forEach(e=>{ const c = porNome[e[0]]; if(!c) return; const data = noMes(e[4]);
    estado.atendimentos.push({id:id(), clienteId:c.id, data, servico:e[1], valor:e[2], formaPagamento:e[3]?'Pix':'A receber', parcelas:[{valor:e[2], vencimento:data, pago:e[3], dataPagamento:e[3]?data:null}], observacoes:''}); });
  salvar(); renderizar();
}

/* ---------- Etapas, funil ---------- */
function renderEtapas(){
  const alvo = document.getElementById('tela-etapas');
  if(estado.clientes.length===0){ alvo.innerHTML = '<div class="vazio"><div class="icone"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="14" rx="1"/></svg></div><p>Cadastre uma cliente para começar a acompanhar as etapas.</p><button class="btn btn-primario" data-clique="formCliente()">Cadastrar cliente</button></div>'; return; }
  const porEtapa = {}; ETAPAS.forEach(e=>{ porEtapa[e.id] = []; });
  estado.clientes.forEach(c=>{ const e = etapaDe(c); (porEtapa[e] || porEtapa['sem']).push(c); });
  let html = '<p class="dica-etapas">Toque em uma cliente para mover de etapa ou abrir a ficha. Arraste as colunas para o lado para ver todas.</p><div class="kanban">';
  ETAPAS.forEach(e=>{ const lista = porEtapa[e.id]; if(e.id==='sem' && lista.length===0) return;
    html += '<div class="coluna"><div class="coluna-cabe"><span class="coluna-nome">'+e.nome+'</span><span class="coluna-conta">'+lista.length+'</span></div>';
    if(lista.length===0){ html += '<div class="coluna-vazia">Nenhuma cliente aqui</div>'; }
    else { lista.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).forEach(c=>{ const ult = ultimoAtendimento(c.id); const det = ult ? (escapar(ult.servico||'Atendimento')+' · '+formatarData(ult.data)) : 'Sem atendimento ainda'; let tempo = ''; if(c.etapaEm){ const d = diasEntre(dataDeIso(c.etapaEm), hoje()); tempo = d<=0 ? 'Entrou hoje nesta etapa' : ('Há '+d+(d>1?' dias':' dia')+' nesta etapa'); }
      html += '<div class="cartao" style="border-left-color:'+e.cor+'" data-clique="abrirCartao(\''+c.id+'\')"><div class="cartao-nome">'+escapar(c.nome)+'</div><div class="cartao-det">'+det+'</div>'+(tempo?'<div class="cartao-tempo">'+tempo+'</div>':'')+'</div>'; }); }
    html += '</div>';
  });
  html += '</div>'; alvo.innerHTML = html;
}
function abrirCartao(clienteId){
  const c = estado.clientes.find(x=>x.id===clienteId); if(!c) return;
  const atual = etapaDe(c);
  let html = '<div class="modal-cabe"><h2>'+escapar(c.nome)+'</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  if(c.telefone){ const msg = 'Olá '+c.nome.split(' ')[0]+', tudo bem? '; html += '<a class="btn wpp btn-largo" style="margin-bottom:12px" href="'+linkWhatsapp(c.telefone,msg)+'" target="_blank" rel="noopener">Chamar no WhatsApp</a>'; }
  html += '<p style="font-size:13px;font-weight:600;color:var(--ink);margin-bottom:10px">Mover para a etapa</p><div style="display:flex;flex-direction:column;gap:8px">';
  ETAPAS.forEach(e=>{ if(e.id==='sem' && atual!=='sem') return; const ativo = e.id===atual; html += '<button class="btn '+(ativo?'btn-primario':'btn-suave')+' btn-largo" style="justify-content:flex-start;text-align:left;border-left:5px solid '+e.cor+'" data-clique="definirEtapa(\''+c.id+'\',\''+e.id+'\')">'+e.nome+(ativo?' · etapa atual':'')+'</button>'; });
  html += '</div><button class="btn btn-contorno btn-largo" style="margin-top:14px" data-clique="verCliente(\''+c.id+'\')">Abrir ficha completa</button>';
  abrirModal(html);
}

/* ---------- Modal ---------- */
function abrirModal(html){ document.getElementById('modal').innerHTML = html; document.getElementById('modal-fundo').classList.add('aberto'); document.body.style.overflow='hidden'; }
function fecharModal(){ document.getElementById('modal-fundo').classList.remove('aberto'); document.body.style.overflow=''; }
document.getElementById('modal-fundo').addEventListener('click', e=>{ if(e.target.id==='modal-fundo') fecharModal(); });

/* ============================================================ MINHA CONTA, LGPD ============================================================ */
function abrirMinhaConta(){
  let html = '<div class="modal-cabe"><h2>Minha conta</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<p style="font-size:13px;color:var(--muted);margin-bottom:14px">E-mail: <strong style="color:var(--ink)">'+escapar((auth.currentUser&&auth.currentUser.email)||'')+'</strong></p>';
  html += '<button class="conta-item" data-clique="baixarMeusDados()"><span class="ci-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg></span><span>Baixar meus dados<small>Um arquivo com tudo o que está guardado</small></span></button>';
  html += '<button class="conta-item" data-clique="alternarMarketing()"><span class="ci-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16v12H4z"/><path d="M4 7l8 6 8-6"/></svg></span><span>Receber novidades por e-mail<small id="mkt-estado">'+(marketingAtual?'Ativado. Toque para desativar':'Desativado. Toque para ativar')+'</small></span></button>';
  html += '<button class="conta-item" style="color:var(--alert)" data-clique="excluirMinhaConta()"><span class="ci-ic" style="color:var(--alert)"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/></svg></span><span>Excluir minha conta<small>Apaga a conta e todos os dados, sem volta</small></span></button>';
  html += '<button class="btn btn-contorno btn-largo" style="margin-top:10px" data-clique="sairDaConta()">Sair da conta</button>';
  html += '<p style="font-size:12px;color:var(--muted);margin-top:16px;line-height:1.5">Demonstração com dados fictícios: nada do que você muda aqui é salvo.</p>';
  abrirModal(html);
}
function baixarMeusDados(){
  alert(avisoExportacao());
  const dados = { exportadoEm:new Date().toISOString(), email:(auth.currentUser&&auth.currentUser.email)||'', clientes:estado.clientes, atendimentos:estado.atendimentos, agendamentos:estado.agendamentos, listaDeEspera:estado.espera, config:estado.config, perfil:{ termosVersao:TERMOS_VERSAO, marketing:marketingAtual } };
  const blob = new Blob([JSON.stringify(dados,null,2)],{type:'application/json'}); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'meus dados crm beleza '+isoDeData(hoje())+'.json'; a.click(); URL.revokeObjectURL(url);
}
async function alternarMarketing(){
  marketingAtual = !marketingAtual;
  const el = document.getElementById('mkt-estado'); if(el) el.textContent = marketingAtual?'Ativado. Toque para desativar':'Desativado. Toque para ativar';
  try{ await setDoc(refDoc('perfil','conta'), { termosVersao:TERMOS_VERSAO, termosAceitoEm:Date.now(), marketing:marketingAtual }); }catch(e){ console.error(e); }
}
async function excluirMinhaConta(){
  alert('Na demonstração, a conta não pode ser excluída. No sistema de verdade, esta opção apaga a conta e todos os dados, depois de pedir a confirmação e a senha.'); return;
  const txt = prompt('Isso apaga a sua conta e TODOS os dados, sem como voltar atrás. Para confirmar, digite EXCLUIR:');
  if(txt !== 'EXCLUIR') return;
  const senha = prompt('Por segurança, digite a sua senha:');
  if(!senha) return;
  try{
    const user = auth.currentUser;
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, senha));
    await apagarTudoDaConta();
    await deleteUser(user);
    fecharModal();
    alert('A sua conta e os seus dados foram apagados.');
  }catch(e){
    console.error(e);
    if(e.code==='auth/invalid-credential' || e.code==='auth/wrong-password') alert('Senha incorreta. A conta não foi apagada.');
    else alert('Não foi possível concluir agora. Tente novamente.');
  }
}
async function apagarTudoDaConta(){
  for(const nome of COLECOES){
    const snap = await getDocs(refCol(nome));
    const docs = snap.docs;
    for(let i=0;i<docs.length;i+=400){ const lote = writeBatch(db); docs.slice(i,i+400).forEach(d=>lote.delete(d.ref)); await lote.commit(); }
  }
  try{ await deleteDoc(refDoc('config','app')); }catch(e){}
  try{ await deleteDoc(refDoc('perfil','conta')); }catch(e){}
}

/* ============================================================ LOGIN, CADASTRO, SESSÃO ============================================================ */
const telaLogin = document.getElementById('tela-login');
function msgLogin(tipo, texto){ document.getElementById('login-msg').innerHTML = '<div class="aviso-login '+tipo+'">'+texto+'</div>'; }
function mostrarFormEntrar(){ document.getElementById('form-entrar').hidden=false; document.getElementById('form-criar').hidden=true; document.getElementById('login-msg').innerHTML=''; }
function mostrarFormCriar(){ document.getElementById('form-entrar').hidden=true; document.getElementById('form-criar').hidden=false; document.getElementById('login-msg').innerHTML=''; }

async function entrar(){
  const email = document.getElementById('login-email').value.trim();
  const senha = document.getElementById('login-senha').value;
  const manter = document.getElementById('login-manter').checked;
  const btn = document.getElementById('login-btn'); btn.disabled = true; btn.textContent = 'Entrando...';
  try{
    await setPersistence(auth, manter ? browserLocalPersistence : browserSessionPersistence);
    const cred = await signInWithEmailAndPassword(auth, email, senha);
    // Se a mesma conta já estava conectada, o Firebase não avisa de novo; então seguimos daqui.
    if(!jaIniciou && !emAposLogin) aposLogin(cred.user);
  }catch(e){
    console.error(e);
    let t = 'E-mail ou senha incorretos.';
    if(e.code==='auth/too-many-requests') t = 'Muitas tentativas seguidas. Espere um instante e tente de novo.';
    if(e.code==='auth/invalid-email') t = 'Digite um e-mail válido.';
    msgLogin('erro', t); btn.disabled = false; btn.textContent = 'Entrar';
  }
}
let cadastrando = false;
async function criarConta(){
  const email = document.getElementById('cad-email').value.trim();
  const senha = document.getElementById('cad-senha').value;
  const senha2 = document.getElementById('cad-senha2').value;
  const termos = document.getElementById('cad-termos').checked;
  const marketing = document.getElementById('cad-marketing').checked;
  if(!email){ msgLogin('erro','Digite o seu e-mail.'); return; }
  if(senha.length<8){ msgLogin('erro','A senha precisa ter no mínimo 8 caracteres.'); return; }
  if(senha!==senha2){ msgLogin('erro','As duas senhas não são iguais.'); return; }
  if(!termos){ msgLogin('erro','Para criar a conta, marque que aceita os termos e a política de privacidade.'); return; }
  const btn = document.getElementById('cad-btn'); btn.disabled = true; btn.textContent = 'Criando...';
  cadastrando = true;
  function falhou(t){ cadastrando=false; msgLogin('erro', t); btn.disabled=false; btn.textContent='Criar conta'; }
  let cred;
  try{
    await setPersistence(auth, browserLocalPersistence);
    cred = await createUserWithEmailAndPassword(auth, email, senha);
  }catch(e){
    console.error(e);
    if(e.code==='auth/email-already-in-use') return falhou('Já existe uma conta com esse e-mail. Toque em entrar.');
    if(e.code==='auth/invalid-email') return falhou('Digite um e-mail válido.');
    if(e.code==='auth/weak-password') return falhou('A senha é fraca. Use no mínimo 8 caracteres.');
    if(e.code==='auth/operation-not-allowed') return falhou('O login por e-mail e senha ainda não está ativado no Firebase. Ative em Authentication, no método de login.');
    if(e.code==='auth/network-request-failed') return falhou('Sem conexão com o servidor. Verifique a internet e tente de novo.');
    return falhou('Não foi possível criar a conta.'+(e.code?(' Código: '+e.code):''));
  }
  uid = cred.user.uid;
  try{
    await setDoc(refDoc('perfil','conta'), { termosVersao:TERMOS_VERSAO, termosAceitoEm:Date.now(), marketing:marketing });
  }catch(e){
    console.error(e);
    if(e.code==='permission-denied') return falhou('A conta foi criada, mas as regras de segurança do Firestore ainda não foram publicadas. Publique as regras e depois toque em entrar com este mesmo e-mail e senha.');
    return falhou('A conta foi criada, mas não consegui salvar os seus dados.'+(e.code?(' Código: '+e.code):'')+' Publique as regras do Firestore e toque em entrar.');
  }
  marketingAtual = marketing;
  cadastrando = false;
  await iniciarApp();
}
async function esqueciSenha(){
  const email = document.getElementById('login-email').value.trim();
  if(!email){ msgLogin('info','Digite o seu e-mail no campo acima e toque de novo em esqueci a senha.'); return; }
  try{ await sendPasswordResetEmail(auth, email); msgLogin('ok','Se existir uma conta com esse e-mail, enviamos um link para redefinir a senha. Veja a sua caixa de entrada.'); }
  catch(e){ console.error(e); msgLogin('ok','Se existir uma conta com esse e-mail, enviamos um link para redefinir a senha.'); }
}

let jaIniciou = false;
let exemplosCarregados = false; // demonstração: os exemplos entram sozinhos uma vez por carregamento
async function lerPerfil(){ try{ const s = await getDoc(refDoc('perfil','conta')); return s.exists()? s.data() : null; }catch(e){ console.error(e); return null; } }
let emAposLogin = false;
async function aposLogin(user){
  uid = user.uid;
  if(jaIniciou){ telaLogin.style.display='none'; return; }
  if(emAposLogin) return;
  emAposLogin = true;
  try{
    const perfil = await lerPerfil();
    if(!perfil || perfil.termosVersao !== TERMOS_VERSAO){ mostrarAceite(perfil); return; }
    marketingAtual = !!perfil.marketing;
    await iniciarApp();
  }finally{
    emAposLogin = false;
    const b=document.getElementById('login-btn'); if(b){ b.disabled=false; b.textContent='Entrar'; }
  }
}
async function iniciarApp(){
  jaIniciou = true;
  try{
    await carregarTudo();
    if(!exemplosCarregados && estado.clientes.length===0){ exemplosCarregados = true; carregarExemplos(); completarExemploDemonstracao(); }
    telaLogin.style.display = 'none';
    aplicarTelaInicial();
    ouvirColecoes();
  }catch(e){
    console.error(e); jaIniciou = false;
    msgLogin('erro','Você entrou, mas não consegui carregar os dados. Verifique se as regras de segurança do Firestore foram publicadas e tente de novo.');
    const b=document.getElementById('login-btn'); if(b){ b.disabled=false; b.textContent='Entrar'; }
  }
}
function aoSair(){
  pararOuvintes();
  uid = null; jaIniciou = false; marketingAtual = false;
  estado.clientes=[]; estado.atendimentos=[]; estado.agendamentos=[]; estado.espera=[]; estado.config=configPadrao();
  remoto.clientes={}; remoto.atendimentos={}; remoto.agendamentos={}; remoto.espera={}; configRemota=null;
  fecharModal(); fecharRelatorio();
  ['tela-inicio','tela-clientes','tela-agenda','tela-etapas','tela-financeiro'].forEach(t=>{ const el=document.getElementById(t); if(el) el.innerHTML=''; });
  const b=document.getElementById('login-btn'); if(b){ b.disabled=false; b.textContent='Entrar'; }
  const cb=document.getElementById('cad-btn'); if(cb){ cb.disabled=false; cb.textContent='Criar conta'; }
  mostrarFormEntrar();
  telaLogin.style.display='flex';
}
function sairDaConta(){ alert('Esta é uma demonstração: não há login nem conta de verdade. Para voltar ao exemplo inicial, use o botão Restaurar exemplo no topo.'); }

/* Re-aceite quando a versão dos termos muda */
function mostrarAceite(perfilAntigo){
  const marketingAnterior = perfilAntigo ? !!perfilAntigo.marketing : false;
  let html = '<div class="modal-cabe"><h2>Termos atualizados</h2></div>';
  html += '<p style="font-size:14px;line-height:1.55;color:var(--ink);margin-bottom:14px">Atualizamos os termos de uso e a política de privacidade. Para continuar, leia e aceite.</p>';
  html += '<label class="check"><input type="checkbox" id="re-termos"> Li e aceito os termos de uso e a política de privacidade</label>';
  html += '<div id="re-msg"></div>';
  html += '<button class="btn btn-primario btn-largo" id="re-btn">Aceitar e continuar</button>';
  html += '<button class="btn btn-contorno btn-largo" style="margin-top:8px" data-clique="sairDaConta()">Sair</button>';
  telaLogin.style.display='none';
  abrirModal(html);
  document.getElementById('re-btn').addEventListener('click', async ()=>{
    if(!document.getElementById('re-termos').checked){ document.getElementById('re-msg').innerHTML='<div class="aviso-login erro" style="margin:10px 0">Marque que aceita para continuar.</div>'; return; }
    try{
      await setDoc(refDoc('perfil','conta'), { termosVersao:TERMOS_VERSAO, termosAceitoEm:Date.now(), marketing:marketingAnterior });
      marketingAtual = marketingAnterior;
      fecharModal();
      await iniciarApp();
    }catch(e){ console.error(e); document.getElementById('re-msg').innerHTML='<div class="aviso-login erro" style="margin:10px 0">Não foi possível salvar. Tente de novo.</div>'; }
  });
}

/* Ligações da tela de login */
document.getElementById('login-btn').addEventListener('click', entrar);
document.getElementById('login-senha').addEventListener('keydown', e=>{ if(e.key==='Enter') entrar(); });
document.getElementById('cad-btn').addEventListener('click', criarConta);
document.getElementById('link-criar').addEventListener('click', mostrarFormCriar);
document.getElementById('link-voltar-entrar').addEventListener('click', mostrarFormEntrar);
document.getElementById('link-esqueci').addEventListener('click', esqueciSenha);

/* Demonstração: a conta já vem pronta, com os termos aceitos. */
__semear([['usuarios/demonstracao/perfil/conta', { termosVersao:TERMOS_VERSAO, termosAceitoEm:Date.now(), marketing:false }], ['usuarios/demonstracao/config/app', Object.assign(configPadrao(), { negocio:{nome:'Studio Exemplo', telefone:''} })]]);
onAuthStateChanged(auth, (user)=>{ if(cadastrando) return; if(!user){ aoSair(); return; } aposLogin(user); });



/* ============================================================ RELACIONAMENTO ============================================================
   Reativação, lembrete de retorno, confirmação na véspera, lista de espera e pedido de avaliação.
   O aplicativo monta as listas sozinho; cada mensagem abre no WhatsApp já escrita. */
function amanhaIso(){ const d = hoje(); d.setDate(d.getDate()+1); return isoDeData(d); }
function msgPronta(chave){ const m = (estado.config && estado.config.mensagens) || {}; return (m[chave] && String(m[chave]).trim()) ? m[chave] : mensagensPadrao()[chave]; }
function preencher(modelo, vars){ return String(modelo||'').replace(/\[(nome|data|horario|servico|link|negocio)\]/g, (t,k)=> (vars[k]!==undefined && vars[k]!==null) ? String(vars[k]) : ''); }
function primeiroNome(c){ return ((c && c.nome) || '').trim().split(' ')[0]; }
function abrirWhatsapp(telefone, texto){ window.open(linkWhatsapp(telefone, texto), '_blank', 'noopener'); }
function depoisDeEnviar(fn){ setTimeout(fn, 400); }
function linhaComBotao(c, selo, botao){
  return '<div class="linha" data-clique="verCliente(\''+c.id+'\')"><div class="avatar">'+escapar(iniciais(c.nome).toUpperCase())+'</div>'
    +'<div class="linha-info"><div class="linha-nome">'+escapar(c.nome)+'</div><div class="linha-det">'+escapar(c.telefone||'Sem telefone')+'</div></div>'
    +'<div class="linha-lado" style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">'+selo+(botao||'')+'</div></div>';
}

/* ---------- Lembrete de retorno ---------- */
function lembrarRetorno(clienteId){
  const c = estado.clientes.find(x=>x.id===clienteId); if(!c || !c.telefone) return;
  const ult = ultimoAtendimento(c.id);
  abrirWhatsapp(c.telefone, preencher(msgPronta('retorno'), {nome:primeiroNome(c), servico:(ult&&ult.servico)||'atendimento'}));
  marcarEtapa(c.id, 'esperando'); salvar(); depoisDeEnviar(renderizar);
}

/* ---------- Reativação de clientes sumidas ---------- */
function contatadaRecentemente(c){ if(!c.reativacaoEm) return false; const r1 = parseInt(estado.config.reativacao1)||30; return diasEntre(dataDeIso(c.reativacaoEm), hoje()) < r1; }
function listaReativacao(){
  return estado.clientes.filter(c=>situacaoCliente(c).tipo==='sumida' && !contatadaRecentemente(c))
    .sort((a,b)=>situacaoCliente(b).diasDesde-situacaoCliente(a).diasDesde);
}
function cartaoReativacao(){
  const lista = listaReativacao();
  const r1 = parseInt(estado.config.reativacao1)||30;
  const jaChamadas = estado.clientes.filter(c=>situacaoCliente(c).tipo==='sumida' && contatadaRecentemente(c)).length;
  let html = '<div class="card"><div class="card-titulo">Clientes para reativar';
  if(lista.length) html += '<span class="conta">'+lista.length+'</span>';
  html += '</div>';
  if(lista.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Nenhuma cliente sumida para chamar agora.</p>'; }
  else {
    lista.slice(0,6).forEach(c=>{ const s = situacaoCliente(c);
      const selo = '<span class="selo sumida">'+s.faixa+'+ dias</span>';
      const botao = c.telefone ? '<button class="btn-parabens" data-clique="event.stopPropagation();chamarReativacao(\''+c.id+'\')">Chamar</button>' : '';
      html += linhaComBotao(c, selo, botao); });
    if(lista.length>6) html += botaoVerTodas('sumida');
  }
  if(jaChamadas) html += '<p style="color:var(--muted);font-size:12px;margin-top:10px">'+jaChamadas+(jaChamadas>1?' clientes já receberam':' cliente já recebeu')+' mensagem e '+(jaChamadas>1?'voltam':'volta')+' para a lista em até '+r1+' dias, se não '+(jaChamadas>1?'marcarem':'marcar')+'.</p>';
  html += '</div>';
  return html;
}
function chamarReativacao(clienteId){
  const c = estado.clientes.find(x=>x.id===clienteId); if(!c || !c.telefone) return;
  abrirWhatsapp(c.telefone, preencher(msgPronta('reativacao'), {nome:primeiroNome(c)}));
  c.reativacaoEm = isoDeData(hoje());
  marcarEtapa(c.id, 'esperando'); salvar(); depoisDeEnviar(renderizar);
}

/* ---------- Confirmação na véspera ---------- */
function agendamentosDeAmanha(){ const am = amanhaIso(); return estado.agendamentos.filter(a=>a.data===am && a.status==='marcado' && a.clienteId).sort((a,b)=>(a.horario||'').localeCompare(b.horario||'')); }
function seloConfirmacao(a){
  if(a.confirmado) return '<span class="selo emdia" style="align-self:center">confirmado</span>';
  if(a.confirmacaoEnviada) return '<span class="selo pendente">aguardando</span><button class="btn-parabens" data-clique="marcarConfirmado(\''+a.id+'\')">Confirmou</button>';
  return '<button class="btn-parabens" style="align-self:center" data-clique="pedirConfirmacao(\''+a.id+'\')">Confirmar</button>';
}
function cartaoConfirmarAmanha(){
  const lista = agendamentosDeAmanha();
  const faltam = lista.filter(a=>!a.confirmado).length;
  let html = '<div class="card"><div class="card-titulo">Confirmar os horários de amanhã';
  if(faltam) html += '<span class="conta">'+faltam+'</span>';
  html += '</div>';
  if(lista.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Nenhum horário marcado para amanhã.</p>'; }
  else lista.forEach(a=>{
    const c = estado.clientes.find(x=>x.id===a.clienteId);
    html += '<div class="linha" style="cursor:default"><div class="agenda-hora">'+(a.horario||'--')+'</div>';
    html += '<div class="linha-info" style="cursor:pointer" data-clique="verCliente(\''+a.clienteId+'\')"><div class="linha-nome">'+escapar(nomeCliente(a.clienteId))+'</div><div class="linha-det">'+escapar(a.servico||'')+'</div></div>';
    html += '<div class="linha-lado" style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">'+((c&&c.telefone)||a.confirmacaoEnviada||a.confirmado ? seloConfirmacao(a) : '<span class="selo sumida">sem telefone</span>')+'</div></div>';
  });
  html += '</div>';
  return html;
}
function pedirConfirmacao(agId){
  const a = estado.agendamentos.find(x=>x.id===agId); if(!a) return;
  const c = estado.clientes.find(x=>x.id===a.clienteId); if(!c || !c.telefone){ marcarConfirmado(agId); return; }
  abrirWhatsapp(c.telefone, preencher(msgPronta('confirmacao'), {nome:primeiroNome(c), data:formatarData(a.data), horario:a.horario||'', servico:a.servico||''}));
  a.confirmacaoEnviada = true; salvar(); depoisDeEnviar(renderizar);
}
function marcarConfirmado(agId){ const a = estado.agendamentos.find(x=>x.id===agId); if(!a) return; a.confirmado = true; a.confirmacaoEnviada = true; salvar(); renderizar(); }

/* ---------- Pedido de avaliação depois do atendimento ---------- */
function atendimentosParaAvaliar(){
  const limite = new Date(hoje()); limite.setDate(limite.getDate()-7);
  const hojeIso = isoDeData(hoje()), limIso = isoDeData(limite);
  return estado.atendimentos.filter(a=>!a.avaliacaoPedida && a.data<=hojeIso && a.data>=limIso && (estado.clientes.find(c=>c.id===a.clienteId)||{}).telefone)
    .sort((a,b)=>b.data.localeCompare(a.data));
}
function cartaoAvaliacoes(){
  const lista = atendimentosParaAvaliar();
  if(lista.length===0) return '';
  let html = '<div class="card"><div class="card-titulo">Pedir avaliação<span class="conta">'+lista.length+'</span></div>';
  if(!estado.config.linkAvaliacao) html += '<p style="color:var(--muted);font-size:12.5px;margin-bottom:6px">Cadastre o link de avaliação em Ajustes para ele entrar na mensagem.</p>';
  lista.slice(0,6).forEach(a=>{
    html += '<div class="linha" style="cursor:default"><div class="linha-info" style="cursor:pointer" data-clique="verCliente(\''+a.clienteId+'\')"><div class="linha-nome">'+escapar(nomeCliente(a.clienteId))+'</div><div class="linha-det">'+escapar(a.servico||'')+' · '+formatarData(a.data)+'</div></div>';
    html += '<div class="linha-lado" style="display:flex;align-items:center;gap:6px"><button class="btn-parabens" data-clique="pedirAvaliacao(\''+a.id+'\')">Pedir</button><button class="link-btn" style="font-size:12px;color:var(--muted)" data-clique="dispensarAvaliacao(\''+a.id+'\')">Dispensar</button></div></div>';
  });
  html += '</div>';
  return html;
}
function pedirAvaliacao(atId){
  const a = estado.atendimentos.find(x=>x.id===atId); if(!a) return;
  if(!estado.config.linkAvaliacao){ modalLinkAvaliacao(atId); return; }
  const c = estado.clientes.find(x=>x.id===a.clienteId); if(!c || !c.telefone) return;
  const negocio = (estado.config.negocio && estado.config.negocio.nome) || '';
  abrirWhatsapp(c.telefone, preencher(msgPronta('avaliacao'), {nome:primeiroNome(c), servico:a.servico||'', link:estado.config.linkAvaliacao||'', negocio}));
  a.avaliacaoPedida = true; salvar(); depoisDeEnviar(renderizar);
}
function modalLinkAvaliacao(atId){
  let html = '<div class="modal-cabe"><h2>Link de avaliação</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<p style="font-size:13.5px;line-height:1.5;margin-bottom:14px">Para pedir a avaliação, cole o link onde a cliente avalia o seu atendimento, como o do seu perfil no Google. Ele fica salvo e entra em todas as mensagens de avaliação.</p>';
  html += '<div class="campo"><label>Link de avaliação</label><input id="l-aval" type="url" placeholder="https://"></div>';
  html += '<button class="btn btn-primario btn-largo" data-clique="salvarLinkEPedir(\''+atId+'\')">Salvar e pedir a avaliação</button>';
  abrirModal(html);
}
function salvarLinkEPedir(atId){
  const v = document.getElementById('l-aval').value.trim();
  if(!/^https?:\/\/\S+\.\S+/.test(v)){ alert('Cole um link completo, começando com https://'); return; }
  salvarLinkAvaliacao(v); fecharModal(); pedirAvaliacao(atId);
}
function dispensarAvaliacao(atId){ const a = estado.atendimentos.find(x=>x.id===atId); if(!a) return; a.avaliacaoPedida = true; salvar(); renderizar(); }

/* ---------- Lista de espera ---------- */
function esperaOrdenada(){ return estado.espera.slice().sort((a,b)=>(a.entrada||'').localeCompare(b.entrada||'') || (a.id||'').localeCompare(b.id||'')); }
function barraListaEspera(){
  const n = estado.espera.length;
  return '<div class="card barra-espera"><div class="card-titulo" style="margin-bottom:4px">Lista de espera'+(n?'<span class="conta">'+n+'</span>':'')+'</div>'
    +'<p style="color:var(--muted);font-size:13px;margin-bottom:10px">'+(n?'Quando você desmarcar um horário, o aplicativo mostra quem é a próxima da lista para oferecer a vaga.':'Ninguém esperando vaga agora.')+'</p>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-suave btn-pequeno" data-clique="modalListaEspera()">Ver lista</button><button class="btn btn-primario btn-pequeno" data-clique="formEspera()">Colocar na lista</button></div></div>';
}
function linhaEspera(e, destaque){
  const c = estado.clientes.find(x=>x.id===e.clienteId);
  let html = '<div class="linha" style="cursor:default'+(destaque?';background:var(--rose-soft);border-radius:12px':'')+'"><div class="avatar">'+escapar(iniciais(c?c.nome:'?').toUpperCase())+'</div>';
  html += '<div class="linha-info"><div class="linha-nome">'+escapar(c?c.nome:'Cliente removida')+(destaque?' <span class="selo pendente" style="font-size:10px">próxima da lista</span>':'')+'</div>';
  html += '<div class="linha-det">'+escapar(e.servico||'Qualquer serviço')+(e.preferencia?(' · '+escapar(e.preferencia)):'')+'</div>';
  html += '<div class="linha-det">Na lista desde '+formatarData(e.entrada)+(e.avisadaEm?(' · vaga oferecida em '+formatarData(e.avisadaEm)):'')+'</div></div>';
  return html;
}
function modalListaEspera(){
  const lista = esperaOrdenada();
  let html = '<div class="modal-cabe"><h2>Lista de espera</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  if(lista.length===0) html += '<p style="color:var(--muted);font-size:13.5px;margin-bottom:14px">Ninguém na lista agora.</p>';
  else lista.forEach(e=>{ html += linhaEspera(e,false)+'<div class="linha-lado"><button class="link-btn" style="color:var(--alert);font-size:12.5px" data-clique="removerEspera(\''+e.id+'\')">Tirar da lista</button></div></div>'; });
  html += '<button class="btn btn-primario btn-largo" style="margin-top:14px" data-clique="formEspera()">Colocar uma cliente na lista</button>';
  abrirModal(html);
}
function formEspera(){
  if(estado.clientes.length===0){ alert('Cadastre a cliente primeiro.'); return; }
  let html = '<div class="modal-cabe"><h2>Colocar na lista de espera</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div class="campo"><label>Cliente</label><select id="e-cliente">';
  estado.clientes.slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).forEach(c=>{ html += '<option value="'+c.id+'">'+escapar(c.nome)+'</option>'; });
  html += '</select></div><div class="campo"><label>Serviço</label><select id="e-serv"><option value="">Qualquer serviço</option>';
  estado.config.servicos.forEach(sv=>{ html += '<option>'+escapar(sv.nome)+'</option>'; });
  html += '</select></div><div class="campo"><label>Preferência de dia e horário</label><input id="e-pref" maxlength="200" placeholder="Por exemplo: manhãs, ou sábado à tarde"></div>';
  html += '<button class="btn btn-primario btn-largo" data-clique="salvarEspera()">Colocar na lista</button>';
  abrirModal(html);
}
function salvarEspera(){
  const clienteId = document.getElementById('e-cliente').value;
  const servico = document.getElementById('e-serv').value;
  if(estado.espera.some(e=>e.clienteId===clienteId && (e.servico||'')===servico)){ alert('Essa cliente já está na lista para esse serviço.'); return; }
  estado.espera.push({ id:id(), clienteId, servico, preferencia:document.getElementById('e-pref').value.trim().slice(0,200), entrada:isoDeData(hoje()) });
  salvar(); modalListaEspera(); renderizar();
}
function removerEspera(esperaId){ estado.espera = estado.espera.filter(e=>e.id!==esperaId); salvar(); modalListaEspera(); renderizar(); }

/* ---------- Desmarcar e oferecer a vaga ---------- */
function desmarcarAgendamento(agId){
  const a = estado.agendamentos.find(x=>x.id===agId); if(!a) return;
  let html = '<div class="modal-cabe"><h2>Desmarcar horário</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<p style="font-size:14.5px;line-height:1.55;margin-bottom:16px">'+escapar(nomeDoAgendamento(a))+', '+formatarData(a.data)+' às '+escapar(a.horario||'--')+', '+escapar(a.servico||'')+'.</p>';
  html += '<p style="font-size:13px;color:var(--muted);margin-bottom:16px">Depois de desmarcar, o aplicativo mostra a lista de espera para você oferecer o horário.</p>';
  html += '<button class="btn btn-primario btn-largo" data-clique="confirmarDesmarcar(\''+a.id+'\')">Desmarcar e ver a lista de espera</button>';
  abrirModal(html);
}
function confirmarDesmarcar(agId){
  const a = estado.agendamentos.find(x=>x.id===agId); if(!a) return;
  a.status = 'cancelado'; salvar(); renderizar(); modalVagaLiberada(agId);
}
function candidatosVaga(a){
  return esperaOrdenada().sort((x,y)=>{ const px = (x.servico===a.servico)?0:(!x.servico?1:2), py = (y.servico===a.servico)?0:(!y.servico?1:2); return px-py; });
}
function modalVagaLiberada(agId){
  const a = estado.agendamentos.find(x=>x.id===agId); if(!a) return;
  const lista = candidatosVaga(a);
  let html = '<div class="modal-cabe"><h2>Horário livre</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<div class="obs-box" style="margin-bottom:14px">'+formatarData(a.data)+' às '+escapar(a.horario||'--')+' · '+escapar(a.servico||'')+'</div>';
  if(lista.length===0){ html += '<p style="color:var(--muted);font-size:13.5px">Ninguém na lista de espera. O horário ficou livre na agenda.</p>'; }
  else {
    html += '<p style="font-size:13px;color:var(--muted);margin-bottom:10px">Ofereça para a próxima da lista. Se ela não puder, ofereça para a seguinte.</p>';
    lista.forEach((e,i)=>{ const c = estado.clientes.find(x=>x.id===e.clienteId);
      html += linhaEspera(e, i===0)+'<div class="linha-lado" style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">';
      if(c && c.telefone) html += '<button class="btn-parabens" data-clique="oferecerVaga(\''+e.id+'\',\''+a.id+'\')">'+(e.avisadaEm?'Oferecer de novo':'Oferecer')+'</button>';
      html += '<button class="btn btn-suave" style="padding:5px 11px;font-size:11.5px;border-radius:9px;min-height:0" data-clique="aceitarVaga(\''+e.id+'\',\''+a.id+'\')">Ficou com o horário</button></div></div>';
    });
  }
  html += '<button class="btn btn-contorno btn-largo" style="margin-top:14px" data-clique="fecharModal()">Fechar</button>';
  abrirModal(html);
}
function oferecerVaga(esperaId, agId){
  const e = estado.espera.find(x=>x.id===esperaId), a = estado.agendamentos.find(x=>x.id===agId); if(!e || !a) return;
  const c = estado.clientes.find(x=>x.id===e.clienteId); if(!c || !c.telefone) return;
  abrirWhatsapp(c.telefone, preencher(msgPronta('vaga'), {nome:primeiroNome(c), data:formatarData(a.data), horario:a.horario||'', servico:a.servico||e.servico||''}));
  e.avisadaEm = isoDeData(hoje()); salvar(); depoisDeEnviar(()=>modalVagaLiberada(agId));
}
function aceitarVaga(esperaId, agId){
  const e = estado.espera.find(x=>x.id===esperaId), a = estado.agendamentos.find(x=>x.id===agId); if(!e || !a) return;
  estado.agendamentos.push({ id:id(), clienteId:e.clienteId, data:a.data, horario:a.horario, servico:a.servico||e.servico||'', status:'marcado' });
  marcarEtapa(e.clienteId, 'marcou');
  estado.espera = estado.espera.filter(x=>x.id!==esperaId);
  salvar(); fecharModal(); renderizar();
}

/* ---------- Ajustes das novas funções ---------- */
function salvarReativacao(n, v){ const num = Math.max(1, parseInt(v)||(n===1?30:60)); if(n===1) estado.config.reativacao1 = num; else estado.config.reativacao2 = num; salvar(); renderizar(); }
function salvarLinkAvaliacao(v){ estado.config.linkAvaliacao = (v||'').trim().slice(0,500); salvar(); }
const ROTULOS_MENSAGENS = [['reativacao','Reativação de cliente sumida'],['retorno','Lembrete de retorno'],['confirmacao','Confirmação na véspera'],['vaga','Vaga para a lista de espera'],['avaliacao','Pedido de avaliação']];
function modalMensagensProntas(){
  let html = '<div class="modal-cabe"><h2>Mensagens prontas</h2><button class="fechar" data-clique="fecharModal()">×</button></div>';
  html += '<p style="font-size:12.5px;color:var(--muted);margin-bottom:14px">Use [nome], [data], [horario], [servico], [link] e [negocio] onde o aplicativo deve completar sozinho. Deixe em branco para voltar ao texto original.</p>';
  ROTULOS_MENSAGENS.forEach(([k,rot])=>{ html += '<div class="campo"><label>'+rot+'</label><textarea class="msg-pronta" data-chave="'+k+'" style="min-height:96px">'+escapar(msgPronta(k))+'</textarea></div>'; });
  html += '<button class="btn btn-primario btn-largo" data-clique="salvarMensagensProntas()">Salvar mensagens</button>';
  abrirModal(html);
}
function salvarMensagensProntas(){
  const m = {}; document.querySelectorAll('.msg-pronta').forEach(t=>{ const v = t.value.trim().slice(0,1000); m[t.dataset.chave] = v || mensagensPadrao()[t.dataset.chave]; });
  estado.config.mensagens = m; salvar(); fecharModal(); abrirAjustes();
}

/* ---------- Cliques sem comandos embutidos no HTML ----------
   A política de segurança do site (Content-Security-Policy) bloqueia
   onclick, onchange e oninput escritos dentro do HTML. Os botões usam
   data-clique, data-mudanca e data-digitar, e este despachante executa
   só chamadas simples a funções conhecidas, sem eval. */
function soCriarCadastro(agId){ converterAgendamento(agId); fecharModal(); renderizar(); }
function dividirFora(txt, sep){
  const partes = []; let atual = '', aspas = null, nivel = 0;
  for(let i=0;i<txt.length;i++){
    const ch = txt[i];
    if(aspas){ atual += ch; if(ch === aspas && txt[i-1] !== '\\') aspas = null; continue; }
    if(ch === "'" || ch === '"'){ aspas = ch; atual += ch; continue; }
    if(ch === '(') nivel++;
    if(ch === ')') nivel--;
    if(ch === sep && nivel === 0){ partes.push(atual.trim()); atual = ''; continue; }
    atual += ch;
  }
  if(atual.trim()) partes.push(atual.trim());
  return partes;
}
function valorArgumento(a, el, ev){
  if(a === 'this') return el;
  if(a === 'this.value') return el.value;
  if(a === 'this.checked') return el.checked;
  if(a === 'event') return ev;
  if(a === 'null') return null;
  if(a === 'true') return true;
  if(a === 'false') return false;
  if(/^-?\d+(\.\d+)?$/.test(a)) return Number(a);
  const m = a.match(/^(['"])([\s\S]*)\1$/);
  if(m) return m[2].replace(/\\(['"\\])/g, '$1');
  throw new Error('Argumento não reconhecido: ' + a);
}
function executarAcao(texto, el, ev){
  let parar = false;
  for(const instr of dividirFora(texto, ';')){
    const m = instr.match(/^([\w.]+)\(([\s\S]*)\)$/);
    if(!m){ console.error('Ação não reconhecida:', instr); continue; }
    const nome = m[1];
    const args = dividirFora(m[2], ',').map(a=>valorArgumento(a, el, ev));
    if(nome === 'event.stopPropagation'){ parar = true; continue; }
    if(nome === 'window.print'){ window.print(); continue; }
    const fn = window[nome];
    if(typeof fn !== 'function'){ console.error('Função não encontrada:', nome); continue; }
    try{ fn.apply(el, args); }catch(e){ console.error('Erro ao executar', nome, e); }
  }
  return parar;
}
function ligarDespachante(tipo, atributo){
  document.addEventListener(tipo, ev=>{
    let el = ev.target instanceof Element ? ev.target : null;
    while(el && el !== document){
      if(el.hasAttribute && el.hasAttribute(atributo)){
        if(executarAcao(el.getAttribute(atributo), el, ev)) break;
      }
      el = el.parentElement;
    }
  });
}
ligarDespachante('click', 'data-clique');
ligarDespachante('change', 'data-mudanca');
ligarDespachante('input', 'data-digitar');

/* ---------- Expor funções usadas nos cliques do HTML ---------- */
Object.assign(window, {
  irPara, acaoFab, abrirAjustes, abrirMinhaConta, sairDaConta, fecharModal, fecharRelatorio,
  verCliente, parabenizar, verTodasFiltro, irParaBuscar, formCliente, atualizarBusca, setFiltro,
  abrirCartao, definirEtapa, marcarParcela, relatorioCliente, excluirCliente, salvarCliente,
  cadastrarMesmoAssim, formAtendimento, alternarParcelas, salvarAtendimento, formAgendamento,
  salvarAgendamento, concluirAgendamento, verAgendamentoSite, registrarDoSite, converterAgendamento,
  renderizar, soCriarCadastro, mudarMes, lembrarRetorno, chamarReativacao, pedirConfirmacao, marcarConfirmado, pedirAvaliacao, dispensarAvaliacao, salvarLinkEPedir, modalListaEspera, formEspera, salvarEspera, removerEspera, desmarcarAgendamento, confirmarDesmarcar, oferecerVaga, aceitarVaga, salvarReativacao, salvarLinkAvaliacao, modalMensagensProntas, salvarMensagensProntas, relatorioMensal, adicionarServico, removerServico, salvarLimite, salvarNegocio,
  salvarTelaInicial, modalMensagens, adicionarCampoMensagem, salvarMensagens, baixarModeloCSV,
  importarClientesPlanilha, importarDados, exportarDados, carregarExemplos, limparTudo,
  mostrarResultadoImportacao, baixarMeusDados, alternarMarketing, excluirMinhaConta
});
