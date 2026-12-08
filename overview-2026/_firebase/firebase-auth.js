// Demonstração: login simulado. A pessoa já entra conectada, com uma conta fictícia.
const USUARIO = { uid: 'demonstracao', email: 'demonstracao@exemplo.com', emailVerified: true, displayName: 'Demonstração' };
const auth = { currentUser: USUARIO };
const ouvintes = new Set();
function avisar() { for (const f of ouvintes) setTimeout(() => f(auth.currentUser), 0); }
export function getAuth() { return auth; }
export function onAuthStateChanged(a, f) { ouvintes.add(f); setTimeout(() => f(auth.currentUser), 0); return () => ouvintes.delete(f); }
export async function signInWithEmailAndPassword() { auth.currentUser = USUARIO; avisar(); return { user: USUARIO }; }
export async function createUserWithEmailAndPassword() { auth.currentUser = USUARIO; avisar(); return { user: USUARIO }; }
export async function signOut() { auth.currentUser = null; avisar(); }
export async function setPersistence() {}
export const browserLocalPersistence = 'local';
export const browserSessionPersistence = 'session';
export const inMemoryPersistence = 'memoria';
export async function sendPasswordResetEmail() {}
export async function sendEmailVerification() {}
export async function updatePassword() {}
export async function updateProfile() {}
export const EmailAuthProvider = { credential: (email, senha) => ({ email, senha }) };
export async function reauthenticateWithCredential() {}
export async function deleteUser() { auth.currentUser = null; avisar(); }
