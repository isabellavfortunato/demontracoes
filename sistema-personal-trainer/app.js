// Protótipo navegável do sistema para personal trainer, com dados fictícios.
// O Firebase entra na fase 1, junto com o login.
const $=s=>document.querySelector(s);
const brl=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
const ini=n=>n.split(' ').map(p=>p[0]).slice(0,2).join('');
const fig=(f,cls)=>f?`<svg class="${cls||''}"><use href="#f-${f}"/></svg>`:'';

const TABS=[['hoje','Hoje','ti-sun'],['alunos','Alunos','ti-users'],['treinos','Treinos','ti-barbell'],['agenda','Agenda','ti-calendar'],['fin','Financeiro','ti-coin'],['vendas','Vendas','ti-target-arrow']];

const ALUNOS=[
 {id:1,n:'Camila Rocha',m:'Presencial',p:'Mensal 3x por semana',o:'Hipertrofia',st:['Em dia','lime'],tel:'(21) 5555-0141',ini:'03/03/2026',peso:[64.2,61.8],gord:[27.5,24.1],cint:[74,70]},
 {id:2,n:'Rafael Lima',m:'Online',p:'Mensal online',o:'Condicionamento',st:['Em dia','lime'],tel:'(21) 5555-0187',ini:'12/06/2026',peso:[88.0,84.6],gord:[22.0,19.8],cint:[94,90]},
 {id:3,n:'Juliana Prado',m:'Presencial',p:'Pacote de 10 aulas',o:'Emagrecimento',st:['Restam 2 aulas',''],tel:'(21) 5555-0110',ini:'20/10/2026',peso:[79.5,77.1],gord:[33.0,31.2],cint:[88,85]},
 {id:4,n:'Marcos Teixeira',m:'Presencial',p:'Mensal 2x por semana',o:'Fortalecer o joelho',st:['Atestado vence em 12 dias','warn'],tel:'(21) 5555-0163',ini:'15/01/2026',peso:[92.3,90.0],gord:[25.4,23.9],cint:[99,96]},
 {id:5,n:'Larissa Nunes',m:'Avulso',p:'Treino avulso',o:'Hipertrofia',st:['Retorno em 15/12',''],tel:'(21) 5555-0129',ini:'16/09/2026',peso:[58.0,57.4],gord:[24.0,23.1],cint:[68,67]},
 {id:6,n:'Pedro Alves',m:'Online',p:'Mensal online',o:'Corrida de 10 km',st:['Mensalidade em atraso','warn'],tel:'(21) 5555-0172',ini:'02/08/2026',peso:[75.0,73.2],gord:[18.5,17.0],cint:[84,82]}
];

const EX=[
 {n:'Agachamento livre',g:'Pernas',e:'Barra',m:'Quadríceps e glúteos',f:'agach'},
 {n:'Rosca direta',g:'Braços',e:'Halter',m:'Bíceps',f:'rosca'},
 {n:'Supino reto',g:'Peito',e:'Barra',m:'Peitoral'},
 {n:'Remada curvada',g:'Costas',e:'Barra',m:'Dorsais'},
 {n:'Leg press 45°',g:'Pernas',e:'Máquina',m:'Quadríceps'},
 {n:'Desenvolvimento',g:'Ombros',e:'Halter',m:'Deltoides'},
 {n:'Puxada frontal',g:'Costas',e:'Polia',m:'Dorsais'},
 {n:'Elevação pélvica',g:'Pernas',e:'Barra',m:'Glúteos'},
 {n:'Tríceps na polia',g:'Braços',e:'Polia',m:'Tríceps'},
 {n:'Prancha',g:'Abdômen',e:'Peso do corpo',m:'Abdômen'}
];

const st={tab:'hoje',sub:{alunos:'todos',treinos:'banco',fin:'resumo',vendas:'contatos'},q:'',ficha:null,fichaTab:'Ficha',grupo:'Todos',alunoBuild:1,
 build:[{i:0,s:4,r:10,c:40},{i:4,s:4,r:12,c:120},{i:7,s:3,r:12,c:50}],
 ph:'Treino',done:{},cargas:{},presenca:false};

const toast=t=>{const el=$('#toast');el.textContent=t;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),2400)};

