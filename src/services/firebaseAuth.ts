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

// Configure Google Auth Provider (login básico padrão: email e profile apenas)
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Cache em memória apenas para o token autorizado sob demanda para Google Sheets/Drive (nunca localStorage)
let cachedGoogleSheetsAccessToken: string | null = null;

export function getCachedGoogleAccessToken(): string | null {
  return cachedGoogleSheetsAccessToken;
}

export function clearCachedGoogleAccessToken(): void {
  cachedGoogleSheetsAccessToken = null;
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
 * utilizando o fluxo oficial do Google Sign-In via Firebase Auth (apenas escopos básicos de login).
 */
export async function authenticateWithRealGoogle(): Promise<AuthenticGoogleUser> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user: FirebaseUser = result.user;

    if (!user.email) {
      throw new Error(
        'A conta Google autenticada não possui um endereço de e-mail verificado. Por favor, utilize uma conta Google válida.'
      );
    }

    const idToken = await user.getIdToken();
    // Limpa eventual token de Sheets anterior ao trocar/renovar login básico
    cachedGoogleSheetsAccessToken = null;

    return {
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      photoURL: user.photoURL,
      uid: user.uid,
      idToken,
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
 * Autorização incremental sob demanda para exportação no Google Sheets.
 * Solicita escopos de Google Sheets / Drive apenas quando o usuário clica explicitamente para exportar.
 */
export async function requestGoogleSheetsAccessToken(loginHint?: string): Promise<string> {
  const sheetsProvider = new GoogleAuthProvider();
  sheetsProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
  sheetsProvider.addScope('https://www.googleapis.com/auth/drive.file');

  const customParams: Record<string, string> = {
    prompt: 'consent',
    include_granted_scopes: 'true',
  };
  const hintEmail = loginHint || auth.currentUser?.email;
  if (hintEmail) {
    customParams.login_hint = hintEmail;
  }
  sheetsProvider.setCustomParameters(customParams);

  try {
    const result = await signInWithPopup(auth, sheetsProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken;

    if (!accessToken) {
      throw new Error(
        'Não foi possível obter a autorização do Google Sheets. Tente novamente e conceda a permissão solicitada.'
      );
    }

    cachedGoogleSheetsAccessToken = accessToken;
    return accessToken;
  } catch (error: any) {
    if (error.code === 'auth/popup-closed-by-user') {
      throw new Error(
        'Autorização cancelada: A janela de permissão do Google Sheets foi fechada antes da confirmação.'
      );
    }
    if (error.code === 'auth/popup-blocked') {
      throw new Error(
        'A janela de autorização do Google Sheets foi bloqueada pelo navegador. Permita pop-ups para este site e tente novamente.'
      );
    }
    if (error.code === 'auth/cancelled-popup-request') {
      throw new Error(
        'Solicitação de autorização do Google Sheets interrompida. Por favor, tente novamente.'
      );
    }
    if (error.code === 'auth/network-request-failed') {
      throw new Error(
        'Falha de rede ao conectar aos servidores do Google. Verifique sua conexão à internet.'
      );
    }
    throw new Error(
      error.message ||
        'Não foi possível autorizar o acesso ao Google Sheets. Tente novamente.'
    );
  }
}

/**
 * Encerra a sessão Firebase ativa
 */
export async function firebaseSignOut(): Promise<void> {
  try {
    await signOut(auth);
    cachedGoogleSheetsAccessToken = null;
  } catch (err) {
    console.error('Erro ao deslogar do Firebase:', err);
  }
}
