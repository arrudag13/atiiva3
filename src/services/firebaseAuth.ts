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

// Configure Google Auth Provider (apenas escopos básicos de login: email e profile — sem Drive/Sheets)
const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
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
  idToken: string;
  accessToken?: string;
}

interface CodedAuthError extends Error {
  code?: string;
  originalMessage?: string;
}

function createCodedAuthError(message: string, code?: string, originalMessage?: string): CodedAuthError {
  const err = new Error(message) as CodedAuthError;
  if (code) err.code = code;
  if (originalMessage) err.originalMessage = originalMessage;
  return err;
}

/**
 * Autentica o usuário exclusivamente através de uma conta Google verdadeira e legítima
 * utilizando o fluxo oficial do Google Sign-In via Firebase Auth (apenas escopos básicos de login).
 */
export async function authenticateWithRealGoogle(): Promise<AuthenticGoogleUser> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user: FirebaseUser = result.user;
    const resolvedEmail =
      user.email ||
      user.providerData?.find((profile) => Boolean(profile?.email))?.email ||
      '';

    if (!resolvedEmail) {
      throw createCodedAuthError(
        'A conta Google autenticada não retornou um endereço de e-mail verificado. Por favor, utilize uma conta Google válida.',
        'auth/missing-email'
      );
    }

    const idToken = await user.getIdToken(true);
    if (!idToken) {
      throw createCodedAuthError(
        'Não foi possível obter o token de verificação (idToken) da conta Google. Tente fazer login novamente.',
        'auth/missing-id-token'
      );
    }

    // Limpa eventual token de Sheets anterior ao trocar/renovar login básico
    cachedGoogleSheetsAccessToken = null;

    return {
      email: resolvedEmail,
      displayName: user.displayName || resolvedEmail.split('@')[0],
      photoURL: user.photoURL,
      uid: user.uid,
      idToken,
    };
  } catch (error: any) {
    const code = typeof error?.code === 'string' ? error.code : undefined;
    const rawMessage = typeof error?.message === 'string' ? error.message : String(error || '');

    console.error('[FirebaseAuth/Google] Erro na autenticação Google:', {
      code,
      message: rawMessage,
      customData: error?.customData,
      hostname: typeof window !== 'undefined' ? window.location.hostname : undefined,
      error,
    });

    if (code === 'auth/missing-email' || code === 'auth/missing-id-token') {
      throw error;
    }
    if (code === 'auth/popup-closed-by-user') {
      throw createCodedAuthError(
        'Autenticação cancelada: a janela de login do Google foi fechada antes da confirmação da conta.',
        code,
        rawMessage
      );
    }
    if (code === 'auth/popup-blocked') {
      throw createCodedAuthError(
        'A janela de login do Google foi bloqueada pelo navegador. Permita pop-ups para este site e tente novamente.',
        code,
        rawMessage
      );
    }
    if (code === 'auth/cancelled-popup-request') {
      throw createCodedAuthError(
        'Solicitação de login interrompida por outra janela aberta. Aguarde um instante e tente novamente.',
        code,
        rawMessage
      );
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'domínio atual';
      throw createCodedAuthError(
        `Domínio não autorizado no Firebase Authentication (${host}). Adicione este domínio na lista de domínios autorizados do projeto Firebase.`,
        code,
        rawMessage
      );
    }
    if (code === 'auth/operation-not-allowed') {
      throw createCodedAuthError(
        'O provedor de login Google não está habilitado no Firebase Authentication deste projeto.',
        code,
        rawMessage
      );
    }
    if (code === 'auth/network-request-failed') {
      throw createCodedAuthError(
        'Falha de rede ao conectar aos servidores do Google/Firebase. Verifique sua conexão à internet e tente novamente.',
        code,
        rawMessage
      );
    }
    if (code === 'auth/user-disabled') {
      throw createCodedAuthError(
        'Esta conta Google está desativada no Firebase Authentication.',
        code,
        rawMessage
      );
    }
    if (code === 'auth/internal-error') {
      throw createCodedAuthError(
        'Erro interno do Firebase ao concluir o pop-up do Google (verifique se cookies de terceiros ou bloqueadores não estão impedindo o login).',
        code,
        rawMessage
      );
    }
    throw createCodedAuthError(
      rawMessage
        ? `Falha na autenticação com o Google${code ? ` (${code})` : ''}: ${rawMessage}`
        : `Não foi possível autenticar com a conta Google${code ? ` (${code})` : ''}. Tente novamente.`,
      code || 'auth/google-unknown',
      rawMessage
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
