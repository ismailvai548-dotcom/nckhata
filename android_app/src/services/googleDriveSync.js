// Google OAuth + Hidden Drive App Data Folder (drive.appdata) Backup Service for NC Khata

import { APP_CONFIG } from '../config.js';
import { mergeVaultStates, validateAndNormalizeBackupJson } from './localDb.js';

const VAULT_FILE_NAME = 'nckhata-vault-v1.json';
const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const GOOGLE_SCOPES = `openid email profile ${DRIVE_APPDATA_SCOPE}`;
const MISSING_DRIVE_SCOPE_MSG = 'Google Drive ব্যাকআপের পারমিশন টিক দেওয়া হয়নি! আবার "Google দিয়ে এগিয়ে যান" চেপে Google-এর স্ক্রিনে Google Drive বক্সে টিক (✓) দিয়ে Continue চাপুন।';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let cachedToken = '';
let cachedTokenExpiresAt = 0;
let cachedEmail = '';
let gsiLoadPromise = null;
let nativeSeq = 0;
const pendingNativeCallbacks = new Map();

if (typeof window !== 'undefined') {
  window.__ncKhataNativeGoogleCallback = (cbId, token, email, error) => {
    const entry = pendingNativeCallbacks.get(cbId);
    if (!entry) return;
    pendingNativeCallbacks.delete(cbId);
    clearTimeout(entry.timer);
    if (error) {
      entry.reject(error);
    } else {
      entry.resolve({ token: String(token || ''), email: String(email || '') });
    }
  };
}

function hasNativeGoogleBridge() {
  return Boolean(
    typeof window !== 'undefined' &&
    window.NCKhataNative &&
    typeof window.NCKhataNative.hasNativeGoogleAuth === 'function' &&
    window.NCKhataNative.hasNativeGoogleAuth()
  );
}

export function isGoogleAuthConfigured() {
  return hasNativeGoogleBridge() || Boolean(APP_CONFIG.GOOGLE_WEB_CLIENT_ID);
}

function loadGoogleGsiScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is unavailable in this environment.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google);
  }
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      gsiLoadPromise = null;
      reject(new Error('Google লগইন স্ক্রিপ্ট লোড হতে সময় বেশি নিচ্ছে। ইন্টারনেট সংযোগ দেখুন।'));
    }, 15000);

    const onReady = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (window.google?.accounts?.oauth2) {
        resolve(window.google);
      } else {
        gsiLoadPromise = null;
        reject(new Error('Google Identity সার্ভিস পাওয়া যায়নি।'));
      }
    };

    const onError = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      gsiLoadPromise = null;
      reject(new Error('Google লগইন স্ক্রিপ্ট লোড করা যায়নি। ইন্টারনেট বা অ্যাড-ব্লকার পরীক্ষা করুন।'));
    };

    if (existing) {
      existing.addEventListener('load', onReady, { once: true });
      existing.addEventListener('error', onError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = onReady;
    script.onerror = onError;
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

function requestNativeGoogleToken({ email = '', interactive = false } = {}) {
  return new Promise((resolve, reject) => {
    const cbId = `gcb_${++nativeSeq}_${Date.now()}`;
    const timer = setTimeout(() => {
      pendingNativeCallbacks.delete(cbId);
      reject(new Error(interactive ? 'Google লগইন সময়সীমা শেষ হয়েছে।' : 'GOOGLE_REAUTH_REQUIRED'));
    }, interactive ? 90000 : 20000);

    pendingNativeCallbacks.set(cbId, {
      timer,
      resolve: ({ token, email: resolvedEmail }) => {
        if (!token) {
          reject(new Error(interactive ? 'Google অ্যাক্সেস টোকেন পাওয়া যায়নি।' : 'GOOGLE_REAUTH_REQUIRED'));
          return;
        }
        resolve({
          accessToken: token,
          email: String(resolvedEmail || email || '').trim(),
          expiresInSec: 3300
        });
      },
      reject: (errCode) => {
        const msg = String(errCode || '');
        if (msg === 'CANCELLED') {
          reject(new Error('Google লগইন বাতিল করা হয়েছে।'));
        } else if (msg === 'MISSING_DRIVE_SCOPE') {
          reject(new Error(MISSING_DRIVE_SCOPE_MSG));
        } else if (msg === 'NEEDS_REAUTH') {
          reject(new Error('GOOGLE_REAUTH_REQUIRED'));
        } else if (msg === 'SUPERSEDED') {
          reject(new Error('নতুন Google লগইন অনুরোধ চালু হয়েছে।'));
        } else {
          reject(new Error(msg || 'Google অনুমোদন ব্যর্থ হয়েছে।'));
        }
      }
    });

    try {
      window.NCKhataNative.requestGoogleAuth(cbId, String(email || '').trim(), Boolean(interactive));
    } catch (err) {
      pendingNativeCallbacks.delete(cbId);
      clearTimeout(timer);
      reject(new Error(String(err?.message || err || 'Native Google bridge error')));
    }
  });
}

async function requestWebGoogleToken({ email = '', interactive = false, forceConsent = false } = {}) {
  const clientId = APP_CONFIG.GOOGLE_WEB_CLIENT_ID;
  if (!clientId) {
    throw new Error('Google Web Client ID কনফিগার করা নেই।');
  }
  if (!navigator.onLine) {
    throw new Error('ইন্টারনেট সংযোগ নেই। অনলাইনে এসে Google দিয়ে চেষ্টা করুন।');
  }

  await loadGoogleGsiScript();

  return new Promise((resolve, reject) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(interactive ? 'Google লগইন সময়সীমা শেষ হয়েছে।' : 'GOOGLE_REAUTH_REQUIRED'));
    }, interactive ? 90000 : 15000);

    const finishOk = (resp) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (resp?.error) {
        if (!interactive) {
          reject(new Error('GOOGLE_REAUTH_REQUIRED'));
        } else if (resp.error === 'access_denied') {
          reject(new Error('Google Drive ব্যাকআপের অনুমতি বাতিল করা হয়েছে।'));
        } else {
          reject(new Error(`Google লগইন ত্রুটি: ${resp.error}`));
        }
        return;
      }
      if (!resp?.access_token) {
        reject(new Error(interactive ? 'Google অ্যাক্সেস টোকেন পাওয়া যায়নি।' : 'GOOGLE_REAUTH_REQUIRED'));
        return;
      }
      const hasDrive =
        (typeof window.google?.accounts?.oauth2?.hasGrantedAllScopes === 'function' &&
          window.google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_APPDATA_SCOPE)) ||
        String(resp.scope || '').includes('drive.appdata');
      if (!hasDrive) {
        reject(new Error(interactive ? MISSING_DRIVE_SCOPE_MSG : 'GOOGLE_REAUTH_REQUIRED'));
        return;
      }
      resolve({
        accessToken: resp.access_token,
        email: String(email || '').trim(),
        expiresInSec: Number(resp.expires_in) || 3300
      });
    };

    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      const errType = String(err?.type || err?.message || '');
      if (!interactive) {
        reject(new Error('GOOGLE_REAUTH_REQUIRED'));
        return;
      }
      if (errType === 'popup_closed') {
        reject(new Error('Google লগইন পপআপ বন্ধ করা হয়েছে।'));
      } else if (errType === 'popup_failed_to_open') {
        reject(new Error('ব্রাউজার পপআপ ব্লক করেছে — পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।'));
      } else {
        reject(new Error(errType || 'Google লগইন ব্যর্থ হয়েছে।'));
      }
    };

    const cleanHint = String(email || '').trim();
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_SCOPES,
      include_granted_scopes: true,
      ...(cleanHint ? { hint: cleanHint } : {}),
      callback: finishOk,
      error_callback: finishErr
    });

    tokenClient.requestAccessToken({
      prompt: interactive ? (forceConsent ? 'select_account consent' : (cleanHint ? '' : 'select_account consent')) : 'none'
    });
  });
}

