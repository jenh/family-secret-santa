/**
 * Normalize an email address for consistent matching.
 * @param {string} email
 * @returns {string}
 */
export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

/**
 * Generate a URL-safe cryptographically random token/ID.
 * @param {number} byteLength
 * @returns {string}
 */
export function generateRandomToken(byteLength = 16) {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Build an sms: URI prefilled with an invite message.
 * @param {string} phone
 * @param {string} body
 * @returns {string}
 */
export function buildSmsHref(phone, body) {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '');
  const encodedBody = encodeURIComponent(body);
  return cleaned ? `sms:${cleaned}?&body=${encodedBody}` : `sms:?&body=${encodedBody}`;
}

/**
 * Shuffle an array in place using Fisher-Yates and crypto.getRandomValues when available.
 * @template T
 * @param {T[]} items
 * @returns {T[]}
 */
function shuffleInPlace(items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    let j;
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      j = buf[0] % (i + 1);
    } else {
      j = Math.floor(Math.random() * (i + 1));
    }
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * Compute a valid Secret Santa derangement respecting self-exclusion and custom exclusions.
 * Uses randomized Minimum Remaining Values (MRV) backtracking so any solvable constraint graph succeeds.
 *
 * @param {Array<{ id: string, name: string, excludedIds?: string[], isParticipating?: boolean }>} participants
 * @returns {{ ok: true, assignments: Array<{ giverId: string, giverName: string, recipientId: string, recipientName: string }> } | { ok: false, error: string }}
 */
export function generateSecretSantaDraw(participants) {
  const pool = participants
    .filter((p) => p.isParticipating !== false)
    .map((p) => ({
      id: String(p.id || '').trim(),
      name: String(p.name || '').trim(),
      excluded: new Set((p.excludedIds || []).map((id) => String(id).trim())),
    }))
    .filter((p) => p.id && p.name);

  const seenIds = new Set();
  for (const person of pool) {
    if (seenIds.has(person.id)) {
      return { ok: false, error: `Duplicate participant ID found: ${person.id}` };
    }
    seenIds.add(person.id);
  }

  if (pool.length < 2) {
    return { ok: false, error: 'At least 2 participating family members are needed to draw names.' };
  }

  const candidatesByGiver = new Map();
  for (const giver of pool) {
    const valid = pool.filter(
      (recipient) => recipient.id !== giver.id && !giver.excluded.has(recipient.id)
    );
    if (valid.length === 0) {
      return {
        ok: false,
        error: `${giver.name} has no eligible recipients left after exclusions.`,
      };
    }
    candidatesByGiver.set(giver.id, shuffleInPlace(valid));
  }

  const givers = shuffleInPlace([...pool]).sort(
    (a, b) => candidatesByGiver.get(a.id).length - candidatesByGiver.get(b.id).length
  );

  const usedRecipients = new Set();
  const chosen = new Array(givers.length);

  function backtrack(index) {
    if (index === givers.length) {
      return true;
    }

    const giver = givers[index];
    const options = candidatesByGiver.get(giver.id);

    for (const recipient of options) {
      if (usedRecipients.has(recipient.id)) {
        continue;
      }
      usedRecipients.add(recipient.id);
      chosen[index] = {
        giverId: giver.id,
        giverName: giver.name,
        recipientId: recipient.id,
        recipientName: recipient.name,
      };

      if (backtrack(index + 1)) {
        return true;
      }

      usedRecipients.delete(recipient.id);
    }

    return false;
  }

  if (!backtrack(0)) {
    return {
      ok: false,
      error: 'No valid Secret Santa pairing exists with the current exclusions. Try relaxing one exclusion.',
    };
  }

  return { ok: true, assignments: chosen };
}
