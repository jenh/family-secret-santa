import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Shuffle,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { db } from '../firebase';
import { buildSmsHref, generateRandomToken, generateSecretSantaDraw } from '../utils/draw';

export default function AdminTab({ eventData, user, claimedParticipantId, onEventChanged }) {
  const [participants, setParticipants] = useState([]);
  const [invitesByToken, setInvitesByToken] = useState({});
  const [eventForm, setEventForm] = useState({
    title: 'Family Secret Santa',
    budget: '$30–$50',
    exchangeDate: 'December 25',
    notes: '',
    allowSpousesToSeeMatches: false,
  });
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newParticipating, setNewParticipating] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [resetPinFeedback, setResetPinFeedback] = useState(null); // { id, type: 'success' | 'error', message, token? }
  const [copiedId, setCopiedId] = useState('');

  useEffect(() => {
    if (eventData) {
      setEventForm({
        title: eventData.title || 'Family Secret Santa',
        budget: eventData.budget || '',
        exchangeDate: eventData.exchangeDate || '',
        notes: eventData.notes || '',
        allowSpousesToSeeMatches: Boolean(eventData.allowSpousesToSeeMatches),
      });
    }
  }, [eventData]);

  useEffect(() => {
    const unsubParts = onSnapshot(
      collection(db, 'participants'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => a.name.localeCompare(b.name));
        setParticipants(list);
      },
      (err) => {
        setError(err?.message || 'Could not load participants.');
      }
    );
    const unsubInvites = onSnapshot(
      collection(db, 'invites'),
      (snap) => {
        const map = {};
        for (const d of snap.docs) {
          map[d.id] = d.data();
        }
        setInvitesByToken(map);
      },
      () => {}
    );
    return () => {
      unsubParts();
      unsubInvites();
    };
  }, []);

  const isDrawn = eventData?.status === 'drawn';
  const activePool = participants.filter((p) => p.isParticipating !== false);
  const isPersonClaimed = (person) =>
    Boolean(person.claimedUid || (person.inviteToken && invitesByToken[person.inviteToken]?.claimedUid));
  const unclaimedActive = activePool.filter((p) => !isPersonClaimed(p));

  function getInviteUrl(token) {
    return `${window.location.origin}/?invite=${token}`;
  }

  function getSmsInviteHref(person) {
    const link = getInviteUrl(person.inviteToken);
    const title = eventForm.title.trim() || 'Family Secret Santa';
    const text = `Hi ${person.name}! Tap your private link to join ${title} & add your wishlist: ${link}`;
    return buildSmsHref(person.phone, text);
  }

  async function handleCopyInvite(person) {
    try {
      await navigator.clipboard.writeText(getInviteUrl(person.inviteToken));
      setCopiedId(person.id);
      setTimeout(() => setCopiedId((prev) => (prev === person.id ? '' : prev)), 2000);
    } catch {
      setError('Could not copy automatically — please copy the link manually.');
    }
  }

  function buildEventPayload(overrides = {}) {
    return {
      title: eventForm.title.trim() || 'Family Secret Santa',
      budget: eventForm.budget.trim(),
      exchangeDate: eventForm.exchangeDate.trim(),
      notes: eventForm.notes.trim(),
      allowSpousesToSeeMatches: Boolean(eventForm.allowSpousesToSeeMatches),
      status: eventData?.status || 'open',
      drawnAt: eventData?.drawnAt || null,
      participantCount: activePool.length,
      updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  async function handleSaveEvent(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await setDoc(doc(db, 'settings', 'event'), buildEventPayload(), { merge: true });
      onEventChanged?.();
      setNotice('Event details saved.');
    } catch (err) {
      setError(err?.message || 'Failed to save event details.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSpousePeek(checked) {
    setEventForm((f) => ({ ...f, allowSpousesToSeeMatches: checked }));
    setError('');
    setNotice('');
    try {
      await setDoc(
        doc(db, 'settings', 'event'),
        buildEventPayload({ allowSpousesToSeeMatches: checked }),
        { merge: true }
      );
      onEventChanged?.();
      setNotice(
        checked
          ? 'Spouse peek enabled — paired couples can now see who their spouse is buying for.'
          : 'Spouse peek disabled — matches are strictly individual again.'
      );
    } catch (err) {
      setEventForm((f) => ({ ...f, allowSpousesToSeeMatches: !checked }));
      setError(err?.message || 'Could not update spouse visibility setting.');
    }
  }

  async function createParticipantWithInvite({ name, phone, isParticipating, claimImmediately }) {
    const participantId = generateRandomToken(10);
    const inviteToken = generateRandomToken(16);
    const batch = writeBatch(db);

    batch.set(doc(db, 'participants', participantId), {
      id: participantId,
      name,
      phone,
      inviteToken,
      claimedUid: claimImmediately ? user.uid : null,
      spouseId: null,
      spouseName: '',
      excludedIds: [],
      isParticipating,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'invites', inviteToken), {
      token: inviteToken,
      participantId,
      name,
      claimedUid: claimImmediately ? user.uid : null,
      claimMethod: claimImmediately ? 'google' : 'none',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (claimImmediately) {
      batch.set(doc(db, 'claims', user.uid), {
        participantId,
        inviteToken,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  }

  async function handleAddParticipant(e) {
    e.preventDefault();
    if (isDrawn) return;
    const name = newName.trim();
    const phone = newPhone.trim();
    if (!name) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await createParticipantWithInvite({
        name,
        phone,
        isParticipating: newParticipating,
        claimImmediately: false,
      });
      setNewName('');
      setNewPhone('');
      setNewParticipating(true);
      setNotice(`Added ${name}! Send or copy their private invite link below.`);
    } catch (err) {
      setError(err?.message || 'Could not add participant.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMyself() {
    if (isDrawn || claimedParticipantId) return;
    const name = user.displayName || user.email?.split('@')[0] || 'Organizer';
    setBusy(true);
    setError('');
    try {
      await createParticipantWithInvite({
        name,
        phone: '',
        isParticipating: true,
        claimImmediately: true,
      });
      onEventChanged?.();
      setNotice(`Added & claimed your spot (${name})!`);
    } catch (err) {
      setError(err?.message || 'Could not add yourself.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPin(person) {
    setBusy(true);
    setError('');
    setNotice('');
    setResetPinFeedback(null);
    try {
      const newToken = generateRandomToken(16);
      const batch = writeBatch(db);
      if (person.inviteToken && invitesByToken[person.inviteToken]) {
        batch.delete(doc(db, 'invites', person.inviteToken));
      }
      batch.set(doc(db, 'invites', newToken), {
        token: newToken,
        participantId: person.id,
        name: person.name,
        claimedUid: null,
        claimMethod: 'none',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'participants', person.id), {
        inviteToken: newToken,
        claimedUid: null,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      onEventChanged?.();
      const msg = `PIN reset for ${person.name}! New link ID ends in …${newToken.slice(-6)} (old PIN & link retired). Send the new link so they can set a fresh PIN.`;
      setNotice(msg);
      setResetPinFeedback({ id: person.id, type: 'success', message: msg, token: newToken });
    } catch (err) {
      const errMsg = err?.message || 'Could not reset PIN / regenerate invite link.';
      setError(errMsg);
      setResetPinFeedback({ id: person.id, type: 'error', message: errMsg });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveParticipant(person) {
    if (isDrawn) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'participants', person.id));
      if (person.inviteToken) {
        batch.delete(doc(db, 'invites', person.inviteToken));
      }
      for (const other of participants) {
        if (other.id === person.id) continue;
        const hadExcluded = (other.excludedIds || []).includes(person.id);
        const hadSpouse = other.spouseId === person.id;
        if (hadExcluded || hadSpouse) {
          batch.update(doc(db, 'participants', other.id), {
            ...(hadExcluded
              ? { excludedIds: other.excludedIds.filter((id) => id !== person.id) }
              : {}),
            ...(hadSpouse ? { spouseId: null, spouseName: '' } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      setNotice(`Removed ${person.name}.`);
    } catch (err) {
      setError(err?.message || 'Could not remove participant.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleParticipating(person) {
    if (isDrawn) return;
    setError('');
    try {
      await updateDoc(doc(db, 'participants', person.id), {
        isParticipating: person.isParticipating === false,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setError(err?.message || 'Failed to update participant.');
    }
  }

  async function handleToggleSymmetricExclusion(personA, personB) {
    if (isDrawn) return;
    setError('');
    const aExcludesB = (personA.excludedIds || []).includes(personB.id);
    const bExcludesA = (personB.excludedIds || []).includes(personA.id);
    const shouldExclude = !(aExcludesB && bExcludesA);

    const nextA = shouldExclude
      ? Array.from(new Set([...(personA.excludedIds || []), personB.id]))
      : (personA.excludedIds || []).filter((id) => id !== personB.id);

    const nextB = shouldExclude
      ? Array.from(new Set([...(personB.excludedIds || []), personA.id]))
      : (personB.excludedIds || []).filter((id) => id !== personA.id);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'participants', personA.id), {
        excludedIds: nextA,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'participants', personB.id), {
        excludedIds: nextB,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      setError(err?.message || 'Could not update exclusions.');
    }
  }

  async function handleSetSpouse(person, newSpouseId) {
    if ((person.spouseId || '') === newSpouseId) return;
    setError('');
    setNotice('');

    const updates = new Map();
    const getEditable = (p) => {
      if (!updates.has(p.id)) {
        updates.set(p.id, {
          spouseId: p.spouseId || null,
          spouseName: p.spouseName || '',
          excludedIds: [...(p.excludedIds || [])],
        });
      }
      return updates.get(p.id);
    };

    const unlinkPair = (a, bId) => {
      if (!a || !bId) return;
      const b = participants.find((p) => p.id === bId);
      const aEdit = getEditable(a);
      aEdit.spouseId = null;
      aEdit.spouseName = '';
      aEdit.excludedIds = aEdit.excludedIds.filter((id) => id !== bId);
      if (b) {
        const bEdit = getEditable(b);
        if (bEdit.spouseId === a.id) {
          bEdit.spouseId = null;
          bEdit.spouseName = '';
        }
        bEdit.excludedIds = bEdit.excludedIds.filter((id) => id !== a.id);
      }
    };

    // Unlink previous spouse of `person` if any
    if (person.spouseId) {
      unlinkPair(person, person.spouseId);
    }

    if (newSpouseId) {
      const partner = participants.find((p) => p.id === newSpouseId);
      if (!partner) return;
      // If partner was previously paired with someone else, unlink that pair cleanly
      if (partner.spouseId && partner.spouseId !== person.id) {
        unlinkPair(partner, partner.spouseId);
      }

      const pEdit = getEditable(person);
      pEdit.spouseId = partner.id;
      pEdit.spouseName = partner.name;
      if (!pEdit.excludedIds.includes(partner.id)) {
        pEdit.excludedIds.push(partner.id);
      }

      const partnerEdit = getEditable(partner);
      partnerEdit.spouseId = person.id;
      partnerEdit.spouseName = person.name;
      if (!partnerEdit.excludedIds.includes(person.id)) {
        partnerEdit.excludedIds.push(person.id);
      }
    }

    try {
      const batch = writeBatch(db);
      for (const [pid, fields] of updates.entries()) {
        batch.update(doc(db, 'participants', pid), {
          ...fields,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      onEventChanged?.();
      setNotice(
        newSpouseId
          ? `Paired ${person.name} & ${participants.find((p) => p.id === newSpouseId)?.name} as a couple (blocked from drawing each other).`
          : `Unpaired ${person.name}.`
      );
    } catch (err) {
      setError(err?.message || 'Could not update couple pairing.');
    }
  }

  async function handleRunDraw() {
    setBusy(true);
    setError('');
    setNotice('');

    const drawResult = generateSecretSantaDraw(participants);
    if (!drawResult.ok) {
      setError(drawResult.error);
      setBusy(false);
      return;
    }

    try {
      const batch = writeBatch(db);
      for (const pair of drawResult.assignments) {
        batch.set(doc(db, 'assignments', pair.giverId), {
          giverParticipantId: pair.giverId,
          giverName: pair.giverName,
          recipientParticipantId: pair.recipientId,
          recipientName: pair.recipientName,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(
        doc(db, 'settings', 'event'),
        buildEventPayload({
          status: 'drawn',
          drawnAt: serverTimestamp(),
          participantCount: drawResult.assignments.length,
        }),
        { merge: true }
      );
      await batch.commit();
      onEventChanged?.();
      setNotice(
        `Success! ${drawResult.assignments.length} matches have been drawn and sealed. Switch to "My Secret Santa" to unwrap yours!`
      );
    } catch (err) {
      setError(err?.message || 'Failed to save Secret Santa draw.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetDraw() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const batch = writeBatch(db);
      for (const person of participants) {
        batch.delete(doc(db, 'assignments', person.id));
      }
      batch.set(
        doc(db, 'settings', 'event'),
        buildEventPayload({
          status: 'open',
          drawnAt: null,
          participantCount: activePool.length,
        }),
        { merge: true }
      );
      await batch.commit();
      onEventChanged?.();
      setConfirmReset(false);
      setNotice('Draw reset! You can edit the roster and draw again.');
    } catch (err) {
      setError(err?.message || 'Could not reset draw.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClearAllParticipants() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      // Ensure draw is unlocked first so Firestore rules allow deleting participants/invites
      const resetBatch = writeBatch(db);
      for (const person of participants) {
        resetBatch.delete(doc(db, 'assignments', person.id));
      }
      resetBatch.set(
        doc(db, 'settings', 'event'),
        buildEventPayload({
          status: 'open',
          drawnAt: null,
          participantCount: 0,
        }),
        { merge: true }
      );
      await resetBatch.commit();

      const deleteBatch = writeBatch(db);
      for (const person of participants) {
        deleteBatch.delete(doc(db, 'participants', person.id));
        if (person.inviteToken) {
          deleteBatch.delete(doc(db, 'invites', person.inviteToken));
        }
      }
      await deleteBatch.commit();

      onEventChanged?.();
      setConfirmClearAll(false);
      setConfirmReset(false);
      setNotice('Cleared all participants and reset the draw.');
    } catch (err) {
      setError(err?.message || 'Could not clear participants.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="privacy-banner">
        <Shield size={18} style={{ flexShrink: 0 }} />
        <span>
          <strong>In-App Privacy Mode:</strong> Once each person taps their invite link, Firestore
          client rules hide everyone else’s match and wishlist from the admin UI (on the honor
          system that you don’t peek in the Firebase Console!).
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

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Event Settings</h2>
            <p className="card-subtitle">Shown to everyone in the family once they join.</p>
          </div>
          {isDrawn && (
            <span className="role-badge" style={{ background: 'var(--pine-light)', color: 'var(--pine-dark)' }}>
              <Lock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} /> Draw Sealed
            </span>
          )}
        </div>

        <form onSubmit={handleSaveEvent}>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="ev-title">Event Title</label>
              <input
                id="ev-title"
                className="input"
                type="text"
                value={eventForm.title}
                onChange={(e) => setEventForm((f) => ({ ...f, title: e.target.value }))}
                maxLength={100}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="ev-budget">Gift Budget</label>
              <input
                id="ev-budget"
                className="input"
                type="text"
                placeholder="e.g. $30–$50"
                value={eventForm.budget}
                onChange={(e) => setEventForm((f) => ({ ...f, budget: e.target.value }))}
                maxLength={60}
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="ev-date">Exchange Date</label>
              <input
                id="ev-date"
                className="input"
                type="text"
                placeholder="e.g. Christmas Morning, Dec 25"
                value={eventForm.exchangeDate}
                onChange={(e) => setEventForm((f) => ({ ...f, exchangeDate: e.target.value }))}
                maxLength={80}
              />
            </div>
            <div className="field">
              <label htmlFor="ev-notes">Quick Family Note</label>
              <input
                id="ev-notes"
                className="input"
                type="text"
                placeholder="e.g. Wrap gifts with recipient name only!"
                value={eventForm.notes}
                onChange={(e) => setEventForm((f) => ({ ...f, notes: e.target.value }))}
                maxLength={240}
              />
            </div>
          </div>

          <div className={`toggle-card ${eventForm.allowSpousesToSeeMatches ? 'active' : ''}`}>
            <div style={{ minWidth: 0 }}>
              <div id="spouse-peek-label" style={{ fontWeight: 700, color: 'var(--pine-dark)', fontSize: '0.95rem' }}>
                Let spouses see each other’s Secret Santa recipient
              </div>
              <div style={{ color: 'var(--muted)', fontSize: '0.84rem', marginTop: 2, lineHeight: 1.4 }}>
                Off by default. When on, paired couples get a hidden toggle on their match page to peek at who their spouse drew (toggle anytime, even after drawing).
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={eventForm.allowSpousesToSeeMatches}
              aria-labelledby="spouse-peek-label"
              className={`toggle-switch ${eventForm.allowSpousesToSeeMatches ? 'on' : ''}`}
              disabled={busy}
              onClick={() => handleToggleSpousePeek(!eventForm.allowSpousesToSeeMatches)}
            >
              <span className="toggle-track" aria-hidden="true">
                <span className="toggle-thumb" />
              </span>
              <span>{eventForm.allowSpousesToSeeMatches ? 'On' : 'Off'}</span>
            </button>
          </div>

          <button className="btn btn-secondary" type="submit" disabled={busy}>
            <Save size={16} aria-hidden="true" /> Save Event Details
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Users size={20} aria-hidden="true" /> Family Roster ({activePool.length} participating)
            </h2>
            <p className="card-subtitle">
              Add names &amp; optional phone numbers, then text or copy each person’s invite link.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {participants.some((p) => p.spouseId) && (
              <button
                type="button"
                className={`btn btn-sm ${eventForm.allowSpousesToSeeMatches ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleToggleSpousePeek(!eventForm.allowSpousesToSeeMatches)}
                disabled={busy}
                title="Toggle whether paired couples get an optional hidden peek at each other's recipient"
              >
                Let Spouse See Recipient: {eventForm.allowSpousesToSeeMatches ? 'On' : 'Off'}
              </button>
            )}
            {!isDrawn && !claimedParticipantId && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddMyself} disabled={busy}>
                <UserPlus size={15} /> Add Myself
              </button>
            )}
            {participants.length > 0 && !confirmClearAll && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmClearAll(true)}
                disabled={busy}
              >
                <Trash2 size={14} /> Clear All
              </button>
            )}
          </div>
        </div>

        {confirmClearAll && (
          <div className="alert alert-info" style={{ marginBottom: 16, flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <AlertTriangle size={18} /> Delete all {participants.length} participants &amp; reset any draw?
            </div>
            <p style={{ margin: 0 }}>
              Handy for clearing out test accounts before adding your real family roster.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleClearAllParticipants}
                disabled={busy}
              >
                Yes, Delete All &amp; Reset
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmClearAll(false)}
                disabled={busy}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {isDrawn ? (
          <div className="alert alert-info" style={{ marginBottom: 18 }}>
            <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>
              <strong>Roster locked while draw is sealed.</strong> To add or remove family members,
              click <strong>Clear All</strong> above or <strong>Reset &amp; Re-draw</strong> below.
            </span>
          </div>
        ) : (
          <form
            onSubmit={handleAddParticipant}
            style={{
              background: 'var(--bg-soft)',
              padding: 14,
              borderRadius: 12,
              marginBottom: 18,
            }}
          >
            {error && (
              <div className="alert alert-error" role="alert">
                {error}
              </div>
            )}
            <div className="grid-2">
              <div className="field" style={{ marginBottom: 8 }}>
                <label htmlFor="add-name">Name</label>
                <input
                  id="add-name"
                  className="input"
                  type="text"
                  placeholder="e.g. Grandma Rose"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={80}
                  required
                />
              </div>
              <div className="field" style={{ marginBottom: 8 }}>
                <label htmlFor="add-phone">Phone Number (optional, for 1-tap text)</label>
                <input
                  id="add-phone"
                  className="input"
                  type="tel"
                  placeholder="e.g. +1 555 234 5678"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  maxLength={30}
                />
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                marginTop: 6,
              }}
            >
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={newParticipating}
                  onChange={(e) => setNewParticipating(e.target.checked)}
                />
                Include in gift draw
              </label>

              <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>
                <Plus size={15} /> Add Person
              </button>
            </div>
          </form>
        )}

        {participants.length === 0 ? (
          <p style={{ color: 'var(--muted)', margin: 0 }}>
            No family members added yet. Add at least 2 participants to draw names.
          </p>
        ) : (
          <div className="roster-list">
            {participants.map((person) => {
              const others = activePool.filter((o) => o.id !== person.id);
              const isClaimed = isPersonClaimed(person);
              return (
                <div className="roster-item" key={person.id}>
                  <div className="roster-item-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong>{person.name}</strong>
                      {person.phone && (
                        <span style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>
                          {person.phone}
                        </span>
                      )}
                      {isClaimed ? (
                        <span
                          className="role-badge"
                          style={{ background: 'var(--pine-light)', color: 'var(--pine-dark)', borderColor: 'rgba(22,66,54,0.25)' }}
                        >
                          Joined ✓
                        </span>
                      ) : (
                        <span className="role-badge">Waiting to join</span>
                      )}
                      {person.inviteToken && (
                        <span
                          style={{
                            color: 'var(--muted)',
                            fontSize: '0.76rem',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          }}
                          title="Last 6 characters of their active invite link"
                        >
                          Link …{person.inviteToken.slice(-6)}
                        </span>
                      )}
                      {person.isParticipating === false && (
                        <span className="role-badge">Not in draw</span>
                      )}
                      {person.spouseId && person.spouseName && (
                        <span
                          className="role-badge"
                          style={{
                            background: 'var(--cranberry-soft)',
                            color: 'var(--cranberry-dark)',
                            borderColor: 'rgba(162, 30, 46, 0.3)',
                          }}
                        >
                          Couple: {person.spouseName}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      {person.inviteToken && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleCopyInvite(person)}
                          >
                            {copiedId === person.id ? <Check size={14} /> : <Copy size={14} />}
                            {copiedId === person.id ? 'Copied!' : isClaimed ? 'Copy Link' : 'Copy Invite'}
                          </button>
                          {(!isClaimed || person.phone) && (
                            <a
                              className="btn btn-primary btn-sm"
                              style={{ textDecoration: 'none' }}
                              href={getSmsInviteHref(person)}
                            >
                              <MessageSquare size={14} /> {isClaimed ? 'Text Link' : 'Text Invite'}
                            </a>
                          )}
                        </>
                      )}

                      {isClaimed && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={busy}
                          onClick={() => handleResetPin(person)}
                          title="Reset forgotten PIN & issue a fresh invite link"
                        >
                          <KeyRound size={14} /> Reset PIN
                        </button>
                      )}

                      {!isDrawn && (
                        <>
                          {!isClaimed && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => handleResetPin(person)}
                              title="Issue a fresh invite link"
                            >
                              <RefreshCw size={14} /> New Link
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleToggleParticipating(person)}
                          >
                            {person.isParticipating === false ? 'Include' : 'Pause'}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busy || isDrawn}
                        onClick={() => handleRemoveParticipant(person)}
                        title={isDrawn ? 'Click "Reset & Re-draw" below to unlock deleting individuals' : `Remove ${person.name}`}
                        aria-label={`Remove ${person.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {resetPinFeedback?.id === person.id && (
                    <div
                      className={`alert ${resetPinFeedback.type === 'error' ? 'alert-error' : 'alert-success'}`}
                      style={{ marginBottom: 0, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
                      role={resetPinFeedback.type === 'error' ? 'alert' : 'status'}
                    >
                      <span style={{ flex: '1 1 240px' }}>{resetPinFeedback.message}</span>
                      {resetPinFeedback.type === 'success' && resetPinFeedback.token && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            handleCopyInvite({ id: person.id, inviteToken: resetPinFeedback.token })
                          }
                        >
                          {copiedId === person.id ? <Check size={14} /> : <Copy size={14} />}
                          {copiedId === person.id ? 'Copied New Link!' : 'Copy New Link'}
                        </button>
                      )}
                    </div>
                  )}

                  {participants.length > 1 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <label
                        htmlFor={`spouse-${person.id}`}
                        style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--muted)' }}
                      >
                        Couple / Spouse (blocks drawing each other):
                      </label>
                      <select
                        id={`spouse-${person.id}`}
                        className="input"
                        style={{ width: 'auto', minWidth: 180, minHeight: 38, padding: '6px 10px', fontSize: '0.9rem' }}
                        value={person.spouseId || ''}
                        disabled={busy || isDrawn}
                        onChange={(e) => handleSetSpouse(person, e.target.value)}
                      >
                        <option value="">None (not paired)</option>
                        {participants
                          .filter((o) => o.id !== person.id)
                          .map((other) => (
                            <option key={other.id} value={other.id}>
                              {other.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {person.isParticipating !== false && others.length > 0 && (
                    <div className="exclusion-chips">
                      <span style={{ fontSize: '0.78rem', color: 'var(--muted)', marginRight: 4 }}>
                        {isDrawn ? 'Excluded pairs:' : 'Cannot draw (click to toggle):'}
                      </span>
                      {others.map((other) => {
                        const isEx = (person.excludedIds || []).includes(other.id);
                        if (isDrawn && !isEx) return null;
                        return (
                          <button
                            key={other.id}
                            type="button"
                            disabled={isDrawn}
                            aria-pressed={isEx}
                            className={`chip-toggle ${isEx ? 'excluded' : ''}`}
                            onClick={() => handleToggleSymmetricExclusion(person, other)}
                          >
                            {isEx ? `✕ ${other.name}` : other.name}
                          </button>
                        );
                      })}
                      {isDrawn && (person.excludedIds || []).length === 0 && (
                        <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>None</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card">
        {!isDrawn ? (
          <div>
            {unclaimedActive.length > 0 && activePool.length >= 2 && (
              <div className="alert alert-info" style={{ marginBottom: 16 }}>
                <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                <span>
                  <strong>{unclaimedActive.length}</strong>{' '}
                  {unclaimedActive.length === 1 ? 'person hasn’t' : 'people haven’t'} tapped their
                  invite link yet. You can still draw now (they’ll see their match as soon as they
                  open their link), or wait for everyone to show <strong>Joined ✓</strong> first!
                </span>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <h2 className="card-title">
                  <Shuffle size={20} aria-hidden="true" /> Ready to Draw Names?
                </h2>
                <p className="card-subtitle">
                  Assigns everyone a Secret Santa secretly and locks the roster.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-festive"
                disabled={busy || activePool.length < 2}
                onClick={handleRunDraw}
              >
                <Shuffle size={17} /> Draw &amp; Seal Names ({activePool.length})
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <h2 className="card-title">
                  <CheckCircle2 size={20} color="var(--pine)" aria-hidden="true" /> Draw Complete &amp; Sealed
                </h2>
                <p className="card-subtitle">
                  Everyone can unwrap their Secret Santa match from their personal link.
                </p>
              </div>
              {!confirmReset && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setConfirmReset(true)}
                  disabled={busy}
                >
                  <RotateCcw size={16} /> Reset &amp; Re-draw
                </button>
              )}
            </div>

            {confirmReset && (
              <div className="alert alert-info" style={{ marginTop: 16, marginBottom: 0, flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <AlertTriangle size={18} /> Are you sure you want to reset the draw?
                </div>
                <p style={{ margin: 0 }}>
                  This deletes all current pairings so you can edit the family list and draw fresh
                  names. Only do this if someone hasn’t bought a gift yet!
                </p>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" className="btn btn-danger btn-sm" onClick={handleResetDraw} disabled={busy}>
                    Yes, Clear &amp; Unlock Roster
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setConfirmReset(false)}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
