import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from './firebase.ts';

export const GOOGLE_FORMS_SCOPES = [
  'https://www.googleapis.com/auth/forms.body',
];

const formsProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_FORMS_SCOPES) {
  formsProvider.addScope(scope);
}
formsProvider.setCustomParameters({
  prompt: 'select_account',
});

const basicGoogleProvider = new GoogleAuthProvider();
basicGoogleProvider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface GoogleSessionInfo {
  user: User;
  accessToken: string | null;
}

export function initGoogleAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthMissingToken?: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthMissingToken?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthMissingToken?.(null);
    }
  });
}

export function onFirebaseAuthChange(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function googleAccountSignIn(): Promise<User> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, basicGoogleProvider);
    return result.user;
  } finally {
    isSigningIn = false;
  }
}

export async function googleFormsSignIn(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, formsProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Accesso effettuato, ma Google non ha restituito il token di autorizzazione per Google Moduli. Riprova concedendo i permessi richiesti.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
}

export function getCurrentGoogleUser(): User | null {
  return auth.currentUser;
}

export async function googleFormsLogout(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}
