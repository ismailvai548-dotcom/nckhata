// Direct Client-to-Telegram MTProto Auth & Private Channel Vault Sync (@mtcute/web)

import { BaseTelegramClient, InputMedia } from '@mtcute/web';
import {
  getMe,
  sendCode,
  resendCode,
  signIn,
  signInQr,
  checkPassword,
  getPasswordHint,
  logOut,
  createChannel,
  iterDialogs,
  getHistory,
  getMessages,
  searchMessages,
  getProfilePhotos,
  sendMedia,
  sendText,
  importContacts,
  editMessage,
  pinMessage,
  downloadAsBuffer
} from '@mtcute/web/methods.js';
import { renderSVG } from 'uqr';
import { validateAndNormalizeBackupJson, roundMoney } from './localDb.js';

const VAULT_CHANNEL_TITLE = 'NC Khata Data';
const LEGACY_CHANNEL_TITLE = 'HisabKhata Cloud Vault';
const VAULT_DOC_NAME = 'nckhata-vault-v1.json';
const SESSION_STORAGE_NAME = 'nckhata_tg_mtproto_session';

let tgClient = null;
let currentCreds = { apiId: 0, apiHash: '' };
let pendingPhoneState = null;
let qrAbortController = null;

export async function getTelegramClient(apiId, apiHash) {
  const numericId = Number(apiId);
  if (!numericId || !apiHash || !apiHash.trim()) {
    throw new Error('Telegram API কনফিগার করা নেই');
  }
  if (tgClient && currentCreds.apiId === numericId && currentCreds.apiHash === apiHash.trim()) {
    return tgClient;
  }
  currentCreds = { apiId: numericId, apiHash: apiHash.trim() };
  tgClient = new BaseTelegramClient({
    apiId: numericId,
    apiHash: apiHash.trim(),
    storage: SESSION_STORAGE_NAME,
    updates: false
  });
  return tgClient;
}

async function fetchTelegramAvatarDataUrl(client) {
  try {
    const photos = await getProfilePhotos(client, 'me', { limit: 1 });
    const photo = photos?.[0];
    if (!photo) return '';
    const thumb = photo.thumbnails?.[0] || photo;
    const bytes = await downloadAsBuffer(client, thumb);
    if (!bytes || !bytes.length) return '';
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return `data:image/jpeg;base64,${btoa(binary)}`;
  } catch {
    return '';
  }
}

function formatUserProfile(user, avatar = '') {
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Telegram User';
  return {
    provider: 'telegram',
    id: String(user.id),
    name: fullName,
    handle: user.username ? `@${user.username}` : (user.phoneNumber ? `+${user.phoneNumber}` : ''),
    phone: user.phoneNumber ? `+${user.phoneNumber}` : '',
    avatar: avatar || '',
    email: ''
  };
}

const BN_DIGITS_MAP = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };

function normalizePhone(rawPhone) {
  const ascii = String(rawPhone || '').replace(/[০-৯]/g, (ch) => BN_DIGITS_MAP[ch] ?? ch);
  let phone = ascii.trim().replace(/[\s()-]+/g, '');
  if (/^01\d{9}$/.test(phone)) {
    phone = '+88' + phone;
  } else if (/^8801\d{9}$/.test(phone)) {
    phone = '+' + phone;
  }
  return phone;
}

export async function checkExistingTelegramSession(apiId, apiHash) {
  const client = await getTelegramClient(apiId, apiHash);
  try {
    const me = await getMe(client);
    if (me) {
      const avatar = await fetchTelegramAvatarDataUrl(client);
      return formatUserProfile(me, avatar);
    }
  } catch {
    return null;
  }
  return null;
}

export async function sendTelegramLoginCode(apiId, apiHash, rawPhone) {
  const client = await getTelegramClient(apiId, apiHash);
  const phone = normalizePhone(rawPhone);
  if (!phone.startsWith('+') || phone.length < 8) {
    throw new Error('সঠিক ফোন নম্বর লিখুন (যেমন: 017XXXXXXXX বা +88017XXXXXXXX)');
  }

  const res = await sendCode(client, { phone });
  if (res && 'firstName' in res && !('phoneCodeHash' in res)) {
    const avatar = await fetchTelegramAvatarDataUrl(client);
    return { alreadyLoggedIn: true, user: formatUserProfile(res, avatar), phone };
  }

  const emailPattern = res.raw?.type?._ === 'auth.sentCodeTypeEmailCode'
    ? res.raw.type.emailPattern
    : '';

  pendingPhoneState = {
    phone,
    phoneCodeHash: res.phoneCodeHash,
    deliveryType: res.type,
    nextType: res.nextType,
    emailPattern
  };

  return {
    alreadyLoggedIn: false,
    phone,
    deliveryType: res.type,
    nextType: res.nextType,
    emailPattern,
    length: res.length || 5
  };
}

