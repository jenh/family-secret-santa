import { useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import confetti from 'canvas-confetti';
import { Calendar, Coins, Eye, EyeOff, Gift, Heart, Lock, LogOut, RefreshCw, Save, Sparkles } from 'lucide-react';
import { auth, db } from '../firebase';
import MacarenaSanta from './MacarenaSanta';

export default function MyMatchTab({ eventData, participantDoc, onRefresh }) {
  const myId = participantDoc?.id || '';
  const [assignment, setAssignment] = useState(undefined); // undefined = loading, null = none
  const [assignmentError, setAssignmentError] = useState('');
  const [spouseAssignment, setSpouseAssignment] = useState(undefined);
  const [spouseError, setSpouseError] = useState('');
  const [showSpouseMatch, setShowSpouseMatch] = useState(false);
  const [recipientWishlist, setRecipientWishlist] = useState(null);
  const [myWishlist, setMyWishlist] = useState({
    ideas: '',
    sizes: '',
    avoid: '',
    links: '',
    lastRevealedDrawKey: '',
  });
  const [revealedLocally, setRevealedLocally] = useState(false);
  const [savingWish, setSavingWish] = useState(false);
  const [wishNotice, setWishNotice] = useState('');
  const [wishError, setWishError] = useState('');

  const drawKey = eventData?.drawnAt?.toMillis
    ? String(eventData.drawnAt.toMillis())
    : eventData?.status === 'drawn'
      ? 'drawn'
      : '';

  // Fetch this participant's sealed assignment (no Listen/channel stream needed)
  useEffect(() => {
    if (!myId) {
      setAssignment(null);
      return undefined;
    }
    let active = true;
    setAssignment(undefined);
    setAssignmentError('');
    getDoc(doc(db, 'assignments', myId))
      .then((snap) => {
        if (active) {
          setAssignment(snap.exists() ? snap.data() : null);
        }
      })
      .catch((err) => {
        if (active) {
          setAssignmentError(err?.message || 'Could not load your assignment.');
          setAssignment(null);
        }
      });
    return () => {
      active = false;
    };
  }, [myId, eventData?.status, eventData?.drawnAt]);

  // Fetch this participant's own wishlist
  useEffect(() => {
    if (!myId) return undefined;
    let active = true;
    getDoc(doc(db, 'wishlists', myId))
      .then((snap) => {
        if (active && snap.exists()) {
          const data = snap.data();
          setMyWishlist({
            ideas: data.ideas || '',
            sizes: data.sizes || '',
            avoid: data.avoid || '',
            links: data.links || '',
            lastRevealedDrawKey: data.lastRevealedDrawKey || '',
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [myId]);

  // Fetch spouse's assignment only when admin enabled allowSpousesToSeeMatches
  useEffect(() => {
    const spouseId = participantDoc?.spouseId;
    if (!eventData?.allowSpousesToSeeMatches || !spouseId || eventData?.status !== 'drawn') {
      setSpouseAssignment(null);
      setSpouseError('');
      setShowSpouseMatch(false);
      return undefined;
    }
    let active = true;
    setSpouseAssignment(undefined);
    setSpouseError('');
    getDoc(doc(db, 'assignments', spouseId))
      .then((snap) => {
        if (active) {
          setSpouseAssignment(snap.exists() ? snap.data() : null);
        }
      })
      .catch((err) => {
        if (active) {
          setSpouseError(err?.message || 'Could not load your spouse’s recipient.');
          setSpouseAssignment(null);
        }
      });
    return () => {
      active = false;
    };
  }, [eventData?.allowSpousesToSeeMatches, eventData?.status, participantDoc?.spouseId]);

  // Fetch assigned recipient's wishlist (allowed only for their Secret Santa)
  useEffect(() => {
    const recId = assignment?.recipientParticipantId;
    if (!recId) {
      setRecipientWishlist(null);
      return undefined;
    }
    let active = true;
    getDoc(doc(db, 'wishlists', recId))
      .then((snap) => {
        if (active) {
          setRecipientWishlist(snap.exists() ? snap.data() : null);
        }
      })
      .catch(() => {
        if (active) setRecipientWishlist(null);
      });
    return () => {
      active = false;
    };
  }, [assignment?.recipientParticipantId]);

  const isAlreadyUnwrapped =
    revealedLocally || (drawKey && myWishlist.lastRevealedDrawKey === drawKey);

  async function handleReveal() {
    setRevealedLocally(true);
    confetti({
      particleCount: 85,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#a82534', '#164236', '#c7933b', '#ffffff'],
    });
    if (participantDoc && drawKey && myWishlist.lastRevealedDrawKey !== drawKey) {
      try {
        await setDoc(
          doc(db, 'wishlists', myId),
          {
            participantId: myId,
            name: participantDoc.name,
            ideas: myWishlist.ideas,
            sizes: myWishlist.sizes,
            avoid: myWishlist.avoid,
            links: myWishlist.links,
            lastRevealedDrawKey: drawKey,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Non-blocking UI reveal state
      }
    }
  }

  async function handleSaveWishlist(e) {
    e.preventDefault();
    if (!participantDoc) return;
    setSavingWish(true);
    setWishNotice('');
    setWishError('');
    try {
      await setDoc(
        doc(db, 'wishlists', myId),
        {
          participantId: myId,
          name: participantDoc.name,
          ideas: myWishlist.ideas.trim(),
          sizes: myWishlist.sizes.trim(),
          avoid: myWishlist.avoid.trim(),
          links: myWishlist.links.trim(),
          lastRevealedDrawKey: myWishlist.lastRevealedDrawKey || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setWishNotice('Wishlist saved! Visible in the app only to you and your Secret Santa.');
    } catch (err) {
      setWishError(err?.message || 'Could not save wishlist.');
    } finally {
      setSavingWish(false);
    }
  }

  if (!participantDoc) {
    return (
      <div className="card">
        <h2 className="card-title">
          <Gift size={22} /> Open Your Personal Invite Link
        </h2>
        <p style={{ lineHeight: 1.6, color: 'var(--muted)' }}>
          This account hasn’t claimed a spot in the Secret Santa roster yet. Ask the family
          organizer to text you your personal invite link (or if you’re the organizer, sign in with
          your admin Google account and head to <strong>Admin &amp; Roster</strong>).
        </p>
        <button type="button" className="btn btn-secondary" onClick={() => signOut(auth)}>
          <LogOut size={16} /> Sign Out / Switch Account
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header" style={{ marginBottom: 10 }}>
          <div>
            <h2 className="card-title">
              <Sparkles size={22} /> {eventData?.title || 'Family Secret Santa'}
            </h2>
            {eventData?.notes && <p className="card-subtitle">{eventData.notes}</p>}
          </div>
        </div>
        <div className="meta-row">
          {eventData?.budget && (
            <span className="meta-tag">
              <Coins size={15} /> Budget: {eventData.budget}
            </span>
          )}
          {eventData?.exchangeDate && (
            <span className="meta-tag">
              <Calendar size={15} /> Exchange: {eventData.exchangeDate}
            </span>
          )}
          {typeof eventData?.participantCount === 'number' && eventData.participantCount > 0 && (
            <span className="meta-tag">
              <Gift size={15} /> {eventData.participantCount} participants
            </span>
          )}
        </div>
      </div>

      {participantDoc.isParticipating === false ? (
        <div className="card">
          <h2 className="card-title">Organizer Mode</h2>
          <p style={{ color: 'var(--muted)', marginBottom: 0 }}>
            You are marked as not participating in this year’s gift draw, so you don’t have a
            recipient. Matches remain hidden in the organizer UI!
          </p>
        </div>
      ) : eventData?.status !== 'drawn' ? (
        <div className="card">
          <div className="card-header" style={{ marginBottom: 8 }}>
            <h2 className="card-title">
              <Lock size={20} aria-hidden="true" /> Names haven’t been drawn yet
            </h2>
            {onRefresh && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh}>
                <RefreshCw size={14} aria-hidden="true" /> Check Again
              </button>
            )}
          </div>
          <p style={{ color: 'var(--muted)', marginBottom: 0, lineHeight: 1.6 }}>
            You’re all set, <strong>{participantDoc.name}</strong>! Bookmark this page — once the
            organizer runs the draw, your Secret Santa match will appear right here. In the
            meantime, fill out your wishlist below so your Santa knows what you’d love!
          </p>
        </div>
      ) : assignment === undefined ? (
        <div className="card" role="status">Loading your sealed match...</div>
      ) : assignmentError ? (
        <div className="card">
          <div className="alert alert-error" style={{ marginBottom: 0 }} role="alert">
            {assignmentError}
          </div>
        </div>
      ) : !assignment ? (
        <div className="card">
          <h2 className="card-title">No match found</h2>
          <p style={{ color: 'var(--muted)', marginBottom: 0 }}>
            The draw is complete, but no assignment was recorded for {participantDoc.name}. Check
            with your organizer.
          </p>
        </div>
      ) : (
        <section className="reveal-stage" aria-label="Your Secret Santa match">
          <div className="reveal-pill">
            <Lock size={14} aria-hidden="true" /> Eyes Only — Sealed for {participantDoc.name}
          </div>

          {!isAlreadyUnwrapped ? (
            <div style={{ padding: '16px 0 8px' }}>
              <MacarenaSanta size={122} label="Santa Claus dancing the Macarena while waiting to unwrap" />
              <h2 className="font-display" style={{ fontSize: '1.85rem', margin: '4px 0 10px' }}>
                Your Secret Santa match is ready!
              </h2>
              <p style={{ opacity: 0.92, maxWidth: 460, margin: '0 auto 22px', lineHeight: 1.55 }}>
                Make sure nobody is peeking over your shoulder, then tap below to unwrap who you’re
                buying for.
              </p>
              <button
                className="btn btn-festive"
                onClick={handleReveal}
                style={{ padding: '14px 26px', fontSize: '1.02rem' }}
              >
                <Gift size={19} aria-hidden="true" /> Unwrap My Match
              </button>
            </div>
          ) : (
            <div style={{ padding: '14px 0 4px' }}>
              <MacarenaSanta size={108} label="Santa Claus celebrating your Secret Santa match" />
              <p style={{ margin: '4px 0 0', opacity: 0.9, fontSize: '0.96rem' }}>
                You are buying a gift for...
              </p>
              <div className="reveal-name" aria-live="polite">{assignment.recipientName}</div>

              <div className="wishlist-box">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontWeight: 700,
                    marginBottom: 8,
                    color: '#fde9b8',
                  }}
                >
                  <Heart size={16} aria-hidden="true" /> {assignment.recipientName}’s Wishlist &amp; Hints
                </div>
                {recipientWishlist &&
                (recipientWishlist.ideas ||
                  recipientWishlist.sizes ||
                  recipientWishlist.avoid ||
                  recipientWishlist.links) ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.92rem' }}>
                    {recipientWishlist.ideas && (
                      <div>
                        <strong>Gift ideas:</strong> {recipientWishlist.ideas}
                      </div>
                    )}
                    {recipientWishlist.sizes && (
                      <div>
                        <strong>Sizes / favorites:</strong> {recipientWishlist.sizes}
                      </div>
                    )}
                    {recipientWishlist.avoid && (
                      <div>
                        <strong>Please avoid:</strong> {recipientWishlist.avoid}
                      </div>
                    )}
                    {recipientWishlist.links && (
                      <div style={{ wordBreak: 'break-word' }}>
                        <strong>Links:</strong> {recipientWishlist.links}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ opacity: 0.82, fontSize: '0.9rem' }}>
                    {assignment.recipientName} hasn’t added wishlist hints yet — check back later!
                  </div>
                )}
              </div>

              <button
                type="button"
                className="btn btn-sm"
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  color: '#fff',
                  borderColor: 'rgba(255,255,255,0.25)',
                }}
                onClick={() => {
                  setRevealedLocally(false);
                  setMyWishlist((prev) => ({ ...prev, lastRevealedDrawKey: '' }));
                }}
              >
                <EyeOff size={14} /> Hide screen
              </button>
            </div>
          )}
        </section>
      )}

      {eventData?.allowSpousesToSeeMatches && participantDoc?.spouseId && (
        eventData?.status !== 'drawn' ? (
          <div className="card spouse-peek-card" style={{ marginTop: 20 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 className="card-title">
                  <Heart size={20} color="var(--cranberry)" aria-hidden="true" /> Spouse View Enabled (
                  {participantDoc.spouseName || 'Your Spouse'})
                </h2>
                <p className="card-subtitle">
                  Once names are drawn, you’ll have an optional hidden toggle right here to view who{' '}
                  {participantDoc.spouseName || 'your spouse'} is buying for.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="card spouse-peek-card" style={{ marginTop: 20 }}>
            <div className="card-header" style={{ marginBottom: showSpouseMatch || spouseError ? 12 : 0 }}>
              <div>
                <h2 className="card-title">
                  <Heart size={20} color="var(--cranberry)" aria-hidden="true" /> Spouse’s Secret Santa Recipient
                </h2>
                <p className="card-subtitle">
                  Hidden by default so {participantDoc.spouseName || 'your spouse'} doesn’t see your screen — tap to peek if you need to coordinate gifts.
                </p>
              </div>
              {spouseAssignment && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-expanded={showSpouseMatch}
                  onClick={() => setShowSpouseMatch((s) => !s)}
                >
                  {showSpouseMatch ? (
                    <>
                      <EyeOff size={15} aria-hidden="true" /> Hide {participantDoc.spouseName || 'Spouse'}’s Recipient
                    </>
                  ) : (
                    <>
                      <Eye size={15} aria-hidden="true" /> View {participantDoc.spouseName || 'Spouse'}’s Recipient
                    </>
                  )}
                </button>
              )}
            </div>

            {spouseAssignment === undefined && (
              <p style={{ color: 'var(--muted)', margin: 0, fontSize: '0.9rem' }} role="status">
                Checking spouse assignment...
              </p>
            )}

            {spouseError && (
              <div className="alert alert-error" style={{ marginBottom: 0 }} role="alert">
                {spouseError}
              </div>
            )}

            {spouseAssignment === null && !spouseError && (
              <p style={{ color: 'var(--muted)', margin: 0, fontSize: '0.9rem' }}>
                {participantDoc.spouseName || 'Your spouse'} isn’t assigned a recipient in this draw.
              </p>
            )}

            {showSpouseMatch && spouseAssignment && (
              <div className="alert alert-info" style={{ marginBottom: 0 }} aria-live="polite">
                <span>
                  <strong>{participantDoc.spouseName || 'Your spouse'}</strong> is Secret Santa for{' '}
                  <strong>{spouseAssignment.recipientName}</strong>!
                </span>
              </div>
            )}
          </div>
        )
      )}

      {participantDoc.isParticipating !== false && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Eye size={20} aria-hidden="true" /> Your Wishlist for Your Santa
              </h2>
              <p className="card-subtitle">
                Private to you and whoever drew your name. Update anytime!
              </p>
            </div>
          </div>

          {wishError && (
            <div className="alert alert-error" role="alert">
              {wishError}
            </div>
          )}
          {wishNotice && (
            <div className="alert alert-success" aria-live="polite">
              {wishNotice}
            </div>
          )}

          <form onSubmit={handleSaveWishlist}>
            <div className="field">
              <label htmlFor="wish-ideas">Gift Ideas &amp; Interests</label>
              <textarea
                id="wish-ideas"
                className="textarea"
                placeholder="Cozy wool socks, pour-over coffee gear, board games, mystery novels..."
                value={myWishlist.ideas}
                onChange={(e) => setMyWishlist((w) => ({ ...w, ideas: e.target.value }))}
                maxLength={1500}
              />
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="wish-sizes">Sizes / Favorite Colors</label>
                <input
                  id="wish-sizes"
                  className="input"
                  type="text"
                  placeholder="e.g. Medium top, US 9 shoe, forest green"
                  value={myWishlist.sizes}
                  onChange={(e) => setMyWishlist((w) => ({ ...w, sizes: e.target.value }))}
                  maxLength={300}
                />
              </div>

              <div className="field">
                <label htmlFor="wish-avoid">Allergies or Things to Avoid</label>
                <input
                  id="wish-avoid"
                  className="input"
                  type="text"
                  placeholder="e.g. No peanuts, no scented candles"
                  value={myWishlist.avoid}
                  onChange={(e) => setMyWishlist((w) => ({ ...w, avoid: e.target.value }))}
                  maxLength={500}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="wish-links">Optional Wishlist Links</label>
              <input
                id="wish-links"
                className="input"
                type="text"
                placeholder="https://..."
                value={myWishlist.links}
                onChange={(e) => setMyWishlist((w) => ({ ...w, links: e.target.value }))}
                maxLength={1000}
              />
            </div>

            <button className="btn btn-primary" type="submit" disabled={savingWish}>
              <Save size={16} /> {savingWish ? 'Saving...' : 'Save My Wishlist'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
