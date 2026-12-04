import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { Lock, Mail, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import MacarenaSanta from './MacarenaSanta';

function mapAuthError(err) {
  switch (err?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Double-check your credentials or try Google Sign-In.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

export function EmailVerificationGate({ user, onVerified }) {
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleCheckVerified() {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await reload(user);
      if (auth.currentUser?.emailVerified) {
        onVerified();
      } else {
        setErrorMsg('Still waiting on verification. Click the link in your email inbox, then press this button again.');
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await sendEmailVerification(user, { url: window.location.origin });
      setStatusMsg(`Verification link sent to ${user.email}. Check your inbox.`);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="card">
        <div className="card-header">
          <div>
            <h1 className="card-title">
              <Mail size={22} aria-hidden="true" /> Verify your email
            </h1>
            <p className="card-subtitle">
              Signed in as <strong>{user.email}</strong>
            </p>
          </div>
        </div>

        <p style={{ lineHeight: 1.6, marginTop: 0 }}>
          Verify your email address via the link we sent, or sign out and use Google Sign-In
          instead.
        </p>

        {errorMsg && (
          <div className="alert alert-error" role="alert">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="alert alert-success" aria-live="polite">
            {statusMsg}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button className="btn btn-primary" onClick={handleCheckVerified} disabled={busy}>
            <RefreshCw size={16} /> I clicked the link — Continue
          </button>
          <button className="btn btn-secondary" onClick={handleResend} disabled={busy}>
            <Mail size={16} /> Resend verification email
          </button>
          <button className="btn btn-ghost" onClick={() => signOut(auth)} disabled={busy}>
            Sign out &amp; use Google Sign-In
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AuthCard() {
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleGoogle() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim(), { url: window.location.origin });
        setNotice('Password reset email sent! Check your inbox.');
      } else if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await sendEmailVerification(cred.user, { url: window.location.origin });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="card">
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <MacarenaSanta size={118} label="Santa Claus dancing the Macarena" />
          <h1 className="card-title" style={{ justifyContent: 'center', fontSize: '1.65rem' }}>
            Family Secret Santa
          </h1>
          <p className="card-subtitle">
            Private family gift exchange — matches stay hidden inside the app so only you unwrap yours.
          </p>
        </div>

        <div className="alert alert-info" style={{ marginBottom: 16 }}>
          <Smartphone size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>
            <strong>Family members:</strong> Open the personal invite link texted to you to join
            with a quick Secret PIN — no email or password needed!
          </span>
        </div>

        <div className="privacy-banner" style={{ marginBottom: 18 }}>
          <ShieldCheck size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>
            <strong>Organizer / Returning Google users:</strong> Sign in with Google below.
          </span>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="alert alert-success" aria-live="polite">
            {notice}
          </div>
        )}

        <button
          type="button"
          className="btn btn-festive"
          style={{ width: '100%' }}
          onClick={handleGoogle}
          disabled={busy}
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
          </svg>
          Continue with Google
        </button>

        {!showEmailForm ? (
          <div style={{ textAlign: 'center', marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowEmailForm(true)}
            >
              Or sign in with email &amp; password
            </button>
          </div>
        ) : (
          <>
            <div className="divider">email &amp; password</div>
            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {mode !== 'reset' && (
                <div className="field">
                  <label htmlFor="auth-password">Password</label>
                  <input
                    id="auth-password"
                    className="input"
                    type="password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                </div>
              )}

              <button className="btn btn-primary" style={{ width: '100%' }} type="submit" disabled={busy}>
                <Lock size={16} />
                {mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Reset Email'}
              </button>
            </form>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: 14,
                fontSize: '0.86rem',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              {mode === 'signin' ? (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setMode('signup')}
                  >
                    Create account
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setMode('reset')}
                  >
                    Forgot password?
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setMode('signin')}
                >
                  Back to Sign In
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