function nav(){
 const b=TABS.map(([k,l,i])=>`<button data-tab="${k}" class="${st.tab===k?'on':''}"><i class="ti ${i}"></i>${l}</button>`).join('');
 $('#side').innerHTML=b+'<div class="me"><b>Diego Martins</b>Personal trainer, CREF 000000-G/RJ</div>';
 $('#bottom').innerHTML=b;
}

function hoje(){
 const aulas=[['06:30','Meu treino','Superiores A, horário bloqueado na agenda','mine'],['07:00','Camila Rocha','Academia Vila Nova, inferiores A',''],['08:30','Marcos Teixeira','Condomínio Jardins, fortalecimento',''],['10:00','Juliana Prado','Casa da aluna, aula 9 de 10',''],['18:00','Rafael Lima','Online, revisão do vídeo de agachamento',''],['19:30','Pedro Alves','Online, treino de corrida','']];
 return `<div class="head"><div><h1>Terça, 8 de dezembro</h1><p>Bom dia, Diego. Você tem 5 aulas e 4 pendências hoje.</p></div><button class="btn" data-go="treinos" data-sub="montar"><i class="ti ti-plus"></i>Montar treino</button></div>
 <div class="stats">
  <div class="stat"><span class="num lime">5</span><span>aulas hoje</span></div>
  <div class="stat"><span class="num">${brl(3150)}</span><span>a receber em dezembro</span></div>
  <div class="stat"><span class="num warn">1</span><span>mensalidade em atraso</span></div>
  <div class="stat"><span class="num">3</span><span>reavaliações vencendo</span></div>
 </div>
 <div class="grid2">
  <section class="panel"><h3>Aulas do dia</h3>${aulas.map(a=>`<div class="row ${a[3]}"><span class="time">${a[0]}</span><div class="who"><b>${a[1]}</b><small>${a[2]}</small></div>${a[3]?'<span class="tag lime">Meu treino</span>':'<button class="btn ghost sm" data-presenca>Presença</button>'}</div>`).join('')}</section>
  <section class="panel"><h3>Pendências</h3>
   <div class="row"><span class="ico"><i class="ti ti-phone"></i></span><div class="who"><b>Ligar para Larissa Nunes</b><small>O treino avulso completa 90 dias em 15/12. Veja se precisa de ajuste.</small></div></div>
   <div class="row"><span class="ico"><i class="ti ti-file-alert"></i></span><div class="who"><b>Atestado de Marcos Teixeira</b><small>Vence em 20/12. Pedir o novo na aula de hoje.</small></div></div>
   <div class="row"><span class="ico"><i class="ti ti-receipt"></i></span><div class="who"><b>Pedro Alves com mensalidade em atraso</b><small>${brl(290)} vencidos em 05/12. Mensagem de cobrança pronta.</small></div></div>
   <div class="row"><span class="ico"><i class="ti ti-ticket"></i></span><div class="who"><b>Juliana Prado com 2 aulas no pacote</b><small>Mensagem de renovação pronta para enviar.</small></div></div>
  </section>
 </div>`;
}

function alunos(){
 if(st.ficha) return ficha(ALUNOS.find(a=>a.id===st.ficha));
 const f=st.sub.alunos, q=st.q.toLowerCase();
 const list=ALUNOS.filter(a=>(f==='todos'||a.m.toLowerCase()===f)&&a.n.toLowerCase().includes(q));
 return `<div class="head"><div><h1>Alunos</h1><p>${ALUNOS.length} alunos ativos, contando os de treino avulso.</p></div><button class="btn" data-toast="Formulário de novo aluno aberto"><i class="ti ti-user-plus"></i>Novo aluno</button></div>
 <label class="search"><i class="ti ti-search"></i><input id="busca" placeholder="Buscar pelo nome" value="${st.q}"></label>
 <div class="tabs">${[['todos','Todos'],['presencial','Presencial'],['online','Online'],['avulso','Avulso']].map(([k,l])=>`<button data-sub="${k}" class="${f===k?'on':''}">${l}</button>`).join('')}</div>
 <div class="list">${list.map(a=>`<button class="item" data-ficha="${a.id}"><span class="av">${ini(a.n)}</span><span class="who" style="flex:1"><b>${a.n}</b><br><small style="color:var(--mute)">${a.m} · ${a.p} · ${a.o}</small></span><span class="tag ${a.st[1]}">${a.st[0]}</span></button>`).join('')||'<p class="note">Nenhum aluno encontrado com esse nome.</p>'}</div>`;
}