async function getValidGoogleAccessToken({ email = '', interactive = false, forceRefresh = false, forceConsent = false } = {}) {
  const normEmail = String(email || '').trim().toLowerCase();
  if (forceRefresh) {
    if (hasNativeGoogleBridge() && cachedToken) {
      try {
        window.NCKhataNative.clearGoogleToken(cachedToken);
      } catch {
        // ignore
      }
    }
    cachedToken = '';
    cachedTokenExpiresAt = 0;
    cachedEmail = '';
  } else if (cachedToken && Date.now() < cachedTokenExpiresAt - 60000) {
    if (!normEmail || !cachedEmail || cachedEmail === normEmail) {
      return cachedToken;
    }
  }

  const res = hasNativeGoogleBridge()
    ? await requestNativeGoogleToken({ email, interactive })
    : await requestWebGoogleToken({ email, interactive, forceConsent });

  if (!hasNativeGoogleBridge() && normEmail) {
    const uRes = await fetch(USERINFO_URL, {
      headers: { Authorization: `Bearer ${res.accessToken}` }
    });
    if (uRes.ok) {
      const uInfo = await uRes.json();
      const actualEmail = String(uInfo?.email || '').trim().toLowerCase();
      if (actualEmail && actualEmail !== normEmail) {
        cachedToken = '';
        cachedTokenExpiresAt = 0;
        cachedEmail = '';
        throw new Error(`ভুল Google অ্যাকাউন্ট (${uInfo.email}) নির্বাচন করা হয়েছে! অনুগ্রহ করে ${email} অ্যাকাউন্টটি সিলেক্ট করুন অথবা সেটিংস থেকে আগের Google অ্যাকাউন্ট বিচ্ছিন্ন করুন।`);
      }
    }
  }

  cachedToken = res.accessToken;
  cachedEmail = (res.email || normEmail).toLowerCase();
  cachedTokenExpiresAt = Date.now() + Math.max(120, Number(res.expiresInSec) || 3300) * 1000;
  return cachedToken;
}

async function driveFetch(url, options = {}, { email = '', interactive = false } = {}) {
  let token = await getValidGoogleAccessToken({ email, interactive });
  const runRequest = (bearer) =>
    fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${bearer}`
      }
    });

  let res = await runRequest(token);
  if (res.status === 401) {
    token = await getValidGoogleAccessToken({ email, interactive, forceRefresh: true });
    res = await runRequest(token);
  }

  if (!res.ok) {
    let errText = `Google Drive HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      const apiMsg = errJson?.error?.message;
      if (apiMsg) errText = apiMsg;
    } catch {
      // ignore parse failure
    }
    if (res.status === 403 && /insufficient|scope/i.test(errText)) {
      signOutGoogle();
      const scopeErr = new Error('Google Drive ব্যাকআপের পারমিশন (drive.appdata) পাওয়া যায়নি। আবার Google দিয়ে লগইন করে Drive বক্সে টিক (✓) দিন (এবং Google Cloud Console → Data Access-এ drive.appdata সেভ আছে কি না দেখুন)।');
      scopeErr.status = 403;
      throw scopeErr;
    }
    const err = new Error(errText);
    err.status = res.status;
    throw err;
  }

  return res;
}

async function listDriveVaultFiles({ email = '', interactive = false } = {}) {
  const q = encodeURIComponent(`name='${VAULT_FILE_NAME}' and trashed=false`);
  const fields = encodeURIComponent('files(id,name,modifiedTime)');
  const url = `${DRIVE_FILES_URL}?spaces=appDataFolder&q=${q}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=10`;
  const res = await driveFetch(url, { method: 'GET' }, { email, interactive });
  const data = await res.json();
  return Array.isArray(data?.files) ? data.files.filter((f) => f?.id) : [];
}

async function deleteDriveFileSilently(fileId, { email = '', interactive = false } = {}) {
  if (!fileId) return;
  try {
    await driveFetch(
      `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}`,
      { method: 'DELETE' },
      { email, interactive }
    );
  } catch {
    // Best-effort cleanup of duplicate appDataFolder vault files
  }
}

