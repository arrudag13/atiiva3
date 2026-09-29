import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Configure Google Auth Provider
const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/userinfo.email');
googleProvider.addScope('https://www.googleapis.com/auth/userinfo.profile');
googleProvider.addScope('openid');
googleProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Cache the access token in memory (never localStorage)
let cachedGoogleAccessToken: string | null = null;

export function getCachedGoogleAccessToken(): string | null {
  return cachedGoogleAccessToken;
}

export interface AuthenticGoogleUser {
  email: string;
  displayName: string | null;
  photoURL: string | null;
  uid: string;
  idToken?: string;
  accessToken?: string;
}

/**
 * Autentica o usuário exclusivamente através de uma conta Google verdadeira e legítima
 * utilizando o fluxo oficial do Google Sign-In via Firebase Auth.
 */
export async function authenticateWithRealGoogle(): Promise<AuthenticGoogleUser> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const user: FirebaseUser = result.user;

    if (!user.email) {
      throw new Error(
        'A conta Google autenticada não possui um endereço de e-mail verificado. Por favor, utilize uma conta Google válida.'
      );
    }

    const idToken = await user.getIdToken();
    if (credential?.accessToken) {
      cachedGoogleAccessToken = credential.accessToken;
    }

    return {
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      photoURL: user.photoURL,
      uid: user.uid,
      idToken,
      accessToken: credential?.accessToken,
    };
  } catch (error: any) {
    if (error.code === 'auth/popup-closed-by-user') {
      throw new Error(
        'Autenticação cancelada: A janela de login do Google foi fechada antes da confirmação da conta.'
      );
    }
    if (error.code === 'auth/popup-blocked') {
      throw new Error(
        'A janela de login do Google foi bloqueada pelo navegador. Permita pop-ups para este site e tente novamente.'
      );
    }
    if (error.code === 'auth/cancelled-popup-request') {
      throw new Error(
        'Solicitação de login interrompida. Por favor, tente novamente.'
      );
    }
    if (error.code === 'auth/network-request-failed') {
      throw new Error(
        'Falha de rede ao conectar aos servidores do Google. Verifique sua conexão à internet.'
      );
    }
    throw new Error(
      error.message ||
        'Não foi possível autenticar com a conta Google. Certifique-se de usar uma conta Google autêntica e ativa.'
    );
  }
}

/**
 * Encerra a sessão Firebase ativa
 */
export async function firebaseSignOut(): Promise<void> {
  try {
    await signOut(auth);
    cachedGoogleAccessToken = null;
  } catch (err) {
    console.error('Erro ao deslogar do Firebase:', err);
  }
}
