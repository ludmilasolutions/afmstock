import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User,
  Auth,
} from 'firebase/auth';
import { doc, getDoc, Firestore } from 'firebase/firestore';
import { auth, db } from './firebase/config';
import { UserProfile, normalizeUserRole } from '@/types/user';

export function onAuthUserChange(
  callback: (user: User | null) => void,
  authInstance: Auth = auth
) {
  return onAuthStateChanged(authInstance, callback);
}

export async function loginWithEmail(
  email: string,
  pass: string,
  authInstance: Auth = auth
): Promise<User> {
  const cred = await signInWithEmailAndPassword(authInstance, email, pass);
  return cred.user;
}

export async function requestPasswordReset(
  email: string,
  authInstance: Auth = auth
): Promise<void> {
  await sendPasswordResetEmail(authInstance, email.trim());
}

export async function logoutUser(authInstance: Auth = auth): Promise<void> {
  await firebaseSignOut(authInstance);
}

/**
 * Lee el perfil de autorización en `usuarios/{uid}`.
 * Devuelve null si el documento no existe (cuenta no autorizada o en transición).
 */
export async function fetchUserProfile(
  uid: string,
  firestoreInstance: Firestore = db
): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(firestoreInstance, 'usuarios', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid,
      email: String(data.email || ''),
      nombre: data.nombre ? String(data.nombre) : undefined,
      rol: normalizeUserRole(data.rol),
      activo: data.activo !== false,
      sucursal: data.sucursal ? String(data.sucursal) : undefined,
    };
  } catch (err) {
    console.warn('No se pudo leer perfil de usuario en Firestore:', err);
    return null;
  }
}
