import { FirebaseApp, getApps, initializeApp } from "firebase/app";
import {
  Auth,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";

export const ADMIN_EMAIL = "nicktrieu@gmail.com";

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? "",
};

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

function getFirebaseAuthInstance(): Auth | null {
  if (!isFirebaseConfigured()) return null;
  if (cachedAuth) return cachedAuth;
  try {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    cachedAuth = getAuth(cachedApp);
    return cachedAuth;
  } catch {
    return null;
  }
}

function toAuthUser(user: User | null): AuthUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

/**
 * Only the designated owner account may view the Admin & CRM Dashboard.
 */
export function isAdminUser(user: AuthUser | null): boolean {
  return Boolean(
    user?.email && user.email.trim().toLowerCase() === ADMIN_EMAIL
  );
}

export function subscribeToAuthState(
  callback: (user: AuthUser | null) => void
): () => void {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    callback(toAuthUser(user));
  });
}

export async function signInWithGoogle(): Promise<AuthUser> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error(
      "Firebase is not configured yet. Add EXPO_PUBLIC_FIREBASE_* env vars to enable login."
    );
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  return toAuthUser(cred.user)!;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<AuthUser> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error(
      "Firebase is not configured yet. Add EXPO_PUBLIC_FIREBASE_* env vars to enable login."
    );
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return toAuthUser(cred.user)!;
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<AuthUser> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error(
      "Firebase is not configured yet. Add EXPO_PUBLIC_FIREBASE_* env vars to enable login."
    );
  }
  const cred = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  return toAuthUser(cred.user)!;
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuthInstance();
  if (!auth) return;
  await signOut(auth);
}

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/popup-closed-by-user":
      return "Sign-in window was closed before completing.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.";
    default:
      return err instanceof Error ? err.message : "Unable to sign in right now.";
  }
}
