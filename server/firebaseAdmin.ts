import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

let cachedApp: App | null = null;
let initAttempted = false;
let initError: string | null = null;

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as Record<string, any>;
      const projectId = String(parsed.project_id || parsed.projectId || '').trim();
      const clientEmail = String(parsed.client_email || parsed.clientEmail || '').trim();
      const privateKey = String(parsed.private_key || parsed.privateKey || '')
        .replace(/\\n/g, '\n')
        .trim();

      if (!projectId || !clientEmail || !privateKey) {
        initError =
          'FIREBASE_SERVICE_ACCOUNT_JSON incompleto: project_id, client_email e private_key são obrigatórios.';
        return null;
      }

      return {
        projectId,
        clientEmail,
        privateKey,
      };
    } catch (err: any) {
      initError = `FIREBASE_SERVICE_ACCOUNT_JSON inválido: ${err?.message || 'erro de parsing JSON'}`;
      return null;
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (projectId || clientEmail || rawPrivateKey) {
    if (!projectId || !clientEmail || !rawPrivateKey) {
      initError =
        'Configuração Firebase Admin incompleta: defina FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY.';
      return null;
    }

    return {
      projectId,
      clientEmail,
      privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
    };
  }

  return null;
}

export function getFirebaseAdminApp(): App | null {
  if (cachedApp) return cachedApp;

  const existingApps = getApps();
  if (existingApps.length > 0) {
    cachedApp = existingApps[0];
    return cachedApp;
  }

  if (initAttempted) {
    return null;
  }
  initAttempted = true;

  const serviceAccount = parseServiceAccountFromEnv();
  if (!serviceAccount) {
    if (!initError) {
      initError =
        'Credenciais do Firebase Admin não configuradas (defina FIREBASE_SERVICE_ACCOUNT_JSON ou FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY).';
    }
    return null;
  }

  try {
    cachedApp = initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId,
    });
    initError = null;
    return cachedApp;
  } catch (err: any) {
    initError = `Falha ao inicializar Firebase Admin SDK: ${err?.message || String(err)}`;
    return null;
  }
}

export function getFirebaseAdminInitError(): string | null {
  return initError;
}

export function getFirebaseAdminProjectId(): string | null {
  const app = getFirebaseAdminApp();
  return app?.options?.projectId ? String(app.options.projectId) : null;
}

/**
 * Valida criptograficamente um Firebase ID Token enviado pelo cliente.
 * Lança erro caso o SDK não esteja configurado ou o token seja inválido/expirado.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const cleanToken = String(idToken || '').trim();
  if (!cleanToken) {
    const err = new Error('ID Token ausente.') as Error & { code?: string };
    err.code = 'TOKEN_MISSING';
    throw err;
  }

  const app = getFirebaseAdminApp();
  if (!app) {
    const err = new Error(
      initError || 'Firebase Admin não configurado no servidor para validar tokens Google.'
    ) as Error & { code?: string };
    err.code = 'FIREBASE_ADMIN_NOT_CONFIGURED';
    throw err;
  }

  return getAuth(app).verifyIdToken(cleanToken, true);
}