export async function resendTelegramLoginCode(apiId, apiHash) {
  if (!pendingPhoneState) {
    throw new Error('আগে ফোন নম্বর দিয়ে কোড পাঠান');
  }
  const client = await getTelegramClient(apiId, apiHash);
  const res = await resendCode(client, {
    phone: pendingPhoneState.phone,
    phoneCodeHash: pendingPhoneState.phoneCodeHash
  });
  const emailPattern = res.raw?.type?._ === 'auth.sentCodeTypeEmailCode'
    ? res.raw.type.emailPattern
    : '';
  pendingPhoneState = {
    ...pendingPhoneState,
    phoneCodeHash: res.phoneCodeHash,
    deliveryType: res.type,
    nextType: res.nextType,
    emailPattern
  };
  return {
    deliveryType: res.type,
    nextType: res.nextType,
    emailPattern
  };
}

export async function verifyTelegramCode(apiId, apiHash, code) {
  if (!pendingPhoneState) {
    throw new Error('সেশন পাওয়া যায়নি। আবার ফোন নম্বর দিন।');
  }
  const client = await getTelegramClient(apiId, apiHash);
  try {
    const user = await signIn(client, {
      phone: pendingPhoneState.phone,
      phoneCodeHash: pendingPhoneState.phoneCodeHash,
      phoneCode: String(code || '').trim()
    });
    pendingPhoneState = null;
    const avatar = await fetchTelegramAvatarDataUrl(client);
    return { needPassword: false, user: formatUserProfile(user, avatar) };
  } catch (err) {
    const msg = String(err?.message || err?.text || err || '');
    if (err?.name === 'SessionPasswordNeededError' || msg.includes('SESSION_PASSWORD_NEEDED')) {
      let hint = '';
      try {
        hint = (await getPasswordHint(client)) || '';
      } catch {
        // ignore
      }
      return { needPassword: true, hint };
    }
    throw new Error(translateTelegramError(msg));
  }
}

export async function verifyTelegram2FA(apiId, apiHash, password) {
  const client = await getTelegramClient(apiId, apiHash);
  try {
    const user = await checkPassword(client, password);
    pendingPhoneState = null;
    const avatar = await fetchTelegramAvatarDataUrl(client);
    return formatUserProfile(user, avatar);
  } catch (err) {
    const msg = String(err?.message || err?.text || err || '');
    throw new Error(translateTelegramError(msg));
  }
}

export async function startTelegramQrLogin(apiId, apiHash, { onQrSvg, onScanned, getPassword }) {
  cancelTelegramQrLogin();
  const client = await getTelegramClient(apiId, apiHash);
  qrAbortController = new AbortController();

  const user = await signInQr(client, {
    abortSignal: qrAbortController.signal,
    onUrlUpdated: (url, expires) => {
      const svg = renderSVG(url, {
        pixelSize: 5,
        border: 2,
        whiteColor: '#ffffff',
        blackColor: '#090a0d'
      });
      onQrSvg(svg, expires);
    },
    onQrScanned: () => {
      if (onScanned) onScanned();
    },
    password: getPassword
  });

  qrAbortController = null;
  const avatar = await fetchTelegramAvatarDataUrl(client);
  return formatUserProfile(user, avatar);
}

export function cancelTelegramQrLogin() {
  if (qrAbortController) {
    try {
      qrAbortController.abort();
    } catch {
      // ignore
    }
    qrAbortController = null;
  }
}

function translateTelegramError(raw) {
  if (raw.includes('PHONE_NUMBER_INVALID')) return 'ফোন নম্বরটি সঠিক নয়।';
  if (raw.includes('PHONE_CODE_INVALID')) return 'কোডটি সঠিক নয়। আবার চেক করুন।';
  if (raw.includes('PHONE_CODE_EXPIRED')) return 'কোডের মেয়াদ শেষ হয়েছে। নতুন কোড পাঠান।';
  if (raw.includes('PASSWORD_HASH_INVALID')) return 'পাসওয়ার্ড ভুল হয়েছে।';
  if (raw.includes('FLOOD_WAIT')) return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর চেষ্টা করুন।';
  if (raw.includes('API_ID_INVALID')) return 'Telegram API কনফিগারেশন সঠিক নয়।';
  return raw || 'সংযোগে সমস্যা হয়েছে';
}

