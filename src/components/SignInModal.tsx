import { HardDrive, Mail, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface SignInModalProps {
  open: boolean;
  isSigningIn: boolean;
  authError: string | null;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onAppleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<void>;
  onContinueOnDevice: () => void;
}

export function SignInModal({
  open,
  isSigningIn,
  authError,
  onClose,
  onGoogleSignIn,
  onAppleSignIn,
  onEmailSignIn,
  onEmailRegister,
  onContinueOnDevice,
}: SignInModalProps) {
  const [mode, setMode] = useState<'options' | 'email-signin' | 'email-signup'>(
    'options'
  );
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (!open) return null;

  const handleEmailSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (mode === 'email-signup') {
      void onEmailRegister(email, password, displayName);
    } else {
      void onEmailSignIn(email, password);
    }
  };

  const inputClass =
    'w-full min-h-[40px] px-3 py-2 text-sm bg-white dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#0F3D34] dark:text-[#F2F4F1] placeholder:text-zinc-400 focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399] transition-colors';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-[2px]"
      onClick={() => {
        if (!isSigningIn) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="signin-modal-title"
              className="font-serif text-xl font-medium tracking-[-0.02em] text-[#0F3D34] dark:text-[#F2F4F1]"
            >
              Sign in to settled<span className="text-zinc-400">.</span>
            </h2>
            <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
              Sync saved invoices, reusable bank profiles, and automated Gmail sending across devices.
            </p>
          </div>
          <button
            type="button"
            disabled={isSigningIn}
            onClick={onClose}
            aria-label="Close sign in options"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {authError && (
          <div
            role="alert"
            className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-200 leading-relaxed"
          >
            {authError}
          </div>
        )}

        {mode === 'options' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void onGoogleSignIn()}
              className="w-full min-h-[42px] px-4 py-2 rounded-md border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1] text-[13px] font-medium flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-50"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{isSigningIn ? 'Connecting...' : 'Continue with Google (includes free Gmail auto-send)'}</span>
            </button>

            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void onAppleSignIn()}
              className="w-full min-h-[42px] px-4 py-2 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] text-[13px] font-medium flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
              </svg>
              <span>Continue with Apple</span>
            </button>

            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => setMode('email-signin')}
              className="w-full min-h-[42px] px-4 py-2 rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-[#EBE7DC]/60 dark:bg-[#15221E]/60 hover:bg-[#EBE7DC] dark:hover:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1] text-[13px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              <span>Use email &amp; password</span>
            </button>

            <div className="pt-3 mt-3 border-t border-[#DDD9CC] dark:border-[#20302A] space-y-2">
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onContinueOnDevice}
                className="w-full min-h-[38px] px-4 py-2 rounded-md border border-dashed border-[#C9C4B4] dark:border-[#2B4038] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Continue on this device only (no account)</span>
              </button>
              <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
                Your bank details stay strictly isolated per account or solely inside this browser when using device-only mode.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {mode === 'email-signup' && (
              <div>
                <label htmlFor="signin-display-name" className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                  Your Name or Studio
                </label>
                <input
                  id="signin-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Maya Lin"
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <label htmlFor="signin-email" className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                Email Address
              </label>
              <input
                id="signin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@studio.com"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="signin-password" className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                Password
              </label>
              <input
                id="signin-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={isSigningIn}
              className="w-full min-h-[42px] px-4 py-2 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] text-[13px] font-medium cursor-pointer disabled:opacity-50"
            >
              {isSigningIn
                ? 'Please wait...'
                : mode === 'email-signup'
                ? 'Create Account'
                : 'Sign In'}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() =>
                  setMode(mode === 'email-signin' ? 'email-signup' : 'email-signin')
                }
                className="text-[#0F3D34] dark:text-[#F2F4F1] underline underline-offset-2 cursor-pointer"
              >
                {mode === 'email-signin'
                  ? 'Create an account'
                  : 'Already have an account?'}
              </button>
              <button
                type="button"
                onClick={() => setMode('options')}
                className="text-[#5C6761] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                All options
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
