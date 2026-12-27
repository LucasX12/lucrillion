// Shared by the page, lock.mjs and test.mjs. No answers live here.
(() => {
  const POINTS = [10, 15, 30, 60, 85, 100];
  const b64 = bytes => btoa(String.fromCharCode(...bytes));
  const unb64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

  async function key(password, salt) {
    const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, raw,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function lock(data, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt), new TextEncoder().encode(JSON.stringify(data)));
    // Built byte by byte: spreading a large array into fromCharCode overflows the stack.
    let text = '';
    for (const byte of new Uint8Array(sealed)) text += String.fromCharCode(byte);
    return { salt: b64(salt), iv: b64(iv), data: btoa(text) };
  }

  // Rejects when the password is wrong: AES-GCM authenticates what it decrypts.
  async function unlock(vault, password) {
    const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.iv) }, await key(password, unb64(vault.salt)), unb64(vault.data));
    return JSON.parse(new TextDecoder().decode(open));
  }

  const clean = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/\$/g, 's').replace(/¥/g, 'y').replace(/÷/g, 'divide').replace(/=/g, 'equals').replace(/^\s*(the|an?)\s+/, '').replace(/[^\p{L}\p{N}]/gu, '');

  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i), before;
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) {
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
      }
      before = row; row = next;
    }
    return row[b.length];
  }

  // "Name / Nickname" is one answer with two accepted spellings; the first is shown.
  const list = prompt => Object.entries(prompt.answers).flatMap(([points, names]) => names.map(entry => ({
    points: +points, name: entry.split(' / ')[0].trim(), spellings: entry.split(' / ').map(clean), titles: entry.split(' / '),
    words: [...new Set(entry.split(/[\s/-]+/).map(clean))].filter(w => w.length > 3) })));

  const digits = text => text.replace(/\P{N}/gu, '');
  const slack = length => length < 4 ? 0 : length < 6 ? 1 : length < 9 ? 2 : 3;

  // How many typos apart two spellings are, or Infinity when they are not the same word.
  function gap(a, b) {
    const size = Math.min(a.length, b.length), d = distance(a, b);
    // People rarely miss the first letter, and it is what tells short names apart.
    return d > slack(size) || digits(a) !== digits(b) || (a[0] !== b[0] && (d > 1 || size < 6)) ? Infinity : d;
  }

  const FILLER = new Set(['the', 'an', 'of', 'to', 'and', 'in', 'on', 'for', 'my', 'me', 'by', 'who', 'is', 'it', 'no', 'album']);
  const keywords = text => text.split(/[^\p{L}\p{M}\p{N}']+/u).map(clean).filter(w => (w.length > 1 || /\p{N}/u.test(w)) && !FILLER.has(w));

  // For titles people half remember: most of the words is enough, in any order and with extra words around them.
  function halfRemembered(all, guess) {
    const typed = keywords(guess), has = (words, word) => words.some(w => gap(w, word) < Infinity);
    const share = title => {
      const words = keywords(title), hits = words.filter(w => has(typed, w)).length;
      if (hits === words.length && words.join('').length > 2) return 1;
      return hits > 1 && (hits / words.length >= .6 || typed.every(w => has(words, w))) ? hits / words.length : 0;
    };
    const ranked = all.map(a => [Math.max(...a.titles.map(share)), a]).sort((a, b) => b[0] - a[0]);
    return ranked[0][0] > (ranked[1]?.[0] ?? 0) ? ranked[0][1] : null;
  }

  function findAnswer(prompt, guess) {
    // Words that never change the answer.
    const typed = clean((prompt.ignore ?? []).reduce((text, word) => text.replaceAll(word, ' '), guess.toLowerCase()));
    if (!typed) return null;
    const all = list(prompt);
    const exact = all.find(a => a.spellings.includes(typed));
    if (exact) return exact;
    // Real names that sit a typo or two away from an answer but are wrong.
    if (prompt.not?.some(name => clean(name) === typed)) return null;
    let best = null, far = Infinity;
    for (const a of all) {
      // One word is enough when no other answer uses it, like a surname.
      const own = a.words.filter(w => !all.some(b => b !== a && b.words.includes(w)));
      for (const s of [...a.spellings, ...own]) {
        const d = gap(typed, s);
        if (d < far) { far = d; best = a; }
      }
    }
    return best ?? (prompt.loose ? halfRemembered(all, guess) : null);
  }

  function problems(data) {
    const found = [];
    if (!data.prompts?.length) found.push('no prompts');
    (data.prompts ?? []).forEach((p, i) => {
      const at = `prompt ${i + 1}`;
      if (!p.prompt?.trim()) found.push(`${at}: the question is empty`);
      for (const k of Object.keys(p.answers ?? {})) if (!POINTS.includes(+k)) found.push(`${at}: ${k} is not one of ${POINTS.join(', ')}`);
      const seen = new Set(), all = list({ answers: p.answers ?? {} });
      if (!all.length) found.push(`${at}: no answers yet`);
      for (const a of all) for (const s of new Set(a.spellings)) {
        if (!s) found.push(`${at}: blank answer or spelling in "${a.name}"`);
        else if (seen.has(s)) found.push(`${at}: "${s}" is listed twice`);
        seen.add(s);
      }
      for (const name of p.not ?? []) if (seen.has(clean(name))) found.push(`${at}: "${name}" is both an answer and blocked`);
    });
    return found;
  }

  globalThis.Core = { POINTS, lock, unlock, findAnswer, problems };
})();