function ficha(a){
 const T=['Ficha','Saúde','Avaliações','Evolução','Histórico'];
 const d=(x,y,u,inv)=>{const v=(y-x);const good=inv?v>0:v<0;return `<div class="stat"><span class="num ${good?'lime':''}">${y.toLocaleString('pt-BR')}${u}</span><span>antes ${x.toLocaleString('pt-BR')}${u}, ${v>0?'+':''}${v.toLocaleString('pt-BR',{maximumFractionDigits:1})}${u}</span></div>`};
 let body='';
 if(st.fichaTab==='Ficha') body=`<div class="kv"><div><small>Telefone</small>${a.tel}</div><div><small>Objetivo</small>${a.o}</div><div><small>Plano</small>${a.p}</div><div><small>Modalidade</small>${a.m}</div><div><small>Aluno desde</small>${a.ini}</div><div><small>Treino atual</small>Inferiores A e superiores A</div></div>`;
 if(st.fichaTab==='Saúde') body=`<div class="kv"><div><small>Anamnese</small>Preenchida pelo link em ${a.ini}</div><div><small>PAR-Q</small>${a.id===4?'1 resposta positiva, atestado pedido':'Sem fator de risco'}</div><div><small>Atestado</small>${a.id===4?'Válido até 20/12/2026':'Não exigido'}</div><div><small>Restrições</small>${a.id===4?'Evitar impacto no joelho direito':'Nenhuma informada'}</div></div><p class="note" style="margin-top:14px"><i class="ti ti-lock"></i> Dados de saúde visíveis só para o dono e o professor do aluno.</p>`;
 if(st.fichaTab==='Avaliações') body=`<div class="wrap-scroll"><table><thead><tr><th>Data</th><th class="r">Peso</th><th class="r">Gordura</th><th class="r">Cintura</th></tr></thead><tbody><tr><td>01/12/2026</td><td class="r">${a.peso[1]} kg</td><td class="r">${a.gord[1]}%</td><td class="r">${a.cint[1]} cm</td></tr><tr><td>01/09/2026</td><td class="r">${a.peso[0]} kg</td><td class="r">${a.gord[0]}%</td><td class="r">${a.cint[0]} cm</td></tr></tbody></table></div><button class="btn" style="margin-top:16px" data-toast="Relatório de evolução gerado em PDF"><i class="ti ti-file-type-pdf"></i>Gerar relatório de evolução</button>`;
 if(st.fichaTab==='Evolução') body=`<div class="stats">${d(a.peso[0],a.peso[1],' kg')}${d(a.gord[0],a.gord[1],'%')}${d(a.cint[0],a.cint[1],' cm')}<div class="stat"><span class="num lime">+15 kg</span><span>de carga no agachamento</span></div></div>`;
 if(st.fichaTab==='Histórico') body=['07/12 · Treino superiores A · 52 min','05/12 · Treino inferiores A · 48 min','03/12 · Falta avisada, reposição marcada para 09/12','01/12 · Reavaliação física'].map(h=>`<div class="row"><span class="ico"><i class="ti ti-history"></i></span><div class="who">${h}</div></div>`).join('');
 return `<button class="back" data-voltar><i class="ti ti-arrow-left"></i>Voltar para alunos</button>
 <div class="head"><div style="display:flex;gap:16px;align-items:center"><span class="av" style="width:64px;height:64px;font-size:22px">${ini(a.n)}</span><div><h1>${a.n}</h1><p>${a.m} · ${a.p}</p></div></div><span class="tag ${a.st[1]}">${a.st[0]}</span></div>
 <div class="tabs">${T.map(t=>`<button data-ftab="${t}" class="${st.fichaTab===t?'on':''}">${t}</button>`).join('')}</div>
 <section class="panel">${body}</section>`;
}

