// Local-First IndexedDB Store + Per-Item Merge Engine for NC Khata

import { APP_CONFIG } from '../config.js';

const DB_NAME = 'nckhata_vault_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => { dbPromise = null; };
      db.onversionchange = () => {
        try { db.close(); } catch {}
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB blocked'));
    };
  });
  return dbPromise;
}

export async function idbGet(key, fallback = null) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? req.result : fallback);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return fallback;
  }
}

export async function idbSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function utf8Bytes(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const arr = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) arr[i] = encoded.charCodeAt(i);
  return arr;
}

function sha256Utf8Hex(str) {
  const bytes = utf8Bytes(str);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  const bitLen = bytes.length * 8;
  const totalLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e;
      e = (d + temp1) >>> 0;
      d = c; c = b; b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map((x) => x.toString(16).padStart(8, '0')).join('');
}

export function safeClone(obj) {
  if (typeof structuredClone === 'function') {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj));
}

export function roundMoney(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) || Math.abs(r) < 0.005 ? 0 : r;
}

export function safeIsoDate(val) {
  if (val) {
    const ms = Date.parse(String(val));
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return new Date().toISOString();
}

export function isValidAvatarUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  if (url.length <= 350000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return true;
  }
  return url.length <= 512 && /^https:\/\/lh[0-9a-z-]*\.googleusercontent\.com\/[^\s"'<>]+$/i.test(url);
}

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex) {
  const clean = String(hex || '').trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constTimeEq(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hex(raw, saltBytes, iterations) {
  const key = await crypto.subtle.importKey(
    'raw',
    utf8Bytes(raw),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    key,
    256
  );
  return bytesToHex(bits);
}

export async function hashAppPassword(plainText) {
  const raw = String(plainText || '');
  if (!raw) return '';
  const salted = `nckhata_salt_${raw}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const buf = utf8Bytes(salted);
      const digest = await crypto.subtle.digest('SHA-256', buf);
      return bytesToHex(digest);
    } catch {
      // Fallback below produces identical SHA-256 hex digest
    }
  }
  return sha256Utf8Hex(salted);
}

export async function hashSecretPBKDF2(plainText, iterations = 100000) {
  const raw = String(plainText || '');
  if (!raw) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.getRandomValues === 'function') {
    try {
      const salt = new Uint8Array(16);
      crypto.getRandomValues(salt);
      const hashHex = await derivePbkdf2Hex(raw, salt, iterations);
      return `pbkdf2$${iterations}$${bytesToHex(salt)}$${hashHex}`;
    } catch {
      // Fall back to SHA-256 helper if SubtleCrypto PBKDF2 is unavailable
    }
  }
  return hashAppPassword(raw);
}

export async function verifySecretHash(plainText, storedHash) {
  const raw = String(plainText || '');
  const stored = String(storedHash || '');
  if (!raw || !stored) return false;
  if (stored.startsWith('pbkdf2$')) {
    const parts = stored.split('$');
    if (parts.length !== 4) return false;
    const iters = parseInt(parts[1], 10);
    const salt = hexToBytes(parts[2]);
    const expectedHex = parts[3];
    if (!Number.isFinite(iters) || iters < 1000 || iters > 2000000 || !salt || !expectedHex) {
      return false;
    }
    try {
      const derived = await derivePbkdf2Hex(raw, salt, iters);
      return constTimeEq(derived, expectedHex);
    } catch {
      return false;
    }
  }
  const legacy = await hashAppPassword(raw);
  return constTimeEq(legacy, stored);
}

export function createInitialVault(mode = 'business') {
  const now = Date.now();
  return {
    version: 1,
    updatedAt: now,
    transactions: [],
    customers: [],
    alerts: [],
    profile: {
      shopName: '',
      shopAddress: '',
      shopPhone: '',
      avatar: '',
      avatarRemoved: false,
      customBgColor: '',
      accountMode: mode || null,
      appPasswordHash: '',
      updatedAt: 0
    }
  };
}

export function compressAvatarFile(file, maxDim = 256, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('কোনো ছবি নির্বাচন করা হয়নি'));
      return;
    }
    if (typeof file.size === 'number' && file.size > 10 * 1024 * 1024) {
      reject(new Error('ছবির সাইজ ১০ এমবি-র কম হতে হবে'));
      return;
    }
    const useObjectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
    const img = new Image();
    let objectUrl = '';
    const cleanup = () => {
      if (objectUrl) {
        try { URL.revokeObjectURL(objectUrl); } catch {}
        objectUrl = '';
      }
    };
    img.onerror = () => {
      cleanup();
      reject(new Error('অবৈধ ছবি ফরম্যাট'));
    };
    img.onload = () => {
      try {
        if (!img.width || !img.height) {
          throw new Error('অবৈধ ছবি সাইজ');
        }
        const size = Math.min(img.width, img.height);
        const sx = Math.round((img.width - size) / 2);
        const sy = Math.round((img.height - size) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = maxDim;
        canvas.height = maxDim;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, size, size, 0, 0, maxDim, maxDim);
        let out = canvas.toDataURL('image/webp', quality);
        if (!out.startsWith('data:image/webp')) {
          out = canvas.toDataURL('image/jpeg', quality);
        }
        cleanup();
        resolve(out);
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('ছবি প্রসেস করা যায়নি'));
      }
    };
    if (useObjectUrl) {
      objectUrl = URL.createObjectURL(file);
      img.src = objectUrl;
    } else {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('ছবি পড়া যায়নি'));
      reader.onload = () => { img.src = reader.result; };
      reader.readAsDataURL(file);
    }
  });
}

function mergeCollection(localArr = [], remoteArr = []) {
  const map = new Map();
  for (const item of localArr) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const rItem of remoteArr) {
    if (!rItem || !rItem.id) continue;
    const existing = map.get(rItem.id);
    if (!existing || (rItem.updatedAt || 0) > (existing.updatedAt || 0)) {
      map.set(rItem.id, rItem);
    }
  }
  return Array.from(map.values());
}

function mergeCustomers(localArr = [], remoteArr = []) {
  const map = new Map();
  for (const c of localArr) {
    if (c && c.id) map.set(c.id, c);
  }
  for (const rCust of remoteArr) {
    if (!rCust || !rCust.id) continue;
    const lCust = map.get(rCust.id);
    if (!lCust) {
      map.set(rCust.id, rCust);
      continue;
    }
    const base = (rCust.updatedAt || 0) > (lCust.updatedAt || 0) ? rCust : lCust;
    const mergedEntries = mergeCollection(lCust.entries || [], rCust.entries || []).sort((a, b) => {
      const tA = new Date(a.created_at || 0).getTime() || 0;
      const tB = new Date(b.created_at || 0).getTime() || 0;
      if (tB !== tA) return tB - tA;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    map.set(rCust.id, {
      ...base,
      entries: mergedEntries,
      updatedAt: Math.max(lCust.updatedAt || 0, rCust.updatedAt || 0)
    });
  }
  return Array.from(map.values());
}

function sortDescByCreated(arr) {
  return [...arr].sort((a, b) => {
    const tA = new Date(a.created_at || 0).getTime() || 0;
    const tB = new Date(b.created_at || 0).getTime() || 0;
    if (tB !== tA) return tB - tA;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

export function mergeVaultStates(localVault, remoteVault) {
  if (!remoteVault || typeof remoteVault !== 'object') return localVault;
  if (!localVault || typeof localVault !== 'object') return remoteVault;

  const lProf = localVault.profile || { shopName: '', shopAddress: '', shopPhone: '', avatar: '', avatarRemoved: false, customBgColor: '', accountMode: null, appPasswordHash: '', updatedAt: 0 };
  const rProf = remoteVault.profile || { shopName: '', shopAddress: '', shopPhone: '', avatar: '', avatarRemoved: false, customBgColor: '', accountMode: null, appPasswordHash: '', updatedAt: 0 };
  const newerProf = (rProf.updatedAt || 0) > (lProf.updatedAt || 0) ? rProf : lProf;
  const rawAvatar = newerProf.avatar || '';

  // Never allow accountMode or appPasswordHash to be lost during merge
  const mergedProfile = {
    ...newerProf,
    avatar: isValidAvatarUrl(rawAvatar) ? rawAvatar : '',
    avatarRemoved: Boolean(newerProf.avatarRemoved),
    customBgColor: newerProf.customBgColor || '',
    accountMode: newerProf.accountMode || rProf.accountMode || lProf.accountMode || null,
    appPasswordHash: newerProf.appPasswordHash || rProf.appPasswordHash || lProf.appPasswordHash || ''
  };

  return {
    version: 1,
    updatedAt: Math.max(localVault.updatedAt || 0, remoteVault.updatedAt || 0, Date.now()),
    transactions: sortDescByCreated(mergeCollection(localVault.transactions, remoteVault.transactions)),
    customers: mergeCustomers(localVault.customers, remoteVault.customers),
    alerts: sortDescByCreated(mergeCollection(localVault.alerts || [], remoteVault.alerts || [])).slice(0, 40),
    profile: mergedProfile
  };
}

export function hasNewerRemoteItems(localVault, remoteVault) {
  if (!remoteVault || typeof remoteVault !== 'object') return false;
  if (!localVault || typeof localVault !== 'object') return true;
  if ((remoteVault.profile?.updatedAt || 0) > (localVault.profile?.updatedAt || 0)) {
    return true;
  }
  const cols = ['transactions', 'customers', 'alerts'];
  for (const key of cols) {
    const lMap = new Map();
    for (const item of localVault[key] || []) {
      if (item?.id) lMap.set(item.id, item);
    }
    for (const rItem of remoteVault[key] || []) {
      if (!rItem?.id) continue;
      const lItem = lMap.get(rItem.id);
      if (!lItem || (rItem.updatedAt || 0) > (lItem.updatedAt || 0)) {
        return true;
      }
      if (key === 'customers') {
        const lEntryMap = new Map();
        for (const le of lItem.entries || []) {
          if (le?.id) lEntryMap.set(le.id, le.updatedAt || 0);
        }
        for (const re of rItem.entries || []) {
          if (!re?.id) continue;
          const localEntryTs = lEntryMap.get(re.id);
          if (localEntryTs === undefined || (re.updatedAt || 0) > localEntryTs) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export async function loadLocalVault() {
  const saved = await idbGet('vault_data', null);
  if (saved && Array.isArray(saved.transactions) && Array.isArray(saved.customers)) {
    if (!Array.isArray(saved.alerts)) saved.alerts = [];
    if (!saved.profile) {
      saved.profile = {
        shopName: '',
        shopAddress: '',
        shopPhone: '',
        avatar: '',
        avatarRemoved: false,
        customBgColor: '',
        accountMode: null,
        appPasswordHash: '',
        updatedAt: 0
      };
    } else {
      saved.profile.avatar = isValidAvatarUrl(saved.profile.avatar) ? saved.profile.avatar : '';
      saved.profile.avatarRemoved = Boolean(saved.profile.avatarRemoved);
      saved.profile.customBgColor = String(saved.profile.customBgColor || '');
    }
    return saved;
  }
  const initial = createInitialVault(null);
  await idbSet('vault_data', initial);
  return initial;
}

export async function saveLocalVault(vault) {
  vault.updatedAt = Date.now();
  await idbSet('vault_data', vault);
  return vault;
}

function clampBackupAmount(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return roundMoney(Math.min(n, 1e12));
}

export function validateAndNormalizeBackupJson(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.transactions) || !Array.isArray(raw.customers)) {
    throw new Error('অবৈধ ব্যাকআপ ফাইল! সঠিক NC Khata JSON ফাইল দিন।');
  }
  const now = Date.now();
  const transactions = sortDescByCreated(raw.transactions
    .filter((tx) => tx && typeof tx === 'object')
    .map((tx) => ({
      id: String(tx.id || uid()),
      voucher: tx.voucher ? String(tx.voucher) : undefined,
      type: tx.type === 'income' ? 'income' : 'expense',
      amount: clampBackupAmount(tx.amount),
      pm: ['cash', 'bkash', 'nagad', 'bank'].includes(tx.pm) ? tx.pm : 'cash',
      category: String(tx.category || (tx.type === 'income' ? 'General Income' : 'General Expense')),
      note: String(tx.note || ''),
      created_at: safeIsoDate(tx.created_at),
      updatedAt: Number.isFinite(Number(tx.updatedAt)) ? Number(tx.updatedAt) : now,
      deleted: Boolean(tx.deleted)
    })));

  const customers = raw.customers
    .filter((c) => c && typeof c === 'object' && String(c.name || '').trim())
    .map((c) => ({
      id: String(c.id || uid()),
      name: String(c.name).trim(),
      role: ['customer', 'supplier', 'person'].includes(c.role) ? c.role : 'customer',
      contact: String(c.contact || ''),
      entries: Array.isArray(c.entries)
        ? sortDescByCreated(c.entries
            .filter((e) => e && typeof e === 'object')
            .map((e) => ({
              id: String(e.id || uid()),
              type: e.type === 'paymentReceived' ? 'paymentReceived' : 'bakiGiven',
              pm: ['cash', 'bkash', 'nagad', 'bank'].includes(e.pm) ? e.pm : 'cash',
              amount: clampBackupAmount(e.amount),
              note: String(e.note || ''),
              ...(e.linkedTxId ? { linkedTxId: String(e.linkedTxId) } : {}),
              created_at: safeIsoDate(e.created_at),
              updatedAt: Number.isFinite(Number(e.updatedAt)) ? Number(e.updatedAt) : now,
              deleted: Boolean(e.deleted)
            })))
        : [],
      updatedAt: Number.isFinite(Number(c.updatedAt)) ? Number(c.updatedAt) : now,
      deleted: Boolean(c.deleted)
    }));

  const alerts = Array.isArray(raw.alerts)
    ? sortDescByCreated(raw.alerts
        .filter((a) => a && typeof a === 'object')
        .map((a) => ({
          id: String(a.id || uid()),
          title: String(a.title || ''),
          subtitle: String(a.subtitle || ''),
          created_at: safeIsoDate(a.created_at),
          updatedAt: Number.isFinite(Number(a.updatedAt)) ? Number(a.updatedAt) : now,
          deleted: Boolean(a.deleted)
        }))).slice(0, 40)
    : [];

  const rProf = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
  const profAvatar = isValidAvatarUrl(rProf.avatar) ? rProf.avatar : '';
  return {
    version: 1,
    updatedAt: now,
    transactions,
    customers,
    alerts,
    profile: {
      shopName: String(rProf.shopName || ''),
      shopAddress: String(rProf.shopAddress || ''),
      shopPhone: String(rProf.shopPhone || ''),
      avatar: profAvatar,
      avatarRemoved: Boolean(rProf.avatarRemoved),
      customBgColor: String(rProf.customBgColor || ''),
      accountMode: rProf.accountMode || null,
      appPasswordHash: String(rProf.appPasswordHash || ''),
      updatedAt: Number.isFinite(Number(rProf.updatedAt)) ? Number(rProf.updatedAt) : 0
    }
  };
}

export async function loadAppSettings() {
  const defaults = {
    isDark: true,
    isBangla: true,
    customBgColor: '',
    hideBalances: false,
    appPinEnabled: false,
    appPinHash: '',
    pinFailCount: 0,
    pinLockedUntil: 0,
    authProvider: null, // 'telegram' | 'google' | 'both' | 'local' | null
    accountMode: null, // 'personal' | 'business' | null (locked once chosen)
    needsModeSelection: false,
    linkingFromLocal: false,
    pendingPasswordHash: '',
    telegramUser: null,
    googleUser: null,
    googleDriveFileId: null,
    tgApiId: APP_CONFIG.TG_API_ID,
    tgApiHash: APP_CONFIG.TG_API_HASH,
    tgChannelId: null,
    tgVaultMsgId: null,
    lastSyncAt: null
  };
  const saved = await idbGet('app_settings', {});
  return {
    ...defaults,
    ...saved,
    tgApiId: APP_CONFIG.TG_API_ID || saved.tgApiId || '',
    tgApiHash: APP_CONFIG.TG_API_HASH || saved.tgApiHash || ''
  };
}

export async function saveAppSettings(settings) {
  await idbSet('app_settings', settings);
  return settings;
}
