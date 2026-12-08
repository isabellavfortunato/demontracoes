// Demonstração: dados fictícios da floricultura, gravados no banco em memória antes de o sistema abrir.
// Todas as datas são contadas a partir do dia em que a página abre. Nomes, telefones e endereços são inventados.
import { __semear } from './_firebase/firebase-firestore.js';

const UID = 'demonstracao';
const SLUG = 'jardim-das-hortensias';
const NOME_LOJA = 'Jardim das Hortênsias';
const AGORA = Date.now();

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDias(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  const x = new Date(a, m - 1, d + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
const H = hoje();
const D = (n) => addDias(H, n);
const MD = (n) => D(n).slice(5);
// Milissegundos de um dia e hora (para criadoEm e entregueEm).
function ms(dia, hora = '10:00') {
  const [a, m, d] = dia.split('-').map(Number);
  const [hh, mm] = hora.split(':').map(Number);
  return new Date(a, m - 1, d, hh, mm).getTime();
}
const somenteDigitos = (s) => String(s).replace(/\D/g, '').slice(-11);

// Sorteio fixo, para o exemplo sair sempre igual.
let semente = 20261208;
function sorte() { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; }
const escolher = (arr) => arr[Math.floor(sorte() * arr.length)];

// ---------- Loja ----------
const FAIXAS = ['08:00 às 12:00', '12:00 às 15:00', '15:00 às 18:00'];
const BAIRROS = [
  { n: 'Botafogo', t: 15 }, { n: 'Flamengo', t: 15 }, { n: 'Laranjeiras', t: 18 }, { n: 'Copacabana', t: 20 },
  { n: 'Tijuca', t: 25 }, { n: 'Leblon', t: 25 }, { n: 'Barra da Tijuca', t: 35 },
];
const taxaDe = (b) => (BAIRROS.find((x) => x.n === b) || { t: 20 }).t;
const config = {
  nomeLoja: NOME_LOJA, whatsapp: '(21) 99000-0100', endereco: 'Rua das Camélias, 120, loja B, Botafogo',
  pixChave: 'pix@exemplo.com', pixNome: 'Jardim das Hortênsias Flores', slug: SLUG, vitrineAtiva: true,
  aviso: 'Pedidos para o mesmo dia até as 15h. Entregamos de segunda a sábado.',
  faixas: FAIXAS, limite: 8, horaLimite: '15:00', retirada: true, bairros: BAIRROS,
  diasFresco: 3, diasAlerta: 5, baixaAuto: true, comissaoPadrao: 12, prazoMeses: 24, atualizadoEm: AGORA,
};

// ---------- Catálogo ----------
const produtos = {
  prodBuque12Rosas: { nome: 'Buquê de 12 rosas vermelhas', categoria: 'Buquês', preco: 189, descricao: 'Doze rosas vermelhas com folhagem e papel kraft.', receita: [{ f: 'Rosa vermelha', q: 12 }, { f: 'Eucalipto', q: 3 }], online: true, ativo: true },
  prodBuqueCampo: { nome: 'Buquê do campo', categoria: 'Buquês', preco: 129, descricao: 'Margaridas, lisianthus e mosquitinho, leve e alegre.', receita: [{ f: 'Margarida', q: 6 }, { f: 'Lisianthus', q: 4 }, { f: 'Mosquitinho', q: 2 }], online: true, ativo: true },
  prodBuqueGirassois: { nome: 'Buquê de girassóis', categoria: 'Buquês', preco: 149, descricao: 'Seis girassóis com folhagem verde.', receita: [{ f: 'Girassol', q: 6 }, { f: 'Eucalipto', q: 2 }], online: true, ativo: true },
  prodBuqueRosasBrancas: { nome: 'Buquê de rosas brancas', categoria: 'Buquês', preco: 179, descricao: 'Doze rosas brancas, ótimo para aniversário de casamento.', receita: [{ f: 'Rosa branca', q: 12 }, { f: 'Mosquitinho', q: 1 }], online: true, ativo: true },
  prodArranjoOrquidea: { nome: 'Orquídea phalaenopsis no cachepô', categoria: 'Plantas e vasos', preco: 159, descricao: 'Orquídea branca de duas hastes em cachepô de cerâmica.', receita: [{ f: 'Orquídea phalaenopsis', q: 1 }], online: true, ativo: true },
  prodArranjoMesa: { nome: 'Arranjo de mesa', categoria: 'Arranjos', preco: 219, descricao: 'Arranjo baixo com rosas, lisianthus e hortênsia.', receita: [{ f: 'Rosa champanhe', q: 6 }, { f: 'Lisianthus', q: 4 }, { f: 'Hortênsia', q: 1 }], online: true, ativo: true },
  prodCestaCafe: { nome: 'Cesta café da manhã com flores', categoria: 'Cestas e presentes', preco: 249, descricao: 'Cesta com pães, frutas, suco e um mini buquê.', receita: [{ f: 'Margarida', q: 4 }, { f: 'Mosquitinho', q: 1 }], online: true, ativo: true },
  prodCoroa: { nome: 'Coroa de flores tradicional', categoria: 'Coroas e fúnebres', preco: 390, descricao: 'Coroa com crisântemos e rosas brancas, faixa inclusa.', receita: [{ f: 'Crisântemo', q: 20 }, { f: 'Rosa branca', q: 12 }], online: true, ativo: true },
  prodCoroaGrande: { nome: 'Coroa de flores grande', categoria: 'Coroas e fúnebres', preco: 590, descricao: 'Coroa grande com lírios, rosas e crisântemos, faixa inclusa.', receita: [{ f: 'Crisântemo', q: 30 }, { f: 'Lírio branco', q: 6 }, { f: 'Rosa branca', q: 12 }], online: false, ativo: true },
  prodRosaAvulsa: { nome: 'Rosa avulsa', categoria: 'Flores avulsas', preco: 14, descricao: 'Uma rosa com celofane e laço.', receita: [{ f: 'Rosa vermelha', q: 1 }], online: true, ativo: true },
  prodChocolate: { nome: 'Caixa de chocolates', categoria: 'Adicionais', preco: 45, descricao: 'Caixa com 9 bombons artesanais.', receita: [], online: true, ativo: true },
  prodUrso: { nome: 'Ursinho de pelúcia', categoria: 'Adicionais', preco: 59, descricao: 'Ursinho de 25 cm.', receita: [], online: true, ativo: true },
  prodVasoLirio: { nome: 'Vaso de lírios', categoria: 'Plantas e vasos', preco: 139, descricao: 'Lírios em vaso de vidro.', receita: [{ f: 'Lírio branco', q: 5 }], online: false, ativo: false },
};
const P = (pid, q = 1) => ({ pid, n: produtos[pid].nome, q, p: produtos[pid].preco });

// ---------- Clientes ----------
const pessoas = [
  ['Mariana Lacerda', '(21) 99000-0101'], ['Ricardo Fontes', '(21) 99000-0102'], ['Juliana Barreto', '(21) 99000-0103'],
  ['Paulo Henrique Sá', '(21) 99000-0104'], ['Camila Antunes', '(21) 99000-0105'], ['Fernando Telles', '(21) 99000-0106'],
  ['Beatriz Moraes', '(21) 99000-0107'], ['Lucas Prado', '(21) 99000-0108'], ['Renata Viana', '(21) 99000-0109'],
  ['Gustavo Arantes', '(21) 99000-0110'], ['Patrícia Duarte', '(21) 99000-0111'], ['André Coutinho', '(21) 99000-0112'],
  ['Helena Rocha', '(21) 99000-0113'], ['Thiago Mendonça', '(21) 99000-0114'],
];
// Duas clientes que compraram nesta época do ano passado e não voltaram.
const sumidos = [['Sandra Valadares', '(21) 99000-0115'], ['Roberto Quintela', '(21) 99000-0116']];
const destinatarios = ['Ana Clara', 'Dona Lourdes', 'Vanessa', 'Marcela', 'Sílvia', 'Gabriela', 'Teresa', 'Luíza', 'Carolina', 'Isadora', 'Débora', 'Natália'];
const ruas = ['Rua das Acácias', 'Rua dos Jasmins', 'Rua das Violetas', 'Avenida dos Ipês', 'Rua das Tulipas', 'Rua dos Girassóis', 'Travessa das Begônias', 'Rua das Magnólias', 'Avenida das Palmeiras', 'Rua dos Cravos'];
const endereco = () => `${escolher(ruas)}, ${Math.floor(sorte() * 900) + 20}${sorte() > 0.5 ? ', apto ' + (Math.floor(sorte() * 12) + 1) * 100 + Math.floor(sorte() * 4 + 1) : ''}`;

const clientes = {};
for (const [nome, tel] of [...pessoas, ...sumidos]) {
  clientes[somenteDigitos(tel)] = { nome, telefone: tel, datas: [], obs: '', pedidos: 0, criadoEm: ms(D(-420)) };
}
const cid = (i) => somenteDigitos(pessoas[i][1]);
// Datas para lembrar que caem nos próximos 30 dias, e outras mais longe.
clientes[cid(0)].datas = [{ d: MD(3), m: 'Aniversário', p: 'Ana Clara' }, { d: MD(120), m: 'Dia das Mães', p: 'Dona Lourdes' }];
clientes[cid(0)].obs = 'Prefere rosas vermelhas. Sempre pede cartão escrito à mão.';
clientes[cid(1)].datas = [{ d: MD(9), m: 'Aniversário de casamento', p: 'Vanessa' }];
clientes[cid(2)].datas = [{ d: MD(16), m: 'Aniversário', p: 'Marcela' }];
clientes[cid(4)].datas = [{ d: MD(24), m: 'Namoro', p: 'Lucas' }];
clientes[cid(6)].datas = [{ d: MD(1), m: 'Aniversário', p: 'Teresa' }];
clientes[cid(9)].datas = [{ d: MD(75), m: 'Formatura', p: 'Isadora' }];
clientes[cid(3)].obs = 'Empresa: pede arranjo de mesa toda segunda para a recepção.';

// ---------- Pedidos ----------
const pedidos = {};
const entregas = {};
let seq = 0;
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function novoId() {
  seq++;
  let s = '';
  let n = seq * 7919 + 104729;
  for (let i = 0; i < 6; i++) { s += LETRAS[n % LETRAS.length]; n = Math.floor(n / LETRAS.length) + i * 13; }
  return s + 'demo' + String(seq).padStart(4, '0');
}
const ENT1 = 'entregadorDemo0000000001';
const ENT2 = 'entregadorDemo0000000002';

function pedido(o) {
  const id = o.id || novoId();
  const c = o.cli !== undefined ? (Array.isArray(o.cli) ? o.cli : pessoas[o.cli]) : null;
  const retirada = !!o.retirada;
  const bairro = retirada ? '' : (o.bairro || escolher(BAIRROS).n);
  const p = {
    origem: o.origem || 'whatsapp', status: o.status || 'novo', data: o.data, faixa: o.faixa ?? FAIXAS[0], urgente: !!o.urgente,
    velorioLocal: o.velorioLocal || '', velorioHora: o.velorioHora || '',
    compradorNome: c ? c[0] : (o.compradorNome || 'Cliente do balcão'), compradorTel: c ? c[1] : '',
    destNome: o.destNome ?? (retirada ? '' : escolher(destinatarios)), destTel: o.destTel ?? (retirada ? '' : `(21) 99000-0${Math.floor(sorte() * 300) + 300}`),
    retirada, bairro, endereco: retirada ? '' : (o.endereco || endereco()), referencia: o.referencia || '',
    cartao: o.cartao || '', anonimo: !!o.anonimo, itens: o.itens, taxa: retirada ? 0 : (o.taxa ?? taxaDe(bairro)), desconto: o.desconto || 0,
    pagamento: o.pagamento || 'pago', formaPag: o.formaPag || 'pix', obs: o.obs || '',
    dataEspecial: o.dataEspecial || '', motivoData: o.motivoData || '', conferido: o.conferido ?? true, baixaFeita: !!o.baixaFeita,
    criadoEm: o.criadoEm || ms(addDias(o.data, -1), '16:30'), atualizadoEm: AGORA,
  };
  if (o.origem === 'site') p.vitrine = SLUG;
  if (c) p.clienteId = somenteDigitos(c[1]);
  if (o.status === 'entregue') { p.recebidoPor = o.recebidoPor || (retirada ? p.compradorNome : p.destNome); p.entregueEm = o.entregueEm || ms(o.data, '11:40'); }
  if (o.status === 'cancelado') p.motivoCancel = o.motivoCancel || 'Cliente desistiu';
  p.total = Math.round((p.itens.reduce((s, i) => s + i.q * i.p, 0) + p.taxa - p.desconto) * 100) / 100;
  pedidos[id] = p;
  if (p.clienteId) {
    const cl = clientes[p.clienteId];
    if (p.status !== 'cancelado') cl.pedidos++;
    if (!cl.ultimo || p.data > cl.ultimo) cl.ultimo = p.data;
  }
  if (o.entregador && !retirada) {
    entregas[id] = {
      entregadorId: o.entregador, status: o.entStatus || (p.status === 'entregue' ? 'entregue' : 'atribuida'), data: p.data, faixa: p.faixa, urgente: p.urgente,
      destNome: p.destNome || p.compradorNome, destTel: p.destTel, bairro: p.bairro, endereco: p.endereco, referencia: p.referencia,
      velorioLocal: p.velorioLocal, velorioHora: p.velorioHora, instrucao: p.obs,
      itensResumo: p.itens.map((i) => `${i.q} ${i.n}`).join(', ').slice(0, 200),
      recebidoPor: p.recebidoPor || '', motivo: o.motivoFalha || '', criadoEm: p.criadoEm, atualizadoEm: AGORA,
    };
    if (p.status === 'entregue') entregas[id].entregueEm = p.entregueEm;
  }
  return id;
}

// Hoje: fila com funeral no topo, montagem, prontos, em rota, entregues e um pedido da vitrine.
pedido({ data: H, origem: 'telefone', cli: 3, urgente: true, velorioLocal: 'Capela 2 do Cemitério Parque das Flores', velorioHora: '14:00', faixa: FAIXAS[1], itens: [P('prodCoroa')], destNome: 'Família Andrade', destTel: '', cartao: 'Com carinho e saudade, dos amigos do escritório.', status: 'montagem', pagamento: 'pago', formaPag: 'link', bairro: 'Botafogo', endereco: 'Rua das Hortênsias, 800, capela 2', obs: 'Faixa: Saudades eternas', entregador: ENT1 });
pedido({ data: H, origem: 'whatsapp', cli: 0, faixa: FAIXAS[0], itens: [P('prodBuque12Rosas'), P('prodChocolate')], destNome: 'Ana Clara', cartao: 'Feliz aniversário, minha filha! Te amo.', status: 'entregue', pagamento: 'pago', bairro: 'Flamengo', entregador: ENT1, recebidoPor: 'Porteiro Severino', entregueEm: ms(H, '10:15'), criadoEm: ms(D(-2), '19:20') });
pedido({ data: H, origem: 'instagram', cli: 1, faixa: FAIXAS[0], itens: [P('prodBuqueGirassois')], destNome: 'Vanessa', cartao: 'Só porque é quarta-feira. Beijo!', status: 'saiu', pagamento: 'pago', formaPag: 'cartao', bairro: 'Laranjeiras', entregador: ENT2, entStatus: 'saiu', baixaFeita: true });
pedido({ data: H, origem: 'whatsapp', cli: 2, faixa: FAIXAS[1], itens: [P('prodArranjoMesa')], destNome: 'Marcela', status: 'pronto', pagamento: 'sinal', bairro: 'Copacabana', referencia: 'Prédio azul em frente à padaria', baixaFeita: true });
pedido({ data: H, origem: 'balcao', cli: 5, faixa: FAIXAS[1], retirada: true, itens: [P('prodArranjoOrquidea')], status: 'pronto', pagamento: 'pendente', formaPag: 'dinheiro', obs: 'Cliente passa para buscar depois do almoço.', baixaFeita: true });
pedido({ data: H, origem: 'whatsapp', cli: 4, faixa: FAIXAS[2], itens: [P('prodBuqueCampo'), P('prodUrso')], destNome: 'Gabriela', cartao: 'Parabéns pela aprovação!', status: 'novo', pagamento: 'pendente', bairro: 'Tijuca' });
pedido({ data: H, origem: 'telefone', cli: 7, faixa: FAIXAS[2], itens: [P('prodBuqueRosasBrancas')], destNome: 'Carolina', cartao: '10 anos ao seu lado. Te amo!', status: 'montagem', pagamento: 'pago', formaPag: 'cartao', bairro: 'Leblon', obs: 'Entregar na portaria, não tocar o interfone.' });
pedido({ data: H, origem: 'site', cli: 8, faixa: FAIXAS[2], itens: [P('prodCestaCafe')], destNome: 'Luíza', cartao: 'Bom dia, mãe!', status: 'novo', pagamento: 'pendente', conferido: false, bairro: 'Botafogo', criadoEm: ms(H, '07:42') });
pedido({ data: H, origem: 'balcao', faixa: '', retirada: true, itens: [P('prodRosaAvulsa', 3)], status: 'entregue', pagamento: 'pago', formaPag: 'dinheiro', compradorNome: 'Cliente do balcão', entregueEm: ms(H, '09:30'), criadoEm: ms(H, '09:28'), baixaFeita: true });

// Próximos dias.
pedido({ data: D(1), origem: 'site', cli: 10, faixa: FAIXAS[0], itens: [P('prodBuque12Rosas')], destNome: 'Teresa', cartao: 'Feliz aniversário!', status: 'novo', pagamento: 'pendente', conferido: false, bairro: 'Flamengo', criadoEm: ms(H, '08:05') });
pedido({ data: D(1), origem: 'whatsapp', cli: 3, faixa: FAIXAS[0], itens: [P('prodArranjoMesa')], destNome: 'Recepção Telles & Sá', status: 'novo', pagamento: 'pago', formaPag: 'pix', bairro: 'Botafogo', obs: 'Arranjo fixo de toda semana.' });
pedido({ data: D(1), origem: 'telefone', cli: 11, urgente: true, velorioLocal: 'Capela 5 do Cemitério Jardim da Saudade', velorioHora: '10:00', faixa: FAIXAS[0], itens: [P('prodCoroaGrande')], destNome: 'Família Coutinho', destTel: '', status: 'novo', pagamento: 'pago', formaPag: 'link', bairro: 'Tijuca', endereco: 'Avenida das Palmeiras, 1500, capela 5', obs: 'Faixa: Com amor, seus filhos' });
pedido({ data: D(2), origem: 'instagram', cli: 12, faixa: FAIXAS[1], itens: [P('prodBuqueCampo')], destNome: 'Débora', status: 'novo', pagamento: 'sinal', bairro: 'Copacabana' });
pedido({ data: D(2), origem: 'whatsapp', cli: 6, faixa: FAIXAS[2], itens: [P('prodBuqueGirassois'), P('prodChocolate')], destNome: 'Natália', status: 'novo', pagamento: 'pendente', bairro: 'Laranjeiras' });
pedido({ data: D(3), origem: 'whatsapp', cli: 0, faixa: FAIXAS[0], itens: [P('prodBuque12Rosas', 2)], destNome: 'Ana Clara', cartao: 'Mais um ano de muita luz!', status: 'novo', pagamento: 'pago', bairro: 'Flamengo' });
pedido({ data: D(4), origem: 'site', cli: 13, faixa: FAIXAS[1], itens: [P('prodArranjoOrquidea')], destNome: 'Isadora', status: 'novo', pagamento: 'pendente', conferido: true, bairro: 'Barra da Tijuca' });
pedido({ data: D(5), origem: 'telefone', cli: 9, faixa: FAIXAS[2], itens: [P('prodBuqueRosasBrancas'), P('prodUrso')], destNome: 'Sílvia', status: 'novo', pagamento: 'pago', formaPag: 'cartao', bairro: 'Leblon' });
pedido({ data: D(6), origem: 'whatsapp', cli: 2, faixa: FAIXAS[0], itens: [P('prodCestaCafe')], destNome: 'Marcela', status: 'novo', pagamento: 'pendente', bairro: 'Copacabana' });
pedido({ data: D(9), origem: 'whatsapp', cli: 1, faixa: FAIXAS[2], itens: [P('prodBuqueRosasBrancas')], destNome: 'Vanessa', cartao: 'Feliz aniversário de casamento!', status: 'novo', pagamento: 'sinal', bairro: 'Laranjeiras' });
pedido({ data: D(14), origem: 'instagram', cli: 4, faixa: FAIXAS[1], itens: [P('prodArranjoMesa'), P('prodChocolate')], destNome: 'Mesa da ceia', status: 'novo', pagamento: 'pendente', bairro: 'Tijuca' });

// Histórico dos últimos 40 dias.
const cardapio = ['prodBuque12Rosas', 'prodBuqueCampo', 'prodBuqueGirassois', 'prodBuqueRosasBrancas', 'prodArranjoOrquidea', 'prodArranjoMesa', 'prodCestaCafe', 'prodRosaAvulsa', 'prodCoroa'];
const origens = ['whatsapp', 'whatsapp', 'whatsapp', 'instagram', 'telefone', 'balcao', 'site'];
for (let d = -40; d <= -1; d++) {
  const n = 1 + Math.floor(sorte() * 3);
  for (let k = 0; k < n; k++) {
    const pid = escolher(cardapio);
    const origem = escolher(origens);
    const retirada = origem === 'balcao' || sorte() < 0.12;
    const itens = [P(pid, pid === 'prodRosaAvulsa' ? 1 + Math.floor(sorte() * 6) : 1)];
    if (sorte() < 0.25) itens.push(P(escolher(['prodChocolate', 'prodUrso'])));
    const cancelado = sorte() < 0.04;
    pedido({
      data: D(d), origem, cli: origem === 'balcao' && sorte() < 0.5 ? undefined : Math.floor(sorte() * pessoas.length), retirada,
      faixa: retirada && origem === 'balcao' ? '' : escolher(FAIXAS), itens, urgente: pid === 'prodCoroa', velorioHora: pid === 'prodCoroa' ? '11:00' : '',
      velorioLocal: pid === 'prodCoroa' ? 'Capela 1 do Cemitério Parque das Flores' : '', destTel: pid === 'prodCoroa' ? '' : undefined,
      status: cancelado ? 'cancelado' : 'entregue', pagamento: 'pago', formaPag: escolher(['pix', 'pix', 'cartao', 'dinheiro', 'link']),
      entregador: retirada ? '' : (sorte() < 0.55 ? ENT1 : ENT2), entregueEm: ms(D(d), escolher(['10:20', '13:05', '16:40'])), criadoEm: ms(D(d - 1), '18:00'), baixaFeita: true,
    });
  }
}
// Pedido da semana passada que não foi entregue na primeira tentativa (depois entregue).
pedido({ data: D(-3), origem: 'whatsapp', cli: 12, faixa: FAIXAS[1], itens: [P('prodBuqueCampo')], destNome: 'Débora', status: 'entregue', pagamento: 'pago', bairro: 'Tijuca', entregador: ENT2, recebidoPor: 'Débora', entregueEm: ms(D(-3), '17:10'), baixaFeita: true });

// Ano passado, nesta época: duas clientes que não voltaram.
pedido({ data: D(-352), origem: 'whatsapp', cli: sumidos[0], faixa: FAIXAS[0], itens: [P('prodArranjoMesa')], destNome: 'Escritório Valadares', status: 'entregue', pagamento: 'pago', bairro: 'Botafogo', baixaFeita: true });
pedido({ data: D(-348), origem: 'telefone', cli: sumidos[1], faixa: FAIXAS[2], itens: [P('prodBuque12Rosas'), P('prodChocolate')], destNome: 'Mirela', status: 'entregue', pagamento: 'pago', formaPag: 'cartao', bairro: 'Leblon', baixaFeita: true });
pedido({ data: D(-345), origem: 'whatsapp', cli: 5, faixa: FAIXAS[1], itens: [P('prodBuqueCampo')], destNome: 'Mãe', status: 'entregue', pagamento: 'pago', bairro: 'Copacabana', baixaFeita: true });

// ---------- Estoque de flores ----------
const lotes = {
  loteRosaV1: { flor: 'Rosa vermelha', unidade: 'haste', inicial: 60, quantidade: 22, chegada: D(0), custo: 3.2, fornecedor: 'Atacado Serra Verde' },
  loteRosaV2: { flor: 'Rosa vermelha', unidade: 'haste', inicial: 40, quantidade: 9, chegada: D(-4), custo: 3.0, fornecedor: 'Atacado Serra Verde' },
  loteRosaB: { flor: 'Rosa branca', unidade: 'haste', inicial: 40, quantidade: 18, chegada: D(-1), custo: 3.4, fornecedor: 'Atacado Serra Verde' },
  loteRosaC: { flor: 'Rosa champanhe', unidade: 'haste', inicial: 24, quantidade: 10, chegada: D(-2), custo: 3.6, fornecedor: 'Atacado Serra Verde' },
  loteGirassol: { flor: 'Girassol', unidade: 'haste', inicial: 20, quantidade: 8, chegada: D(-3), custo: 4.5, fornecedor: 'Sítio Bela Flor' },
  loteMargarida: { flor: 'Margarida', unidade: 'maço', inicial: 10, quantidade: 4, chegada: D(-5), custo: 12, fornecedor: 'Sítio Bela Flor' },
  loteLisianthus: { flor: 'Lisianthus', unidade: 'haste', inicial: 30, quantidade: 12, chegada: D(-1), custo: 4.0, fornecedor: 'Atacado Serra Verde' },
  loteMosquitinho: { flor: 'Mosquitinho', unidade: 'maço', inicial: 8, quantidade: 5, chegada: D(-2), custo: 9, fornecedor: 'Sítio Bela Flor' },
  loteEucalipto: { flor: 'Eucalipto', unidade: 'maço', inicial: 10, quantidade: 6, chegada: D(-6), custo: 7, fornecedor: 'Sítio Bela Flor' },
  loteCrisantemo: { flor: 'Crisântemo', unidade: 'haste', inicial: 50, quantidade: 26, chegada: D(-1), custo: 1.8, fornecedor: 'Atacado Serra Verde' },
  loteHortensia: { flor: 'Hortênsia', unidade: 'haste', inicial: 10, quantidade: 3, chegada: D(-7), custo: 8, fornecedor: 'Sítio Bela Flor' },
  loteOrquidea: { flor: 'Orquídea phalaenopsis', unidade: 'vaso', inicial: 6, quantidade: 3, chegada: D(-2), custo: 62, fornecedor: 'Orquidário Monte Claro' },
  loteLirio: { flor: 'Lírio branco', unidade: 'haste', inicial: 12, quantidade: 2, chegada: D(-4), custo: 6.5, fornecedor: 'Atacado Serra Verde' },
};
// Compras de flores mais antigas, já usadas (contam no período).
for (let d = -28; d <= -7; d += 7) {
  lotes['loteAntigoRosa' + -d] = { flor: 'Rosa vermelha', unidade: 'haste', inicial: 80, quantidade: 0, chegada: D(d), custo: 3.1, fornecedor: 'Atacado Serra Verde' };
  lotes['loteAntigoCampo' + -d] = { flor: 'Margarida', unidade: 'maço', inicial: 12, quantidade: 0, chegada: D(d), custo: 11, fornecedor: 'Sítio Bela Flor' };
  lotes['loteAntigoCris' + -d] = { flor: 'Crisântemo', unidade: 'haste', inicial: 40, quantidade: 0, chegada: D(d), custo: 1.8, fornecedor: 'Atacado Serra Verde' };
}
for (const [id, l] of Object.entries(lotes)) l.criadoEm = ms(l.chegada, '07:00') + id.length;

// ---------- Perdas ----------
const perdas = {
  perda1: { flor: 'Rosa vermelha', quantidade: 6, unidade: 'haste', motivo: 'Murchou', dia: D(0), custo: 18, obs: 'Lote da semana passada.' },
  perda2: { flor: 'Hortênsia', quantidade: 2, unidade: 'haste', motivo: 'Murchou', dia: D(-1), custo: 16, obs: '' },
  perda3: { flor: 'Girassol', quantidade: 3, unidade: 'haste', motivo: 'Quebrou ou machucou', dia: D(-2), custo: 13.5, obs: 'Caiu na montagem.' },
  perda4: { flor: 'Margarida', quantidade: 1, unidade: 'maço', motivo: 'Murchou', dia: D(-4), custo: 12, obs: '' },
  perda5: { flor: 'Rosa branca', quantidade: 5, unidade: 'haste', motivo: 'Sobrou do pico', dia: D(-9), custo: 17, obs: 'Sobrou depois do fim de semana.' },
  perda6: { flor: 'Lisianthus', quantidade: 4, unidade: 'haste', motivo: 'Quebrou ou machucou', dia: D(-12), custo: 16, obs: '' },
  perda7: { flor: 'Crisântemo', quantidade: 10, unidade: 'haste', motivo: 'Murchou', dia: D(-17), custo: 18, obs: '' },
  perda8: { flor: 'Rosa vermelha', quantidade: 2, unidade: 'haste', motivo: 'Devolução', dia: D(-22), custo: 6.2, obs: 'Cliente reclamou das pétalas.' },
};
Object.values(perdas).forEach((p, i) => { p.criadoEm = ms(p.dia, '18:00') + i; });

// ---------- Equipe ----------
const equipe = {
  [ENT1]: { nome: 'Wellington Paiva', papel: 'entregador', telefone: '(21) 99000-0201', comissao: 12, ativo: true, criadoEm: ms(D(-200)) },
  [ENT2]: { nome: 'Diego Lobato', papel: 'entregador', telefone: '(21) 99000-0202', comissao: 10, ativo: true, criadoEm: ms(D(-90)) },
};

// ---------- Vitrine pública e ocupação ----------
const CATEGORIAS = ['Buquês', 'Arranjos', 'Cestas e presentes', 'Coroas e fúnebres', 'Plantas e vasos', 'Flores avulsas', 'Adicionais'];
const vitrine = {
  lojaId: UID, nome: NOME_LOJA, whatsapp: config.whatsapp, endereco: config.endereco, pixChave: config.pixChave, pixNome: config.pixNome,
  ativa: true, aviso: config.aviso, faixas: FAIXAS, limite: config.limite, horaLimite: config.horaLimite, retirada: true, bairros: BAIRROS,
  produtos: Object.entries(produtos).filter(([, p]) => p.ativo !== false && p.online)
    .sort((a, b) => CATEGORIAS.indexOf(a[1].categoria) - CATEGORIAS.indexOf(b[1].categoria) || a[1].nome.localeCompare(b[1].nome))
    .map(([id, p]) => ({ id, n: p.nome, d: p.descricao || '', p: p.preco || 0, c: p.categoria })),
  atualizadoEm: AGORA,
};
const ocupacao = {};
for (const p of Object.values(pedidos)) {
  if (p.data < H || p.status === 'cancelado' || !p.faixa) continue;
  ocupacao[p.data] = ocupacao[p.data] || {};
  ocupacao[p.data][p.faixa] = (ocupacao[p.data][p.faixa] || 0) + 1;
}

// ---------- Gravação ----------
const lista = [
  [`usuarios/${UID}/perfil/conta`, { termosVersao: '2026-12-07', termosAceitoEm: ms(D(-200)), marketing: false }],
  [`lojas/${UID}/config/geral`, config],
  [`vitrines/${SLUG}`, vitrine],
];
const col = (nome, obj) => { for (const [id, d] of Object.entries(obj)) lista.push([`lojas/${UID}/${nome}/${id}`, d]); };
for (const [id, p] of Object.entries(produtos)) p.criadoEm = ms(D(-300)) + id.length;
col('produtos', produtos);
col('pedidos', pedidos);
col('entregas', entregas);
col('clientes', clientes);
col('lotes', lotes);
col('perdas', perdas);
col('equipe', equipe);
for (const id of Object.keys(equipe)) lista.push([`vinculos/${id}`, { lojaId: UID, nomeLoja: NOME_LOJA, whatsLoja: config.whatsapp, criadoEm: ms(D(-90)) }]);
for (const [dia, cont] of Object.entries(ocupacao)) lista.push([`vitrines/${SLUG}/ocupacao/${dia}`, cont]);
__semear(lista);