function fmtSummaryNum(val) {
  const r = roundMoney(val);
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

function buildPlainSummary(vault) {
  const activeTx = (vault.transactions || []).filter((t) => !t.deleted);
  const income = roundMoney(activeTx.filter((t) => t.type === 'income').reduce((a, b) => a + (Number(b.amount) || 0), 0));
  const expense = roundMoney(activeTx.filter((t) => t.type === 'expense').reduce((a, b) => a + (Number(b.amount) || 0), 0));
  const activeCust = (vault.customers || []).filter((c) => !c.deleted);
  let pabo = 0;
  let dibo = 0;
  for (const c of activeCust) {
    const bal = roundMoney((c.entries || [])
      .filter((e) => !e.deleted)
      .reduce((acc, e) => acc + (e.type === 'bakiGiven' ? (Number(e.amount) || 0) : -(Number(e.amount) || 0)), 0));
    if (bal > 0) pabo = roundMoney(pabo + bal);
    else if (bal < 0) dibo = roundMoney(dibo + Math.abs(bal));
  }

  const timeStr = new Date().toLocaleString('bn-BD');
  const isPersonal = vault.profile?.accountMode === 'personal';
  if (isPersonal) {
    return [
      'NC Khata Personal Backup',
      '------------------------',
      `টাকা এসেছে: ৳${fmtSummaryNum(income)} | খরচ: ৳${fmtSummaryNum(expense)}`,
      `বর্তমান ব্যালেন্স: ৳${fmtSummaryNum(income - expense)}`,
      `আমি পাবো: ৳${fmtSummaryNum(pabo)} | সে পাবে: ৳${fmtSummaryNum(dibo)}`,
      `সর্বশেষ আপডেট: ${timeStr}`
    ].join('\n');
  }
  return [
    'NC Khata Cloud Backup',
    '------------------------',
    `মোট বিক্রি: ৳${fmtSummaryNum(income)} | খরচ: ৳${fmtSummaryNum(expense)}`,
    `ক্যাশ স্থিতি: ৳${fmtSummaryNum(income - expense)}`,
    `বাকি পাবো: ৳${fmtSummaryNum(pabo)} | দিবো: ৳${fmtSummaryNum(dibo)}`,
    `সর্বশেষ আপডেট: ${timeStr}`
  ].join('\n');
}

function isCreatorPrivateVaultPeer(peer) {
  return Boolean(
    peer &&
    peer.type === 'chat' &&
    peer.chatType === 'channel' &&
    peer.isCreator &&
    !peer.username
  );
}

async function ensureVaultChannel(client, cachedChannelId = null) {
  if (cachedChannelId && cachedChannelId !== 'me') {
    try {
      await getHistory(client, cachedChannelId, { limit: 1 });
      return cachedChannelId;
    } catch (err) {
      const m = String(err?.message || err?.text || err || '');
      if (
        m.includes('FLOOD_WAIT') ||
        m.includes('TIMEOUT') ||
        m.includes('NETWORK') ||
        m.includes('ABORT') ||
        m.includes('CONNECTION') ||
        m.includes('AUTH_KEY')
      ) {
        throw err;
      }
      // Fall through to dialog scan if peer cache missed or channel invalidated
    }
  }

  for await (const dialog of iterDialogs(client, { limit: 500, archived: 'keep' })) {
    const peer = dialog.peer;
    if (!isCreatorPrivateVaultPeer(peer)) continue;
    if (cachedChannelId && Number(peer.id) === Number(cachedChannelId)) {
      return peer.id;
    }
    const title = String(peer.title || '');
    if (title === VAULT_CHANNEL_TITLE || title.includes(LEGACY_CHANNEL_TITLE)) {
      return peer.id;
    }
  }

  try {
    const chat = await createChannel(client, {
      title: VAULT_CHANNEL_TITLE,
      description: 'NC Khata অ্যাপের ব্যক্তিগত দোকান ও বাকি খাতার ডেটা ব্যাকআপ চ্যানেল।'
    });
    return chat.id;
  } catch (err) {
    const m = String(err?.message || err?.text || err || '');
    if (m.includes('CHANNELS_TOO_MUCH') || m.includes('CHAT_RESTRICTED') || m.includes('USER_RESTRICTED')) {
      return 'me';
    }
    throw err;
  }
}

export async function pullFromTelegramVault(apiId, apiHash, cachedChannelId = null, cachedMsgId = null) {
  const client = await getTelegramClient(apiId, apiHash);
  const channelId = await ensureVaultChannel(client, cachedChannelId);
  const isVaultDoc = (m) => Boolean(m && m.media && m.media.fileName === VAULT_DOC_NAME);

  const candidates = new Map();
  const addCandidate = (m) => {
    if (isVaultDoc(m) && typeof m.id === 'number') {
      const prev = candidates.get(m.id);
      if (!prev) candidates.set(m.id, m);
    }
  };

  if (cachedMsgId) {
    try {
      const fetched = await getMessages(client, channelId, [cachedMsgId]);
      addCandidate(fetched?.[0]);
    } catch {
      // ignore missing cached message ID
    }
  }

  try {
    const pinned = await searchMessages(client, {
      chatId: channelId,
      filter: { _: 'inputMessagesFilterPinned' },
      limit: 10
    });
    for (const m of pinned || []) addCandidate(m);
  } catch {
    // ignore pinned filter errors
  }

  const history = await getHistory(client, channelId, { limit: 30 });
  for (const m of history || []) addCandidate(m);

  let vaultMsg = null;
  for (const m of candidates.values()) {
    if (!vaultMsg || m.id > vaultMsg.id) {
      vaultMsg = m;
    }
  }

  if (!vaultMsg || !vaultMsg.media) {
    return { channelId, msgId: null, vault: null };
  }

  const bytes = await downloadAsBuffer(client, vaultMsg.media);
  const jsonStr = new TextDecoder('utf-8').decode(bytes);
  const parsed = JSON.parse(jsonStr);
  const vault = validateAndNormalizeBackupJson(parsed);
  return { channelId, msgId: vaultMsg.id, vault };
}

export async function pushToTelegramVault(apiId, apiHash, vault, cachedChannelId = null, cachedMsgId = null) {
  const client = await getTelegramClient(apiId, apiHash);
  const channelId = await ensureVaultChannel(client, cachedChannelId);

  const jsonBytes = new TextEncoder().encode(JSON.stringify(vault));
  const file = new File([jsonBytes], VAULT_DOC_NAME, { type: 'application/json' });
  const caption = buildPlainSummary(vault);
  const mediaDoc = InputMedia.document(file, {
    fileName: VAULT_DOC_NAME,
    mimeType: 'application/json',
    caption
  });

  if (cachedMsgId) {
    try {
      const edited = await editMessage(client, {
        chatId: channelId,
        message: cachedMsgId,
        media: mediaDoc
      });
      return { channelId, msgId: edited.id };
    } catch (err) {
      const msg = String(err?.message || err?.text || err || '');
      if (msg.includes('MESSAGE_NOT_MODIFIED')) {
        return { channelId, msgId: cachedMsgId };
      }
      if (msg.includes('FLOOD_WAIT') || msg.includes('TIMEOUT') || msg.includes('NETWORK')) {
        throw err;
      }
      // Fall through to sending fresh message only if message was deleted or cannot be edited
    }
  }

  const sent = await sendMedia(client, channelId, mediaDoc);
  try {
    await pinMessage(client, { chatId: channelId, message: sent.id, notify: false });
  } catch {
    // ignore
  }
  return { channelId, msgId: sent.id };
}

export async function sendTelegramReminderMessage(apiId, apiHash, target, message, contactName = 'Customer') {
  const client = await getTelegramClient(apiId, apiHash);
  const trimmed = String(target || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'me') {
    await sendText(client, 'me', message);
    return;
  }
  if (trimmed.startsWith('@')) {
    await sendText(client, trimmed, message);
    return;
  }

  const phone = normalizePhone(trimmed);
  const res = await importContacts(client, [{
    phone: phone.replace(/^\+/, ''),
    firstName: contactName || 'Customer',
    lastName: ''
  }]);
  const user = res?.users?.[0];
  if (!user || !user.id) {
    throw new Error('এই ফোন নম্বরটি টেলিগ্রামে পাওয়া যায়নি');
  }
  await sendText(client, Number(user.id), message);
}

export async function uploadTelegramReportFile(apiId, apiHash, filename, contentText, caption = '', cachedChannelId = null) {
  const client = await getTelegramClient(apiId, apiHash);
  const channelId = await ensureVaultChannel(client, cachedChannelId);
  const bytes = new TextEncoder().encode(contentText);
  const file = new File([bytes], filename, { type: 'text/csv;charset=utf-8' });
  const mediaDoc = InputMedia.document(file, {
    fileName: filename,
    mimeType: 'text/csv',
    caption: caption || filename
  });
  const sent = await sendMedia(client, channelId, mediaDoc);
  return { channelId, msgId: sent.id };
}

export async function signOutTelegram(apiId, apiHash) {
  cancelTelegramQrLogin();
  try {
    if (apiId && apiHash) {
      try {
        const client = await getTelegramClient(apiId, apiHash);
        await logOut(client);
      } catch {
        // ignore network/session logout error so local session cleanup always runs
      }
    }
  } finally {
    if (tgClient) {
      try {
        await tgClient.destroy();
      } catch {
        // ignore
      }
    }
    tgClient = null;
    currentCreds = { apiId: 0, apiHash: '' };
    pendingPhoneState = null;
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.deleteDatabase === 'function') {
      await new Promise((resolve) => {
        try {
          const req = indexedDB.deleteDatabase(SESSION_STORAGE_NAME);
          req.onsuccess = () => resolve();
          req.onerror = () => resolve();
          req.onblocked = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  }
}
