import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { deleteDoc, doc, getDoc } from 'firebase/firestore';
import { Gift, LogOut, Settings, Sparkles } from 'lucide-react';
import { auth, db } from './firebase';
import { normalizeEmail } from './utils/draw';
import AuthCard, { EmailVerificationGate } from './components/AuthCard';
import InviteClaimCard from './components/InviteClaimCard';
import MyMatchTab from './components/MyMatchTab';
import AdminTab from './components/AdminTab';

const ADMIN_EMAIL = normalizeEmail(import.meta.env.VITE_ADMIN_EMAIL || '');

const SNOWFLAKES = [
  { left: '6%', duration: '11s', delay: '0s' },
  { left: '19%', duration: '14s', delay: '2s' },
  { left: '34%', duration: '12s', delay: '4s' },
  { left: '52%', duration: '15s', delay: '1s' },
  { left: '68%', duration: '13s', delay: '3s' },
  { left: '83%', duration: '11.5s', delay: '0.5s' },
  { left: '94%', duration: '14.5s', delay: '2.5s' },
];

function FestiveBackdrop() {
  return (
    <>
      <div className="snow-layer" aria-hidden="true">
        {SNOWFLAKES.map((flake, i) => (
          <span
            key={i}
            className="snowflake"
            style={{
              left: flake.left,
              animationDuration: flake.duration,
              animationDelay: flake.delay,
            }}
          >
            ❄
          </span>
        ))}
      </div>
      <div className="lights-bar" aria-hidden="true">
        <svg viewBox="0 0 960 36" preserveAspectRatio="none">
          <path
            d="M0,4 Q60,22 120,4 T240,4 T360,4 T480,4 T600,4 T720,4 T840,4 T960,4"
            fill="none"
            stroke="#f4c44e"
            strokeOpacity="0.65"
            strokeWidth="2.5"
          />
          {[60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660, 720, 780, 840, 900].map(
            (x, idx) => {
              const colors = ['#ff3e4f', '#ffd44d', '#2ecc71'];
              const classes = ['bulb-glow-red', 'bulb-glow-gold', 'bulb-glow-green'];
              const y = idx % 2 === 0 ? 15 : 8;
              return (
                <g key={x} className={classes[idx % 3]}>
                  <rect x={x - 3} y={y - 5} width="6" height="5" rx="1" fill="#17221d" />
                  <ellipse cx={x} cy={y + 4} rx="5.5" ry="7.5" fill={colors[idx % 3]} />
                </g>
              );
            }
          )}
        </svg>
      </div>
    </>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = checking auth
  const [authVersion, setAuthVersion] = useState(0);
  const [inviteToken, setInviteToken] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite') || '';
  });
  const [claimedParticipantId, setClaimedParticipantId] = useState(undefined);
  const [eventData, setEventData] = useState(null);
  const [participantDoc, setParticipantDoc] = useState(undefined);
  const [snapshotError, setSnapshotError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [activeTab, setActiveTab] = useState('match'); // 'match' | 'admin'

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser || null);
    });
    return unsub;
  }, []);

  const isPinAccount = Boolean(
    user?.email && /^[0-9a-f]{16,64}@pin\.secretsanta\.local$/i.test(user.email)
  );
  const isSessionReady = Boolean(user && (user.isAnonymous || user.emailVerified || isPinAccount));
  const myEmail = normalizeEmail(user?.email);
  const isAdmin = Boolean(user && user.emailVerified && myEmail === ADMIN_EMAIL);

  const handleClearInvite = useCallback(() => {
    setInviteToken('');
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setRefreshTick((t) => t + 1);
  }, []);

  // Re-fetch user/event data when tab regains focus
  useEffect(() => {
    if (!isSessionReady || inviteToken) return undefined;
    const onFocus = () => setRefreshTick((t) => t + 1);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isSessionReady, inviteToken]);

  // Load shared event metadata (skip while InviteClaimCard is active to avoid auth-switch races)
  useEffect(() => {
    if (!isSessionReady || inviteToken) {
      setEventData(null);
      return undefined;
    }
    let active = true;
    getDoc(doc(db, 'settings', 'event'))
      .then((snap) => {
        if (active) {
          setEventData(snap.exists() ? snap.data() : null);
        }
      })
      .catch(() => {
        if (active) setEventData(null);
      });
    return () => {
      active = false;
    };
  }, [isSessionReady, inviteToken, authVersion, refreshTick, activeTab]);

  // Look up which participant slot this UID has claimed
  useEffect(() => {
    if (!isSessionReady || !user?.uid || inviteToken) {
      if (!inviteToken) setClaimedParticipantId(null);
      return undefined;
    }
    let active = true;
    setSnapshotError('');
    setClaimedParticipantId((prev) => (prev === undefined ? undefined : prev));
    getDoc(doc(db, 'claims', user.uid))
      .then((snap) => {
        if (active) {
          setClaimedParticipantId(snap.exists() ? snap.data().participantId : null);
        }
      })
      .catch((err) => {
        if (active) {
          setSnapshotError(`Could not load claim record: ${err?.message || 'permission error'}`);
          setClaimedParticipantId(null);
        }
      });
    return () => {
      active = false;
    };
  }, [isSessionReady, user?.uid, inviteToken, authVersion, refreshTick]);

  // Fetch the claimed participant document
  useEffect(() => {
    if (!isSessionReady || inviteToken || claimedParticipantId === undefined) {
      return undefined;
    }
    if (!claimedParticipantId) {
      setParticipantDoc(null);
      return undefined;
    }
    let active = true;
    getDoc(doc(db, 'participants', claimedParticipantId))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          if (user?.uid) {
            deleteDoc(doc(db, 'claims', user.uid)).catch(() => {});
          }
          setClaimedParticipantId(null);
          setParticipantDoc(null);
          return;
        }
        setParticipantDoc({ id: snap.id, ...snap.data() });
      })
      .catch((err) => {
        if (!active) return;
        if (err?.code === 'permission-denied' && user?.uid) {
          deleteDoc(doc(db, 'claims', user.uid)).catch(() => {});
          setClaimedParticipantId(null);
          setParticipantDoc(null);
          return;
        }
        setSnapshotError(`Could not load participant spot: ${err?.message || 'permission error'}`);
        setParticipantDoc(null);
      });
    return () => {
      active = false;
    };
  }, [isSessionReady, inviteToken, claimedParticipantId, user?.uid, refreshTick, activeTab]);

  // Default admin to admin tab before draw if they haven't joined as a participant yet
  useEffect(() => {
    if (isAdmin && eventData?.status !== 'drawn' && claimedParticipantId === null) {
      setActiveTab('admin');
    }
  }, [isAdmin, eventData?.status, claimedParticipantId]);

  if (user === undefined) {
    return (
      <div className="app-shell">
        <FestiveBackdrop />
        <main id="main-content">
          <div className="card" style={{ textAlign: 'center', marginTop: 48 }} role="status">
            Loading Family Secret Santa...
          </div>
        </main>
      </div>
    );
  }

  // If visiting via an invite link, handle claiming cleanly first
  if (inviteToken) {
    return (
      <div className="app-shell">
        <FestiveBackdrop />
        <main id="main-content">
          <InviteClaimCard
            inviteToken={inviteToken}
            user={user}
            isAdmin={isAdmin}
            hasActiveSpot={Boolean(participantDoc)}
            claimedParticipantId={claimedParticipantId}
            onClaimed={handleClearInvite}
            onDismissInvite={handleClearInvite}
          />
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app-shell">
        <FestiveBackdrop />
        <main id="main-content">
          <AuthCard />
        </main>
      </div>
    );
  }

  if (!user.isAnonymous && !user.emailVerified && !isPinAccount) {
    return (
      <div className="app-shell">
        <FestiveBackdrop />
        <main id="main-content">
          <EmailVerificationGate
            user={user}
            onVerified={() => setAuthVersion((v) => v + 1)}
          />
        </main>
      </div>
    );
  }

  const displayLabel =
    participantDoc?.name || user.displayName || (isPinAccount ? 'Family Member' : myEmail) || 'Family Member';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <FestiveBackdrop />
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge" aria-hidden="true">
            <Gift size={22} />
          </div>
          <div>
            <h1>{eventData?.title || 'Family Secret Santa'}</h1>
            <p>Private &amp; sealed holiday gift exchange</p>
          </div>
        </div>

        <div className="user-pill">
          <span className="user-chip">
            {displayLabel}
            {isAdmin && <span className="role-badge">Admin</span>}
          </span>
          {(!user.isAnonymous || !participantDoc) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => signOut(auth)}>
              <LogOut size={15} aria-hidden="true" /> Sign Out
            </button>
          )}
        </div>
      </header>

      <main id="main-content">
        {snapshotError && (
          <div className="alert alert-error" role="alert">
            {snapshotError}
          </div>
        )}

        {isAdmin && (
          <div className="tabs" role="tablist" aria-label="Secret Santa sections">
            <button
              id="tab-match"
              type="button"
              role="tab"
              aria-selected={activeTab === 'match'}
              aria-controls="panel-match"
              className={`tab ${activeTab === 'match' ? 'active' : ''}`}
              onClick={() => setActiveTab('match')}
            >
              <Sparkles size={16} aria-hidden="true" /> My Secret Santa
            </button>
            <button
              id="tab-admin"
              type="button"
              role="tab"
              aria-selected={activeTab === 'admin'}
              aria-controls="panel-admin"
              className={`tab ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => setActiveTab('admin')}
            >
              <Settings size={16} aria-hidden="true" /> Admin &amp; Roster
            </button>
          </div>
        )}

        {activeTab === 'admin' && isAdmin ? (
          <div id="panel-admin" role="tabpanel" aria-labelledby={isAdmin ? 'tab-admin' : undefined}>
            <AdminTab
              eventData={eventData}
              user={user}
              claimedParticipantId={claimedParticipantId}
              onEventChanged={() => setRefreshTick((t) => t + 1)}
            />
          </div>
        ) : claimedParticipantId === undefined || (claimedParticipantId && participantDoc === undefined) ? (
          <div className="card" style={{ textAlign: 'center' }} role="status">
            Loading your Secret Santa spot...
          </div>
        ) : (
          <div id="panel-match" role="tabpanel" aria-labelledby={isAdmin ? 'tab-match' : undefined}>
            <MyMatchTab
              eventData={eventData}
              participantDoc={participantDoc}
              onRefresh={() => setRefreshTick((t) => t + 1)}
            />
          </div>
        )}
      </main>
    </div>
  );
}
