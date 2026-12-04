import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { appleProvider, auth, googleProvider } from '../lib/firebase';
import { upsertUserAccount } from '../lib/firestoreVault';

// Strictly memory-only Google Workspace access token (never stored in localStorage/sessionStorage)
let inMemoryWorkspaceAccessToken: string | null = null;

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  hasWorkspaceToken: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signInWithApple: () => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  registerWithEmail: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{ user: User | null; verificationSent: boolean }>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshAuthUser: () => Promise<User | null>;
  requestWorkspaceAccessToken: (options?: {
    forceRefresh?: boolean;
  }) => Promise<string | null>;
  clearWorkspaceAccessToken: () => void;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(err: unknown, providerLabel: string): string {
  const code = (err as { code?: string })?.code;
  const host =
    typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing login.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup was blocked by the browser. Please allow popups and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Sign-in is not yet authorized for "${host}". Add it under Firebase Authentication → Settings → Authorized domains, or continue on this device.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return `${providerLabel} sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method). You can use Google sign-in or save directly on this device right now.`;
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please double-check and try again.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a password with at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address (for example, name@icloud.com).';
  }
  if (code === 'auth/network-request-failed') {
    return `Network error while connecting to ${providerLabel} sign-in. Please check your connection and try again.`;
  }
  return err instanceof Error ? err.message : 'Unable to sign in right now.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [, setAuthRevision] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hasWorkspaceToken, setHasWorkspaceToken] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        inMemoryWorkspaceAccessToken = null;
        setHasWorkspaceToken(false);
        return;
      }
      if (nextUser.emailVerified) {
        try {
          await upsertUserAccount(nextUser);
        } catch (err) {
          console.error('Failed to upsert user account:', err);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const clearWorkspaceAccessToken = useCallback(() => {
    inMemoryWorkspaceAccessToken = null;
    setHasWorkspaceToken(false);
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      if (oauthCred?.accessToken) {
        inMemoryWorkspaceAccessToken = oauthCred.accessToken;
        setHasWorkspaceToken(true);
      }
      return cred.user;
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Google'));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const signInWithApple = async (): Promise<User | null> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, appleProvider);
      inMemoryWorkspaceAccessToken = null;
      setHasWorkspaceToken(false);
      return cred.user;
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Apple'));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const signInWithEmail = async (
    email: string,
    password: string
  ): Promise<User | null> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      inMemoryWorkspaceAccessToken = null;
      setHasWorkspaceToken(false);
      return cred.user;
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Email'));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const registerWithEmail = async (
    email: string,
    password: string,
    displayName?: string
  ): Promise<{ user: User | null; verificationSent: boolean }> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      if (displayName?.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      let verificationSent = false;
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
      inMemoryWorkspaceAccessToken = null;
      setHasWorkspaceToken(false);
      return { user: cred.user, verificationSent };
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Email'));
      return { user: null, verificationSent: false };
    } finally {
      setIsSigningIn(false);
    }
  };

  const resendVerificationEmail = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Email'));
      return false;
    }
  };

  const refreshAuthUser = async (): Promise<User | null> => {
    if (!auth.currentUser) return null;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setUser(refreshed);
    setAuthRevision((r) => r + 1);
    if (refreshed && refreshed.emailVerified) {
      try {
        await upsertUserAccount(refreshed);
      } catch {
        // handled downstream
      }
    }
    return refreshed;
  };

  const requestWorkspaceAccessToken = async (options?: {
    forceRefresh?: boolean;
  }): Promise<string | null> => {
    if (!options?.forceRefresh && inMemoryWorkspaceAccessToken) {
      return inMemoryWorkspaceAccessToken;
    }
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const token = oauthCred?.accessToken || null;
      if (token) {
        inMemoryWorkspaceAccessToken = token;
        setHasWorkspaceToken(true);
      }
      return token;
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Google Workspace'));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const signOutUser = async () => {
    inMemoryWorkspaceAccessToken = null;
    setHasWorkspaceToken(false);
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isSigningIn,
        authError,
        hasWorkspaceToken,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithApple,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        refreshAuthUser,
        requestWorkspaceAccessToken,
        clearWorkspaceAccessToken,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