function exCard(x,i,mode){
 const pic=x.f?fig(x.f):`<div class="soon"><i class="ti ti-pencil"></i>Ilustração em produção</div>`;
 return `<article class="ex"><div class="pic">${pic}</div><div class="info"><b>${x.n}</b><small>${x.m} · ${x.e}</small>${mode?`<button class="btn sm add" data-add="${i}"><i class="ti ti-plus"></i>Adicionar</button>`:''}</div></article>`;
}

function treinos(){
 const s=st.sub.treinos;
 const tabs=`<div class="tabs">${[['banco','Banco de exercícios'],['montar','Montar treino'],['modelos','Modelos']].map(([k,l])=>`<button data-sub="${k}" class="${s===k?'on':''}">${l}</button>`).join('')}</div>`;
 const G=['Todos',...new Set(EX.map(e=>e.g))];
 if(s==='banco') return `<div class="head"><div><h1>Treinos</h1><p>${EX.length} exercícios no banco. O músculo principal aparece em laranja forte.</p></div></div>${tabs}
  <div class="tabs">${G.map(g=>`<button data-grupo="${g}" class="${st.grupo===g?'on':''}">${g}</button>`).join('')}</div>
  <div class="bank">${EX.map((x,i)=>[x,i]).filter(([x])=>st.grupo==='Todos'||x.g===st.grupo).map(([x,i])=>exCard(x,i,true)).join('')}</div>`;
 if(s==='modelos') return `<div class="head"><div><h1>Treinos</h1><p>Modelos prontos para começar um treino novo mais rápido.</p></div></div>${tabs}
  <div class="list">${[['Inferiores A','5 exercícios · Hipertrofia'],['Superiores A','6 exercícios · Hipertrofia'],['Corpo inteiro iniciante','7 exercícios · Adaptação'],['Fortalecimento de joelho','5 exercícios · Sem impacto']].map(m=>`<button class="item" data-go="treinos" data-sub="montar"><span class="ico"><i class="ti ti-clipboard-list"></i></span><span style="flex:1"><b>${m[0]}</b><br><small style="color:var(--mute)">${m[1]}</small></span><i class="ti ti-chevron-right"></i></button>`).join('')}</div>`;
 const al=ALUNOS.find(a=>a.id===st.alunoBuild);
 return `<div class="head"><div><h1>Montar treino</h1><p>Escolha o aluno, toque nos exercícios e preencha séries, repetições e carga.</p></div></div>${tabs}
 <div class="builder">
  <section class="panel"><h3>Banco de exercícios</h3>${EX.map((x,i)=>`<div class="pick"><span class="mini">${x.f?fig(x.f):'<i class="ti ti-pencil"></i>'}</span><div class="who" style="flex:1"><b>${x.n}</b><br><small style="color:var(--mute)">${x.m}</small></div><button class="icon-btn" data-add="${i}" aria-label="Adicionar ${x.n}"><i class="ti ti-plus"></i></button></div>`).join('')}</section>
  <section class="panel"><label class="note" for="sel-aluno">Aluno</label>
   <select id="sel-aluno" style="width:100%;margin:6px 0 16px;background:var(--s2);border:1px solid var(--line);border-radius:12px;padding:10px;min-height:46px;font-size:16px">${ALUNOS.map(a=>`<option value="${a.id}" ${a.id===st.alunoBuild?'selected':''}>${a.n}</option>`).join('')}</select>
   <h3>Inferiores A para ${al.n.split(' ')[0]}</h3>
   ${st.build.length?st.build.map((b,k)=>`<div class="set"><b class="nm">${EX[b.i].n}</b>${[['s','Séries'],['r','Repetições'],['c','Carga kg']].map(([f,l])=>`<label><span class="lbl">${l}</span><input type="number" inputmode="numeric" min="0" id="b-${k}-${f}" data-k="${k}" data-f="${f}" value="${b[f]}"></label>`).join('')}<button class="icon-btn" data-rm="${k}" aria-label="Remover"><i class="ti ti-trash"></i></button></div>`).join(''):'<p class="note">Nenhum exercício ainda. Toque em + no banco ao lado.</p>'}
   <button class="btn full" style="margin-top:16px" data-salvar ${st.build.length?'':'disabled'}><i class="ti ti-send"></i>Salvar e enviar ao aplicativo</button>
  </section>
 </div>`;
}

