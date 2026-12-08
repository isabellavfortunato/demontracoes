// Demonstração: banco simulado só na memória desta página. Ao recarregar, tudo volta ao exemplo.
const banco = new Map();
const ouvintes = new Set();
function notificar() { for (const o of ouvintes) o(); }
function copia(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function idNovo() { return Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12); }
function juntar(base, partes) { return [base, ...partes].filter(Boolean).join('/'); }
export function getFirestore() { return { tipo: 'db' }; }
export function initializeFirestore() { return { tipo: 'db' }; }
export function persistentLocalCache() { return {}; }
export function persistentMultipleTabManager() { return {}; }
export async function enableIndexedDbPersistence() {}
export function doc(a, ...partes) {
  if (a && a.tipo === 'colecao' && !partes.length) { const id = idNovo(); return { tipo: 'doc', path: a.path + '/' + id, id }; }
  const path = juntar(a && a.path ? a.path : '', partes);
  return { tipo: 'doc', path, id: path.split('/').pop() };
}
export function collection(a, ...partes) { const path = juntar(a && a.path ? a.path : '', partes); return { tipo: 'colecao', path, id: path.split('/').pop() }; }
export function where(campo, op, valor) { return { tipo: 'where', campo, op, valor }; }
export function orderBy(campo, dir) { return { tipo: 'orderBy', campo, dir: dir || 'asc' }; }
export function limit(n) { return { tipo: 'limit', n }; }
export function query(c, ...partes) { return { tipo: 'consulta', path: c.path, partes: [...(c.partes || []), ...partes] }; }
function pegar(d, campo) { return campo.split('.').reduce((o, k) => (o == null ? undefined : o[k]), d); }
function passa(d, f) {
  const v = pegar(d, f.campo);
  switch (f.op) {
    case '==': return v === f.valor;
    case '!=': return v !== f.valor;
    case '>=': return v >= f.valor;
    case '>': return v > f.valor;
    case '<=': return v <= f.valor;
    case '<': return v < f.valor;
    case 'in': return (f.valor || []).includes(v);
    case 'array-contains': return Array.isArray(v) && v.includes(f.valor);
    default: return true;
  }
}
function filhos(path, partes) {
  const n = path.split('/').length + 1;
  let r = [];
  for (const [p, d] of banco) if (p.startsWith(path + '/') && p.split('/').length === n) r.push([p, d]);
  for (const f of (partes || []).filter((x) => x.tipo === 'where')) r = r.filter(([, d]) => passa(d, f));
  for (const o of (partes || []).filter((x) => x.tipo === 'orderBy').reverse()) {
    r.sort((a, b) => { const x = pegar(a[1], o.campo), y = pegar(b[1], o.campo); const c = x < y ? -1 : x > y ? 1 : 0; return o.dir === 'desc' ? -c : c; });
  }
  const l = (partes || []).find((x) => x.tipo === 'limit');
  if (l) r = r.slice(0, l.n);
  return r;
}
function snapDoc(path, d) { const id = path.split('/').pop(); return { id, ref: { tipo: 'doc', path, id }, exists: () => d !== undefined, data: () => copia(d), get: (c) => copia(pegar(d || {}, c)) }; }
function snapCol(lista) { const docs = lista.map(([p, d]) => snapDoc(p, d)); return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f), docChanges: () => docs.map((doc) => ({ type: 'added', doc })) }; }
export async function getDoc(ref) { return snapDoc(ref.path, banco.get(ref.path)); }
export async function getDocs(q) { return snapCol(filhos(q.path, q.partes)); }
export async function getCountFromServer(q) { const n = filhos(q.path, q.partes).length; return { data: () => ({ count: n }) }; }
const SENTINELA = '__sentinela_demo';
export function serverTimestamp() { return { [SENTINELA]: 'agora' }; }
export function deleteField() { return { [SENTINELA]: 'apagar' }; }
export function increment(n) { return { [SENTINELA]: 'somar', n }; }
export function arrayUnion(...v) { return { [SENTINELA]: 'unir', v }; }
export function arrayRemove(...v) { return { [SENTINELA]: 'tirar', v }; }
export const Timestamp = {
  now: () => criarTs(Date.now()),
  fromDate: (d) => criarTs(d.getTime()),
  fromMillis: (ms) => criarTs(ms)
};
function criarTs(ms) { return { seconds: Math.floor(ms / 1000), nanoseconds: 0, toDate: () => new Date(ms), toMillis: () => ms }; }
function resolver(antigo, novo) {
  const saida = { ...(antigo || {}) };
  for (const [k, v] of Object.entries(novo)) {
    if (v && typeof v === 'object' && v[SENTINELA]) {
      const s = v[SENTINELA];
      if (s === 'agora') saida[k] = new Date().toISOString();
      else if (s === 'apagar') delete saida[k];
      else if (s === 'somar') saida[k] = (Number(saida[k]) || 0) + v.n;
      else if (s === 'unir') saida[k] = [...new Set([...(saida[k] || []), ...v.v])];
      else if (s === 'tirar') saida[k] = (saida[k] || []).filter((x) => !v.v.includes(x));
    } else if (v && typeof v.toDate === 'function') saida[k] = v.toDate().toISOString();
    else saida[k] = copia(v);
  }
  return saida;
}
function aplicar(ops) {
  for (const op of ops) {
    if (op.t === 'set') banco.set(op.ref.path, resolver(op.merge ? banco.get(op.ref.path) : {}, op.d));
    else if (op.t === 'del') banco.delete(op.ref.path);
    else if (op.t === 'upd') banco.set(op.ref.path, resolver(banco.get(op.ref.path), op.d));
  }
  setTimeout(notificar, 0);
}
export async function setDoc(ref, d, opc) { aplicar([{ t: 'set', ref, d, merge: !!(opc && opc.merge) }]); }
export async function addDoc(col, d) { const ref = doc(col); aplicar([{ t: 'set', ref, d }]); return ref; }
export async function updateDoc(ref, d) { aplicar([{ t: 'upd', ref, d }]); }
export async function deleteDoc(ref) { aplicar([{ t: 'del', ref }]); }
export function writeBatch() {
  const ops = [];
  const lote = {
    set: (ref, d, opc) => { ops.push({ t: 'set', ref, d, merge: !!(opc && opc.merge) }); return lote; },
    update: (ref, d) => { ops.push({ t: 'upd', ref, d }); return lote; },
    delete: (ref) => { ops.push({ t: 'del', ref }); return lote; },
    commit: async () => aplicar(ops)
  };
  return lote;
}
export async function runTransaction(db, f) {
  const ops = [];
  const tx = {
    get: async (ref) => snapDoc(ref.path, banco.get(ref.path)),
    set: (ref, d, opc) => { ops.push({ t: 'set', ref, d, merge: !!(opc && opc.merge) }); return tx; },
    update: (ref, d) => { ops.push({ t: 'upd', ref, d }); return tx; },
    delete: (ref) => { ops.push({ t: 'del', ref }); return tx; }
  };
  const r = await f(tx); aplicar(ops); return r;
}
export function onSnapshot(alvo, cb) {
  const f = () => {
    if (alvo.tipo === 'doc') cb(snapDoc(alvo.path, banco.get(alvo.path)));
    else cb(snapCol(filhos(alvo.path, alvo.partes)));
  };
  ouvintes.add(f); setTimeout(f, 0);
  return () => ouvintes.delete(f);
}
// Usado pelos dados de exemplo da demonstração: grava direto no banco, antes de o sistema abrir.
export function __semear(lista) { for (const [path, d] of lista) banco.set(path, copia(d)); setTimeout(notificar, 0); }
