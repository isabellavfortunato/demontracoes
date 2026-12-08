// Lista branca de campos de cada coleção. É a mesma usada para gerar o firestore.rules
// (script gerar-regras.mjs na raiz do repositório), para que o aplicativo nunca mande
// um campo que as regras recusariam.
//
// Tipos: s = texto (max), n = número (min, max), b = sim ou não, d = data AAAA-MM-DD,
// m = dia e mês MM-DD, l = lista (max itens). req = obrigatório.
//
// Caminhos: lojas/{lojaId}/{coleção}/{id}, em que lojaId é o uid da dona da floricultura.

const QUANDO = { t: 'n', min: 0, max: 99999999999999 };
const VALOR = { t: 'n', min: 0, max: 1000000 };
const QTD = { t: 'n', min: 0, max: 1000000 };
const TEL = { t: 's', max: 20 };

export const SCHEMA = {
  config: {
    nomeLoja: { t: 's', max: 80 },
    whatsapp: TEL,
    endereco: { t: 's', max: 200 },
    pixChave: { t: 's', max: 100 },
    pixNome: { t: 's', max: 80 },
    slug: { t: 's', max: 40 },
    vitrineAtiva: { t: 'b' },
    aviso: { t: 's', max: 300 },
    faixas: { t: 'l', max: 12 },
    limite: { t: 'n', min: 0, max: 500 },
    horaLimite: { t: 's', max: 5 },
    retirada: { t: 'b' },
    bairros: { t: 'l', max: 150 },
    diasFresco: { t: 'n', min: 1, max: 30 },
    diasAlerta: { t: 'n', min: 1, max: 60 },
    baixaAuto: { t: 'b' },
    comissaoPadrao: VALOR,
    prazoMeses: { t: 'n', min: 1, max: 120 },
    atualizadoEm: QUANDO,
  },
  produtos: {
    nome: { t: 's', max: 80, req: true },
    categoria: { t: 's', max: 30 },
    preco: VALOR,
    descricao: { t: 's', max: 300 },
    receita: { t: 'l', max: 30 },
    online: { t: 'b' },
    ativo: { t: 'b' },
    criadoEm: QUANDO,
  },
  pedidos: {
    origem: { t: 's', max: 12, req: true },
    status: { t: 's', max: 12, req: true },
    data: { t: 'd', req: true },
    faixa: { t: 's', max: 30 },
    urgente: { t: 'b' },
    velorioLocal: { t: 's', max: 150 },
    velorioHora: { t: 's', max: 5 },
    compradorNome: { t: 's', max: 80, req: true },
    compradorTel: TEL,
    clienteId: { t: 's', max: 40 },
    destNome: { t: 's', max: 80 },
    destTel: TEL,
    retirada: { t: 'b' },
    bairro: { t: 's', max: 60 },
    endereco: { t: 's', max: 200 },
    referencia: { t: 's', max: 200 },
    cartao: { t: 's', max: 400 },
    anonimo: { t: 'b' },
    itens: { t: 'l', max: 30 },
    taxa: VALOR,
    desconto: VALOR,
    total: VALOR,
    pagamento: { t: 's', max: 12 },
    formaPag: { t: 's', max: 12 },
    obs: { t: 's', max: 500 },
    dataEspecial: { t: 'm' },
    motivoData: { t: 's', max: 30 },
    entregadorId: { t: 's', max: 128 },
    vitrine: { t: 's', max: 40 },
    conferido: { t: 'b' },
    baixaFeita: { t: 'b' },
    motivoCancel: { t: 's', max: 200 },
    recebidoPor: { t: 's', max: 80 },
    entregueEm: QUANDO,
    criadoEm: { t: 'n', min: 0, max: 99999999999999, req: true },
    atualizadoEm: QUANDO,
  },
  entregas: {
    entregadorId: { t: 's', max: 128, req: true },
    status: { t: 's', max: 12, req: true },
    data: { t: 'd', req: true },
    faixa: { t: 's', max: 30 },
    urgente: { t: 'b' },
    destNome: { t: 's', max: 80 },
    destTel: TEL,
    bairro: { t: 's', max: 60 },
    endereco: { t: 's', max: 200, req: true },
    referencia: { t: 's', max: 200 },
    velorioLocal: { t: 's', max: 150 },
    velorioHora: { t: 's', max: 5 },
    instrucao: { t: 's', max: 300 },
    itensResumo: { t: 's', max: 200 },
    recebidoPor: { t: 's', max: 80 },
    entregueEm: QUANDO,
    motivo: { t: 's', max: 200 },
    criadoEm: QUANDO,
    atualizadoEm: QUANDO,
  },
  clientes: {
    nome: { t: 's', max: 80, req: true },
    telefone: TEL,
    datas: { t: 'l', max: 20 },
    obs: { t: 's', max: 300 },
    pedidos: { t: 'n', min: 0, max: 100000 },
    ultimo: { t: 'd' },
    criadoEm: QUANDO,
  },
  lotes: {
    flor: { t: 's', max: 60, req: true },
    unidade: { t: 's', max: 12 },
    inicial: QTD,
    quantidade: QTD,
    chegada: { t: 'd', req: true },
    custo: VALOR,
    fornecedor: { t: 's', max: 80 },
    criadoEm: QUANDO,
  },
  perdas: {
    flor: { t: 's', max: 60, req: true },
    quantidade: QTD,
    unidade: { t: 's', max: 12 },
    motivo: { t: 's', max: 30 },
    dia: { t: 'd', req: true },
    custo: VALOR,
    obs: { t: 's', max: 200 },
    criadoEm: QUANDO,
  },
  equipe: {
    nome: { t: 's', max: 80, req: true },
    papel: { t: 's', max: 12, req: true },
    telefone: TEL,
    comissao: VALOR,
    ativo: { t: 'b' },
    criadoEm: QUANDO,
  },
};