function agenda(){
 const D=[['Seg 7',[['07:00','Camila Rocha'],['08:30','Marcos Teixeira'],['18:00','Rafael Lima']]],['Ter 8',[['06:30','Meu treino','mine'],['07:00','Camila Rocha'],['08:30','Marcos Teixeira'],['10:00','Juliana Prado'],['18:00','Rafael Lima'],['19:30','Pedro Alves']],1],['Qua 9',[['06:30','Meu treino','mine'],['07:00','Camila Rocha'],['10:00','Camila Rocha, reposição','rep'],['18:00','Rafael Lima']]],['Qui 10',[['08:30','Marcos Teixeira'],['10:00','Juliana Prado'],['16:00','Aula experimental, Thiago Moura']]],['Sex 11',[['06:30','Meu treino','mine'],['07:00','Camila Rocha'],['19:30','Pedro Alves']]],['Sáb 12',[['09:00','Avaliação de Rafael Lima']]]];
 return `<div class="head"><div><h1>Agenda</h1><p>Semana de 7 a 12 de dezembro. Seus treinos ficam bloqueados para nenhuma aula ocupar o horário.</p></div><button class="btn" data-toast="Nova aula marcada"><i class="ti ti-plus"></i>Marcar aula</button></div>
 <div class="week">${D.map(([d,s,t])=>`<div class="day ${t?'today':''}"><h3>${d}</h3>${s.map(x=>`<div class="slot ${x[2]||''}"><b>${x[0]}</b>${x[1]}</div>`).join('')}</div>`).join('')}</div>
 <p class="note" style="margin-top:14px">Verde: seu treino. Tracejado: reposição de falta avisada.</p>`;
}