export async function signInWithGoogle(hintEmail = '') {
  const cleanHint = String(hintEmail || '').trim().toLowerCase();
  if (!cleanHint || cachedEmail !== cleanHint) {
    if (hasNativeGoogleBridge() && cachedToken) {
      try {
        window.NCKhataNative.clearGoogleToken(cachedToken);
      } catch {
        // ignore
      }
    }
    cachedToken = '';
    cachedTokenExpiresAt = 0;
    cachedEmail = '';
  }

  const token = await getValidGoogleAccessToken({ email: hintEmail, interactive: true, forceConsent: true });
  const res = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    throw new Error('Google প্রোফাইল তথ্য পড়া যায়নি।');
  }
  const info = await res.json();
  const email = String(info?.email || hintEmail || '').trim();
  const name = String(info?.name || email.split('@')[0] || 'Google User').trim();
  const avatar = String(info?.picture || '').trim();
  if (email) {
    cachedEmail = email.toLowerCase();
  }
  return {
    id: String(info?.sub || email || 'google'),
    name,
    email,
    avatar
  };
}

export function signOutGoogle() {
  if (hasNativeGoogleBridge() && cachedToken) {
    try {
      window.NCKhataNative.clearGoogleToken(cachedToken);
    } catch {
      // ignore
    }
  }
  cachedToken = '';
  cachedTokenExpiresAt = 0;
  cachedEmail = '';
}

export async function pullFromGoogleDriveVault(_knownFileId = null, { email = '', interactive = false } = {}) {
  const files = await listDriveVaultFiles({ email, interactive });
  if (files.length === 0) {
    return { fileId: null, vault: null, duplicateFileIds: [] };
  }

  const primaryId = files[0].id;
  const duplicateFileIds = files.slice(1).map((f) => f.id);
  let mergedVault = null;

  for (let i = 0; i < files.length; i++) {
    const fId = files[i].id;
    try {
      const res = await driveFetch(
        `${DRIVE_FILES_URL}/${encodeURIComponent(fId)}?alt=media`,
        { method: 'GET' },
        { email, interactive }
      );
      const text = await res.text();
      if (!text || !text.trim()) continue;
      const parsed = JSON.parse(text);
      const normalized = validateAndNormalizeBackupJson(parsed);
      mergedVault = mergedVault ? mergeVaultStates(mergedVault, normalized) : normalized;
    } catch (err) {
      if (err?.status === 404) continue;
      if (i === 0 && files.length === 1) throw err;
    }
  }

  return { fileId: primaryId, vault: mergedVault, duplicateFileIds };
}

export async function pushToGoogleDriveVault(vaultObj, knownFileId = null, { email = '', interactive = false, duplicateFileIds = [] } = {}) {
  let fileId = knownFileId || null;
  const extraDuplicates = new Set(Array.isArray(duplicateFileIds) ? duplicateFileIds.filter(Boolean) : []);

  if (!fileId) {
    const files = await listDriveVaultFiles({ email, interactive });
    fileId = files[0]?.id || null;
    for (let i = 1; i < files.length; i++) {
      if (files[i]?.id) extraDuplicates.add(files[i].id);
    }
  }

  const jsonBody = JSON.stringify(vaultObj);
  let savedFileId = null;

  if (fileId) {
    try {
      const patchRes = await driveFetch(
        `${DRIVE_UPLOAD_URL}/${encodeURIComponent(fileId)}?uploadType=media&fields=id`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json; charset=UTF-8' },
          body: jsonBody
        },
        { email, interactive }
      );
      const patched = await patchRes.json();
      savedFileId = patched?.id || fileId;
    } catch (err) {
      if (err?.status !== 404) {
        throw err;
      }
    }
  }

  if (!savedFileId) {
    const boundary = `nckhata_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const metadata = JSON.stringify({
      name: VAULT_FILE_NAME,
      parents: ['appDataFolder']
    });
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadata,
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      jsonBody,
      `--${boundary}--`
    ].join('\r\n');

    const createRes = await driveFetch(
      `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id`,
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipartBody
      },
      { email, interactive }
    );
    const created = await createRes.json();
    savedFileId = created?.id || null;
  }

  if (savedFileId && extraDuplicates.size > 0) {
    for (const dupId of extraDuplicates) {
      if (dupId && dupId !== savedFileId) {
        await deleteDriveFileSilently(dupId, { email, interactive });
      }
    }
  }

  return { fileId: savedFileId };
}