// Campos que a vitrine pública pode mandar ao criar um pedido (sem login).
// O resto (pagamento confirmado, entregador, baixa de estoque) só a dona grava.
export const CAMPOS_PEDIDO_PUBLICO = [
  'origem', 'status', 'data', 'faixa', 'urgente', 'velorioLocal', 'velorioHora',
  'compradorNome', 'compradorTel', 'destNome', 'destTel', 'retirada', 'bairro', 'endereco',
  'referencia', 'cartao', 'anonimo', 'itens', 'taxa', 'total', 'pagamento', 'obs',
  'vitrine', 'conferido', 'criadoEm',
];

// Documento público da vitrine (vitrines/{endereço}). Só a dona grava; qualquer pessoa lê.
export const SCHEMA_VITRINE = {
  lojaId: { t: 's', max: 128, req: true },
  nome: { t: 's', max: 80, req: true },
  whatsapp: TEL,
  endereco: { t: 's', max: 200 },
  pixChave: { t: 's', max: 100 },
  pixNome: { t: 's', max: 80 },
  ativa: { t: 'b' },
  aviso: { t: 's', max: 300 },
  faixas: { t: 'l', max: 12 },
  limite: { t: 'n', min: 0, max: 500 },
  horaLimite: { t: 's', max: 5 },
  retirada: { t: 'b' },
  bairros: { t: 'l', max: 150 },
  produtos: { t: 'l', max: 200 },
  atualizadoEm: QUANDO,
};

// Coleções que entram na cópia de dados e na exclusão da conta.
export const COLECOES = Object.keys(SCHEMA);

function limparCom(campos, dados) {
  const saida = {};
  for (const [k, regra] of Object.entries(campos)) {
    if (!(k in dados) || dados[k] === undefined || dados[k] === null) continue;
    let v = dados[k];
    if (regra.t === 's') {
      v = String(v).trim().slice(0, regra.max);
    } else if (regra.t === 'n') {
      v = Number(v);
      if (!Number.isFinite(v)) continue;
      v = Math.min(regra.max, Math.max(regra.min, Math.round(v * 100) / 100));
    } else if (regra.t === 'b') {
      v = !!v;
    } else if (regra.t === 'd') {
      v = String(v);
      if (v !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) continue;
    } else if (regra.t === 'm') {
      v = String(v);
      if (v !== '' && !/^\d{2}-\d{2}$/.test(v)) continue;
    } else if (regra.t === 'l') {
      if (!Array.isArray(v)) continue;
      v = v.slice(0, regra.max);
    }
    saida[k] = v;
  }
  for (const [k, regra] of Object.entries(campos)) {
    if (regra.req && (saida[k] === undefined || saida[k] === '')) {
      throw new Error('Campo obrigatório vazio: ' + k);
    }
  }
  return saida;
}

// Limpa um registro antes de gravar: só campos permitidos, com tipo e tamanho certos.
export function limpar(colecao, dados) {
  const campos = SCHEMA[colecao];
  if (!campos) throw new Error('Coleção desconhecida: ' + colecao);
  return limparCom(campos, dados);
}
export function limparVitrine(dados) {
  return limparCom(SCHEMA_VITRINE, dados);
}
export function limparPedidoPublico(dados) {
  const so = {};
  for (const k of CAMPOS_PEDIDO_PUBLICO) if (k in dados) so[k] = dados[k];
  return limparCom(SCHEMA.pedidos, so);
}