function fin(){
 const s=st.sub.fin;
 const tabs=`<div class="tabs">${[['resumo','Resumo'],['planos','Planos e preços'],['receb','Recebimentos']].map(([k,l])=>`<button data-sub="${k}" class="${s===k?'on':''}">${l}</button>`).join('')}</div>`;
 const head=`<div class="head"><div><h1>Financeiro</h1><p>Dezembro de 2026</p></div></div>${tabs}`;
 if(s==='planos') return head+`<section class="panel wrap-scroll"><table><thead><tr><th>Plano</th><th>Como funciona</th><th class="r">Valor</th></tr></thead><tbody>${[['Mensal 2x por semana','Mensalidade, 8 aulas por mês',480],['Mensal 3x por semana','Mensalidade, 12 aulas por mês',650],['Mensal online','Treino no aplicativo com correção por vídeo',290],['Pacote de 10 aulas','Válido por 60 dias',900],['Treino avulso','Treino montado, válido por 90 dias, com retorno',250],['Treino avulso com revisão','Treino montado e 1 revisão em até 90 dias',350]].map(p=>`<tr><td><b>${p[0]}</b></td><td>${p[1]}</td><td class="r">${brl(p[2])}</td></tr>`).join('')}</tbody></table></section>`;
 if(s==='receb') return head+`<section class="panel wrap-scroll"><table><thead><tr><th>Aluno</th><th>Referente</th><th>Vencimento</th><th class="r">Valor</th><th>Situação</th></tr></thead><tbody>${[['Camila Rocha','Mensal 3x','10/12',650,['A vencer','']],['Marcos Teixeira','Mensal 2x','10/12',480,['A vencer','']],['Rafael Lima','Mensal online','05/12',290,['Pago','lime']],['Pedro Alves','Mensal online','05/12',290,['Em atraso','warn']],['Ana Costa','Treino avulso','02/12',250,['Pago','lime']],['Juliana Prado','Pacote de 10 aulas','20/10',900,['Pago','lime']]].map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td class="r">${brl(r[3])}</td><td><span class="tag ${r[4][1]}">${r[4][0]}</span></td></tr>`).join('')}</tbody></table></section>`;
 return head+`<div class="stats"><div class="stat"><span class="num lime">${brl(9840)}</span><span>recebido em dezembro</span></div><div class="stat"><span class="num">${brl(3150)}</span><span>a receber</span></div><div class="stat"><span class="num warn">${brl(290)}</span><span>em atraso</span></div><div class="stat"><span class="num">${brl(610)}</span><span>de despesas, com taxa da academia</span></div></div>
 <section class="panel"><h3>De onde veio a receita</h3>${[['Mensalidades',7100],['Pacotes de aulas',1800],['Treinos avulsos',940]].map(([l,v])=>`<div style="margin:12px 0"><div style="display:flex;justify-content:space-between"><span>${l}</span><b>${brl(v)}</b></div><div style="height:10px;background:var(--s2);border-radius:99px;margin-top:6px"><div style="height:100%;width:${v/98.4}%;background:var(--lime);border-radius:99px"></div></div></div>`).join('')}</section>`;
}

function vendas(){
 const s=st.sub.vendas;
 const tabs=`<div class="tabs">${[['contatos','Contatos'],['avulsos','Treinos avulsos']].map(([k,l])=>`<button data-sub="${k}" class="${s===k?'on':''}">${l}</button>`).join('')}</div>`;
 if(s==='avulsos') return `<div class="head"><div><h1>Treinos avulsos</h1><p>Retorno padrão de 90 dias, com aviso para você ligar 7 dias antes.</p></div><button class="btn" data-toast="Novo treino avulso registrado"><i class="ti ti-plus"></i>Vender treino avulso</button></div>${tabs}
 <section class="panel wrap-scroll"><table><thead><tr><th>Cliente</th><th>Tipo</th><th>Entrega</th><th>Retorno</th><th>Situação</th></tr></thead><tbody>${[['Larissa Nunes','Treino avulso','16/09','15/12',['Ligar esta semana','warn']],['Thiago Moura','Com revisão','03/11','01/02',['Entregue','lime']],['Ana Costa','Treino avulso','','',['Em montagem','']],['Paulo Reis','Treino avulso','','',['Aguardando anamnese','']]].map(r=>`<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]||'Pendente'}</td><td>${r[3]||'Depois da entrega'}</td><td><span class="tag ${r[4][1]}">${r[4][0]}</span></td></tr>`).join('')}</tbody></table></section>`;
 const P=[['Novo contato',[['Fernanda Lopes','Instagram, quer emagrecer'],['Bruno Sá','Indicação de Camila']]],['Aula experimental',[['Thiago Moura','Quinta, 10/12 às 16:00']]],['Proposta enviada',[['Clara Dias','Mensal 2x, aguardando resposta']]],['Fechado',[['Ana Costa','Treino avulso, pago em 02/12']]]];
 return `<div class="head"><div><h1>Vendas</h1><p>Interessados do primeiro contato até o fechamento.</p></div><button class="btn" data-toast="Novo contato registrado"><i class="ti ti-plus"></i>Novo contato</button></div>${tabs}
 <div class="pipe">${P.map(([t,c])=>`<div class="col"><h3>${t}<span class="tag">${c.length}</span></h3>${c.map(x=>`<div class="card"><b>${x[0]}</b><small>${x[1]}</small></div>`).join('')}</div>`).join('')}</div>`;
}

const VIEWS={hoje,alunos,treinos,agenda,fin,vendas};
function render(){nav();$('#main').innerHTML=VIEWS[st.tab]()}

const TREINO=[{i:0,s:4,r:10,c:40},{i:1,s:3,r:12,c:10},{i:2,s:4,r:10,c:30},{i:3,s:3,r:12,c:30}];
function phone(){
 const T=['Treino','Evolução','Plano'];
 let b='';
 if(st.ph==='Treino') b=`<h3 style="margin-bottom:12px">Treino A · 4 exercícios</h3>`+TREINO.map((t,k)=>{const x=EX[t.i];return `<div class="wk"><div class="pic">${x.f?fig(x.f):'<div class="ex" style="border:0;background:none"><div class="pic" style="height:190px"><div class="soon"><i class="ti ti-pencil"></i>Ilustração em produção</div></div></div>'}</div><div class="in"><b>${x.n}</b><div class="note">${t.s} séries de ${t.r} · ${x.m}</div><div class="sets">${Array.from({length:t.s},(_,j)=>`<button class="${st.done[k+'-'+j]?'done':''}" data-serie="${k}-${j}" aria-label="Série ${j+1}">${j+1}</button>`).join('')}</div><label class="load">Carga usada <input id="carga-${k}" type="number" inputmode="decimal" data-carga="${k}" value="${st.cargas[k]??t.c}"> kg</label></div></div>`}).join('')+
  `<button class="btn full" data-pres>${st.presenca?'<i class="ti ti-check"></i>Presença confirmada':'<i class="ti ti-circle-check"></i>Confirmar presença'}</button>`;
 if(st.ph==='Evolução') b=`<div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="stat"><span class="num lime">61,8 kg</span><span>peso, antes 64,2</span></div><div class="stat"><span class="num lime">24,1%</span><span>gordura, antes 27,5</span></div><div class="stat"><span class="num lime">70 cm</span><span>cintura, antes 74</span></div><div class="stat"><span class="num lime">+15 kg</span><span>no agachamento</span></div></div><p class="note">Próxima reavaliação em 01/03/2027.</p>`;
 if(st.ph==='Plano') b=`<div class="kv" style="grid-template-columns:minmax(0,1fr)"><div><small>Plano</small>Mensal 3x por semana · ${brl(650)}</div><div><small>Próximo vencimento</small>10/12/2026</div><div><small>Aulas no mês</small>5 de 12 feitas</div></div><h3 style="margin:18px 0 8px">Recibos</h3>${['Novembro · '+brl(650),'Outubro · '+brl(650),'Setembro · '+brl(650)].map(r=>`<div class="row"><span class="ico"><i class="ti ti-receipt"></i></span><div class="who">${r}</div></div>`).join('')}`;
 $('#phone').innerHTML=`<div class="ph-top"><h2>Olá, Camila</h2><p>Terça, 8 de dezembro · aula às 07:00</p></div><div class="ph-tabs">${T.map(t=>`<button data-ph="${t}" class="${st.ph===t?'on':''}">${t}</button>`).join('')}</div><div class="ph-body">${b}</div>`;
}

document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 const d=t.dataset;
 if(d.view){document.querySelectorAll('.switch button').forEach(b=>b.classList.toggle('on',b===t));const a=d.view==='aluno';$('#personal').style.display=a?'none':'';$('#aluno').style.display=a?'flex':'none';if(a)phone();return}
 if(d.tab){st.tab=d.tab;st.ficha=null;render();window.scrollTo(0,0);return}
 if(d.go){st.tab=d.go;if(d.sub)st.sub[d.go]=d.sub;render();window.scrollTo(0,0);return}
 if(d.sub){st.sub[st.tab]=d.sub;render();return}
 if(d.ficha){st.ficha=+d.ficha;st.fichaTab='Ficha';render();window.scrollTo(0,0);return}
 if('voltar' in d){st.ficha=null;render();return}
 if(d.ftab){st.fichaTab=d.ftab;render();return}
 if(d.grupo){st.grupo=d.grupo;render();return}
 if(d.add){const i=+d.add;st.build.push({i,s:3,r:12,c:0});if(st.tab!=='treinos'||st.sub.treinos!=='montar'){st.tab='treinos';st.sub.treinos='montar'}render();toast(EX[i].n+' adicionado ao treino');return}
 if(d.rm){st.build.splice(+d.rm,1);render();return}
 if('salvar' in d){const a=ALUNOS.find(x=>x.id===st.alunoBuild);toast('Treino enviado ao aplicativo de '+a.n.split(' ')[0]);return}
 if('presenca' in d){t.outerHTML='<span class="tag lime"><i class="ti ti-check"></i>Presente</span>';toast('Presença registrada');return}
 if(d.toast){toast(d.toast);return}
 if(d.ph){st.ph=d.ph;phone();return}
 if(d.serie){st.done[d.serie]=!st.done[d.serie];t.classList.toggle('done');return}
 if('pres' in d){st.presenca=!st.presenca;phone();if(st.presenca)toast('Presença confirmada. Bom treino!');return}
});
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='busca'){st.q=t.value;const pos=t.selectionStart;render();const n=$('#busca');n.focus();n.setSelectionRange(pos,pos)}
 if(t.dataset.k){st.build[+t.dataset.k][t.dataset.f]=+t.value}
 if(t.dataset.carga){st.cargas[t.dataset.carga]=t.value}
});
document.addEventListener('change',e=>{if(e.target.id==='sel-aluno'){st.alunoBuild=+e.target.value;render()}});
render();
