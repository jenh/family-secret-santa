import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Gift, KeyRound, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { auth, db, googleProvider } from '../firebase';
import MacarenaSanta from './MacarenaSanta';

function buildPinCredentials(inviteToken, pin) {
  return {
    email: `${inviteToken}@pin.secretsanta.local`,
    password: `${pin.trim()}::${inviteToken}`,
  };
}

export default function InviteClaimCard({
  inviteToken,
  user,
  isAdmin,
  hasActiveSpot,
  claimedParticipantId,
  onClaimed,
  onDismissInvite,
}) {
  const [invite, setInvite] = useState(undefined); // undefined = loading, null = not found
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Automatically start an anonymous session when arriving via an invite link so we can inspect it
  useEffect(() => {
    if (user !== null || !inviteToken) return;
    signInAnonymously(auth).catch((err) => {
      setError(err?.message || 'Could not initialize invite session.');
    });
  }, [user, inviteToken]);

  useEffect(() => {
    if (!user || !inviteToken) return;
    let active = true;
    setInvite(undefined);
    setError('');
    getDoc(doc(db, 'invites', inviteToken))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setInvite(null);
          return;
        }
        const data = snap.data();
        if (data.claimedUid === user.uid) {
          getDoc(doc(db, 'claims', user.uid))
            .then((claimSnap) => {
              if (!active) return;
              if (claimSnap.exists()) {
                onClaimed();
              } else {
                setInvite(data);
              }
            })
            .catch(() => {
              if (active) setInvite(data);
            });
          return;
        }
        setInvite(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Could not load your invite.');
        setInvite(null);
      });
    return () => {
      active = false;
    };
  }, [user, inviteToken, onClaimed]);

  async function commitClaim(uid, method) {
    const batch = writeBatch(db);
    if (invite.claimedUid !== uid) {
      batch.update(doc(db, 'invites', inviteToken), {
        claimedUid: uid,
        claimMethod: method,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'claims', uid), {
      participantId: invite.participantId,
      inviteToken,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  }

  async function handleClaimWithPin(e) {
    e.preventDefault();
    if (!user || !invite) return;
    if (pin.trim().length < 4) {
      setError('Please enter a PIN or secret word with at least 4 characters.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const { email, password } = buildPinCredentials(inviteToken, pin);
      let activeUser = user;
      if (user.email?.toLowerCase() === email.toLowerCase()) {
        activeUser = user;
      } else if (user.isAnonymous) {
        try {
          const linked = await linkWithCredential(
            user,
            EmailAuthProvider.credential(email, password)
          );
          activeUser = linked.user;
        } catch (linkErr) {
          if (linkErr?.code === 'auth/email-already-in-use') {
            const signedIn = await signInWithEmailAndPassword(auth, email, password);
            activeUser = signedIn.user;
          } else {
            throw linkErr;
          }
        }
      } else {
        try {
          const created = await createUserWithEmailAndPassword(auth, email, password);
          activeUser = created.user;
        } catch (createErr) {
          if (createErr?.code === 'auth/email-already-in-use') {
            const signedIn = await signInWithEmailAndPassword(auth, email, password);
            activeUser = signedIn.user;
          } else {
            throw createErr;
          }
        }
      }
      await activeUser.getIdToken(true);
      await commitClaim(activeUser.uid, 'pin');
      onClaimed();
    } catch (err) {
      if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password') {
        setError('This invite already had a different PIN set. Ask the organizer to click Reset PIN.');
      } else {
        setError(err?.message || 'Could not claim this invite. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimWithGoogle() {
    if (!invite) return;
    setBusy(true);
    setError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await commitClaim(cred.user.uid, 'google');
      onClaimed();
    } catch (err) {
      setError(err?.message || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockWithPin(e) {
    e.preventDefault();
    if (!invite) return;
    if (!pin.trim()) return;

    setBusy(true);
    setError('');
    try {
      const { email, password } = buildPinCredentials(inviteToken, pin);
      let cred;
      try {
        cred = await signInWithEmailAndPassword(auth, email, password);
      } catch (primaryErr) {
        // Fallback for invites claimed before switching from participantId to inviteToken email
        if (
          primaryErr?.code === 'auth/invalid-credential' ||
          primaryErr?.code === 'auth/user-not-found'
        ) {
          cred = await signInWithEmailAndPassword(
            auth,
            `${invite.participantId}@pin.secretsanta.local`,
            password
          );
        } else {
          throw primaryErr;
        }
      }
      await cred.user.getIdToken(true);
      onClaimed();
    } catch (err) {
      if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password') {
        setError('That PIN did not match. Try again, or ask the organizer to click Reset PIN and send you a fresh link.');
      } else {
        setError(err?.message || 'Could not unlock your spot.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockWithGoogle() {
    setBusy(true);
    setError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.uid === invite.claimedUid) {
        onClaimed();
      } else {
        setError('That Google account does not match the one used to claim this spot.');
      }
    } catch (err) {
      setError(err?.message || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  if (!user || invite === undefined) {
    return (
      <div className="auth-wrap">
        <div className="card" style={{ textAlign: 'center' }} role="status">
          {error ? (
            <div className="alert alert-error" style={{ marginBottom: 0 }} role="alert">
              {error}
            </div>
          ) : (
            'Opening your Secret Santa invite...'
          )}
        </div>
      </div>
    );
  }

  if (!invite) {
    return (
      <div className="auth-wrap">
        <div className="card">
          <h1 className="card-title">Invite Link Not Found</h1>
          <p style={{ color: 'var(--muted)', lineHeight: 1.6 }}>
            {error ||
              'This invite link is invalid or was replaced by the organizer. Ask them to text you a fresh link!'}
          </p>
          <button type="button" className="btn btn-secondary" onClick={onDismissInvite}>
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  // Warn if already signed in as Admin or another participant in this same browser
  if (
    (isAdmin || (hasActiveSpot && claimedParticipantId !== invite.participantId)) &&
    invite.claimedUid !== user.uid
  ) {
    return (
      <div className="auth-wrap">
        <div className="card">
          <h1 className="card-title">
            <Smartphone size={20} aria-hidden="true" /> Already Signed In in This Browser
          </h1>
          <p style={{ color: 'var(--muted)', lineHeight: 1.6 }}>
            This browser is currently signed in{user.email ? ` as ${user.email}` : ' under another spot'}.
            To test or open <strong>{invite.name}</strong>’s invite link without signing out here,
            open it in an <strong>Incognito / Private window</strong> — or sign out below to switch.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={onDismissInvite}>
              Back to My Account
            </button>
            <button type="button" className="btn btn-danger" onClick={() => signOut(auth)}>
              Sign Out &amp; Open as {invite.name}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Returning on a new device / reopened Incognito window
  if (invite.claimedUid && invite.claimedUid !== user.uid) {
    return (
      <div className="auth-wrap">
        <div className="card">
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <MacarenaSanta size={104} label="Santa Claus dancing the Macarena" />
            <h1 className="card-title" style={{ justifyContent: 'center', fontSize: '1.5rem' }}>
              Welcome Back, {invite.name}!
            </h1>
            <p className="card-subtitle">
              {invite.claimMethod === 'pin'
                ? 'Enter the Secret PIN you created when you first joined to open your Secret Santa page.'
                : invite.claimMethod === 'google'
                  ? 'Sign in with the Google account you used to claim this spot.'
                  : 'This link was already claimed on another device without a PIN.'}
            </p>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          {invite.claimMethod === 'pin' ? (
            <form onSubmit={handleUnlockWithPin}>
              <div className="field">
                <label htmlFor="unlock-pin">Your Secret PIN / Passcode</label>
                <input
                  id="unlock-pin"
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your PIN"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  autoFocus
                  required
                />
              </div>
              <button type="submit" className="btn btn-festive" style={{ width: '100%' }} disabled={busy}>
                <KeyRound size={17} /> {busy ? 'Unlocking...' : 'Unlock My Secret Santa'}
              </button>
            </form>
          ) : invite.claimMethod === 'google' ? (
            <button
              type="button"
              className="btn btn-festive"
              style={{ width: '100%' }}
              onClick={handleUnlockWithGoogle}
              disabled={busy}
            >
              Continue with Google
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={onDismissInvite}>
              Go to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  // First-time claim!
  return (
    <div className="auth-wrap">
      <div className="card">
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <MacarenaSanta size={112} label="Santa Claus dancing the Macarena" />
          <h1 className="card-title" style={{ justifyContent: 'center', fontSize: '1.55rem' }}>
            Welcome, {invite.name}!
          </h1>
          <p className="card-subtitle">
            Create a quick Secret PIN so only you can view your match — and return anytime from
            this same invite link.
          </p>
        </div>

        <div className="privacy-banner" style={{ marginBottom: 18 }}>
          <ShieldCheck size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>
            Your PIN keeps your match screen private inside the app so other family members can’t open your link.
          </span>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleClaimWithPin}>
          <div className="field">
            <label htmlFor="claim-pin">Choose a Secret PIN (4+ characters)</label>
            <input
              id="claim-pin"
              className="input"
              type="password"
              autoComplete="new-password"
              placeholder="e.g. 1984 or reindeer"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              minLength={4}
              maxLength={64}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-festive"
            style={{ width: '100%' }}
            disabled={busy}
          >
            <Gift size={18} /> {busy ? 'Locking your spot...' : `Join & Lock Spot as ${invite.name}`}
          </button>
        </form>

        <div className="divider">or</div>

        <button
          type="button"
          className="btn btn-secondary"
          style={{ width: '100%' }}
          onClick={handleClaimWithGoogle}
          disabled={busy}
        >
          Join with Google Account Instead
        </button>
      </div>
    </div>
  );
}
