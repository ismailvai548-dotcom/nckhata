// Unified Local-First + Auto-Sync, Registration Lock & Merge Engine for NC Khata

import {
  createInitialVault,
  loadLocalVault,
  saveLocalVault,
  loadAppSettings,
  saveAppSettings,
  mergeVaultStates,
  hasNewerRemoteItems,
  validateAndNormalizeBackupJson,
  safeClone,
  hashSecretPBKDF2,
  verifySecretHash
} from './localDb.js';
import { normalizeHex } from '../utils/themeEngine.js';

let syncTimer = null;
let isSyncing = false;
let pendingChanges = false;
let sessionGeneration = 0;
let mutationQueue = Promise.resolve();
const listeners = new Set();

const BN_DIGITS_MAP = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
function normalizeDigits(str) {
  return String(str || '').replace(/[০-৯]/g, (ch) => BN_DIGITS_MAP[ch] ?? ch);
}

const currentState = {
  vault: null,
  settings: null,
  syncState: 'idle', // 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
  syncMessage: ''
};

export function subscribeStore(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(meta = {}) {
  for (const fn of listeners) {
    fn(currentState, meta);
  }
}

export function getStoreState() {
  return currentState;
}

function hasLinkedTelegram(settings) {
  return Boolean(settings && (settings.telegramUser || settings.authProvider === 'telegram' || settings.authProvider === 'both'));
}

function hasLinkedGoogle(settings) {
  return Boolean(settings && (settings.googleUser || settings.authProvider === 'google' || settings.authProvider === 'both'));
}

function hasCloudBackup(settings) {
  return hasLinkedTelegram(settings) || hasLinkedGoogle(settings);
}

function deriveAuthProvider({ googleUser, telegramUser, fallback = 'local' }) {
  if (googleUser && telegramUser) return 'both';
  if (googleUser) return 'google';
  if (telegramUser) return 'telegram';
  return fallback;
}

export async function initStore() {
  const [vault, loadedSettings] = await Promise.all([loadLocalVault(), loadAppSettings()]);
  let settings = loadedSettings;
  currentState.vault = vault;
  currentState.settings = settings;
  currentState.syncState = navigator.onLine ? 'idle' : 'offline';

  // Recover gracefully if app closed while adding a cloud provider mid-flow
  if (settings.linkingFromLocal && !settings.authProvider) {
    settings = await saveAppSettings({
      ...settings,
      authProvider: deriveAuthProvider({
        googleUser: settings.googleUser,
        telegramUser: settings.telegramUser,
        fallback: 'local'
      }),
      linkingFromLocal: false
    });
    currentState.settings = settings;
  }

  // Restore accountMode & customBgColor from vault profile when signed into a provider
  if (settings.authProvider && !settings.accountMode && vault?.profile?.accountMode) {
    settings = await saveAppSettings({
      ...currentState.settings,
      accountMode: vault.profile.accountMode,
      customBgColor: currentState.settings.customBgColor || vault.profile.customBgColor || '',
      needsModeSelection: false
    });
    currentState.settings = settings;
  } else if (settings.authProvider && !settings.customBgColor && vault?.profile?.customBgColor) {
    settings = await saveAppSettings({
      ...currentState.settings,
      customBgColor: vault.profile.customBgColor
    });
    currentState.settings = settings;
  }

  window.addEventListener('online', () => {
    if (hasCloudBackup(currentState.settings) && currentState.settings.accountMode) {
      syncNow({ silent: true });
    } else {
      currentState.syncState = 'idle';
      notify({ syncOnly: true });
    }
  });

  window.addEventListener('offline', () => {
    currentState.syncState = 'offline';
    currentState.syncMessage = 'অফলাইন মোড — নেট ফিরলেই অটো সিঙ্ক হবে';
    notify({ syncOnly: true });
  });

  if (navigator.onLine && hasCloudBackup(currentState.settings) && currentState.settings.accountMode) {
    syncNow({ silent: true });
  }

  notify();
  return currentState;
}

export async function updateSettings(partial, { silentUi = false } = {}) {
  currentState.settings = { ...currentState.settings, ...partial };
  await saveAppSettings(currentState.settings);
  notify({ syncOnly: silentUi });
  return currentState.settings;
}

function enqueueVaultTask(taskFn) {
  const next = mutationQueue.then(taskFn, taskFn);
  mutationQueue = next.catch(() => {});
  return next;
}

export function mutateVault(mutatorFn) {
  const gen = sessionGeneration;
  return enqueueVaultTask(async () => {
    if (gen !== sessionGeneration || !currentState.vault) return;
    const nextVault = safeClone(currentState.vault);
    mutatorFn(nextVault);
    currentState.vault = await saveLocalVault(nextVault);
    pendingChanges = true;
    notify();
    scheduleAutoSync();
  });
}

function scheduleAutoSync() {
  if (!hasCloudBackup(currentState.settings) || !currentState.settings?.accountMode) return;
  if (!navigator.onLine) {
    currentState.syncState = 'offline';
    notify({ syncOnly: true });
    return;
  }
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncNow({ silent: true });
  }, 1600);
}

export async function syncNow({ silent = false, interactive = false } = {}) {
  const settings = currentState.settings;
  if (!hasCloudBackup(settings) || !settings.accountMode) return;
  if (!navigator.onLine) {
    currentState.syncState = 'offline';
    currentState.syncMessage = 'অফলাইনে আছেন';
    notify({ syncOnly: true });
    return;
  }
  if (isSyncing) {
    pendingChanges = true;
    return;
  }

  const gen = sessionGeneration;
  const useGoogle = hasLinkedGoogle(settings);
  const useTelegram = hasLinkedTelegram(settings);
  const allowInteractive = !silent || interactive;
  isSyncing = true;
  pendingChanges = false;
  currentState.syncState = 'syncing';
  currentState.syncMessage = (useGoogle && useTelegram)
    ? 'Google Drive ও Telegram-এ সিঙ্ক হচ্ছে...'
    : (useGoogle ? 'Google Drive-এ সিঙ্ক হচ্ছে...' : 'Telegram-এর সাথে সিঙ্ক হচ্ছে...');
  notify({ syncOnly: true });

  let remoteBroughtChanges = false;

  try {
    // Phase 1: Pull from all connected cloud providers
    let gdPulled = null;
    let gdError = null;
    let tgPulled = null;
    let tgError = null;
    let gdModule = null;
    let tgModule = null;

    if (useGoogle) {
      try {
        gdModule = await import('./googleDriveSync.js');
        gdPulled = await gdModule.pullFromGoogleDriveVault(settings.googleDriveFileId, {
          email: settings.googleUser?.email || '',
          interactive: allowInteractive
        });
      } catch (err) {
        gdError = err;
      }
      if (gen !== sessionGeneration) return;
    }

    if (useTelegram) {
      try {
        tgModule = await import('./telegramSync.js');
        tgPulled = await tgModule.pullFromTelegramVault(
          settings.tgApiId,
          settings.tgApiHash,
          settings.tgChannelId,
          settings.tgVaultMsgId
        );
      } catch (err) {
        tgError = err;
      }
      if (gen !== sessionGeneration) return;
    }

    // Phase 2: Merge all pulled snapshots into unified local vault (serialized on mutationQueue)
    let syncedBgColor = currentState.settings.customBgColor || '';
    await enqueueVaultTask(async () => {
      if (gen !== sessionGeneration || !currentState.vault) return;
      let workingVault = currentState.vault;
      let bestProfUpdatedAt = workingVault?.profile?.updatedAt || 0;
      syncedBgColor = currentState.settings.customBgColor || '';

      for (const snap of [gdPulled?.vault, tgPulled?.vault]) {
        if (!snap) continue;
        if (hasNewerRemoteItems(workingVault, snap)) {
          remoteBroughtChanges = true;
        }
        workingVault = mergeVaultStates(workingVault, snap);
        const snapProfAt = snap.profile?.updatedAt || 0;
        if (snapProfAt > bestProfUpdatedAt) {
          bestProfUpdatedAt = snapProfAt;
          syncedBgColor = snap.profile?.customBgColor || '';
        }
      }

      if (remoteBroughtChanges) {
        currentState.vault = await saveLocalVault(workingVault);
      }
    });
    if (gen !== sessionGeneration) return;

    // Phase 3: Push unified vault to all connected cloud providers
    let gdOk = false;
    let tgOk = false;
    let nextDriveFileId = gdPulled?.fileId || settings.googleDriveFileId || null;
    let nextTgChannelId = tgPulled?.channelId || settings.tgChannelId || null;
    let nextTgMsgId = tgPulled?.msgId || settings.tgVaultMsgId || null;

    if (useGoogle && !gdError && gdModule) {
      try {
        const pushed = await gdModule.pushToGoogleDriveVault(
          currentState.vault,
          nextDriveFileId,
          {
            email: settings.googleUser?.email || '',
            interactive: allowInteractive,
            duplicateFileIds: gdPulled?.duplicateFileIds || []
          }
        );
        if (gen !== sessionGeneration) return;
        nextDriveFileId = pushed.fileId || nextDriveFileId;
        gdOk = true;
      } catch (err) {
        gdError = err;
      }
    }

    if (useTelegram && !tgError && tgModule) {
      try {
        const pushed = await tgModule.pushToTelegramVault(
          settings.tgApiId,
          settings.tgApiHash,
          currentState.vault,
          nextTgChannelId,
          nextTgMsgId
        );
        if (gen !== sessionGeneration) return;
        nextTgChannelId = pushed.channelId || nextTgChannelId;
        nextTgMsgId = pushed.msgId || nextTgMsgId;
        tgOk = true;
      } catch (err) {
        tgError = err;
      }
    }

    // Phase 4: Save updated settings & report unified status
    const gdErrMsg = String(gdError?.message || gdError || '');
    const tgErrMsg = String(tgError?.message || tgError || '');

    if (gdOk || tgOk) {
      currentState.settings = await saveAppSettings({
        ...currentState.settings,
        accountMode: currentState.vault?.profile?.accountMode || currentState.settings.accountMode,
        customBgColor: syncedBgColor,
        googleDriveFileId: nextDriveFileId,
        tgChannelId: nextTgChannelId,
        tgVaultMsgId: nextTgMsgId,
        lastSyncAt: Date.now()
      });

      if (useGoogle && useTelegram) {
        if (gdOk && tgOk) {
          currentState.syncState = 'synced';
          currentState.syncMessage = 'Google Drive ও Telegram দুই জায়গাতেই সিঙ্কড';
        } else if (tgOk && !gdOk) {
          currentState.syncState = silent ? 'idle' : 'error';
          currentState.syncMessage = gdErrMsg === 'GOOGLE_REAUTH_REQUIRED'
            ? 'Telegram সিঙ্কড · Google নবায়ন করতে "সিঙ্ক করুন" চাপুন'
            : 'Telegram সিঙ্কড · Google সিঙ্ক ব্যর্থ';
          if (!silent) {
            throw new Error(gdErrMsg === 'GOOGLE_REAUTH_REQUIRED'
              ? 'Telegram সিঙ্ক হয়েছে, তবে Google সেশন নবায়ন করতে আবার "সিঙ্ক করুন" চাপুন।'
              : `Telegram সিঙ্ক হয়েছে, তবে Google Drive সিঙ্ক হয়নি: ${gdErrMsg}`);
          }
        } else {
          currentState.syncState = silent ? 'idle' : 'error';
          currentState.syncMessage = 'Google Drive সিঙ্কড · Telegram সিঙ্ক ব্যর্থ';
          if (!silent) {
            throw new Error(`Google Drive সিঙ্ক হয়েছে, তবে Telegram সিঙ্ক হয়নি: ${tgErrMsg}`);
          }
        }
      } else {
        currentState.syncState = 'synced';
        currentState.syncMessage = gdOk
          ? 'সব হিসাব Google Drive-এ সুরক্ষিত ও সিঙ্কড'
          : 'সব হিসাব টেলিগ্রামে সুরক্ষিত ও সিঙ্কড';
      }
    } else {
      if (gdErrMsg === 'GOOGLE_REAUTH_REQUIRED' && !useTelegram) {
        currentState.syncState = silent ? 'idle' : 'error';
        currentState.syncMessage = 'Google সেশন নবায়ন করতে "সিঙ্ক করুন" চাপুন';
        if (!silent) {
          throw new Error('Google Drive ব্যাকআপের অনুমতি নবায়ন করতে সেটিংস থেকে "সিঙ্ক করুন" চাপুন।');
        }
        return;
      }
      const combinedMsg = (useGoogle && useTelegram)
        ? [gdErrMsg === 'GOOGLE_REAUTH_REQUIRED' ? 'Google অনুমোদন নবায়ন প্রয়োজন' : gdErrMsg, tgErrMsg].filter(Boolean).join(' · ')
        : (gdErrMsg || tgErrMsg || 'সিঙ্ক ব্যর্থ হয়েছে।');
      currentState.syncState = silent ? 'idle' : 'error';
      currentState.syncMessage = combinedMsg;
      if (!silent) throw new Error(combinedMsg);
    }
  } catch (err) {
    if (gen !== sessionGeneration) return;
    const msg = String(err?.message || err || '');
    currentState.syncState = silent ? 'idle' : 'error';
    currentState.syncMessage = msg;
    if (!silent) throw err;
  } finally {
    isSyncing = false;
    if (gen === sessionGeneration) {
      notify({ syncOnly: !remoteBroughtChanges });
      if (pendingChanges) {
        scheduleAutoSync();
      }
    } else {
      currentState.syncState = navigator.onLine ? 'idle' : 'offline';
      currentState.syncMessage = '';
      notify({ syncOnly: true });
      if (pendingChanges && hasCloudBackup(currentState.settings) && currentState.settings?.accountMode) {
        scheduleAutoSync();
      }
    }
  }
}

export async function startLinkingTelegramFromLocal() {
  const settings = currentState.settings;
  if (!settings) return;
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  currentState.settings = await saveAppSettings({
    ...settings,
    authProvider: null,
    linkingFromLocal: true
  });
  notify();
}

export async function cancelLinkingTelegramFromLocal() {
  const settings = currentState.settings;
  if (!settings) return;
  const resolvedMode = settings.accountMode || currentState.vault?.profile?.accountMode || null;
  const restoredProvider = deriveAuthProvider({
    googleUser: settings.googleUser,
    telegramUser: settings.telegramUser,
    fallback: 'local'
  });
  currentState.settings = await saveAppSettings({
    ...settings,
    authProvider: restoredProvider,
    accountMode: resolvedMode,
    needsModeSelection: !resolvedMode,
    linkingFromLocal: false
  });
  notify();
}

async function resolveCloudAuthResult({ provider, providerUser, remoteVault, extraSettings }) {
  const settings = currentState.settings;
  const remoteMode = remoteVault?.profile?.accountMode || null;
  const isAddingToActiveSession = Boolean(
    settings.linkingFromLocal ||
    settings.authProvider === 'local' ||
    (provider === 'google' && settings.telegramUser) ||
    (provider === 'telegram' && settings.googleUser)
  );
  const clearedOtherProvider = isAddingToActiveSession
    ? {}
    : (provider === 'google'
      ? { telegramUser: null, tgChannelId: null, tgVaultMsgId: null }
      : { googleUser: null, googleDriveFileId: null });

  const mergedProviderFields = {
    ...settings,
    ...clearedOtherProvider,
    ...extraSettings
  };
  const nextProvider = deriveAuthProvider({
    googleUser: mergedProviderFields.googleUser,
    telegramUser: mergedProviderFields.telegramUser,
    fallback: provider
  });
  const hasGoogleNow = Boolean(mergedProviderFields.googleUser);
  const bothLinked = Boolean(mergedProviderFields.googleUser && mergedProviderFields.telegramUser);

  if (remoteVault && remoteMode) {
    const activeLocalMode = settings.accountMode || currentState.vault?.profile?.accountMode || null;
    const resolvedMode = (isAddingToActiveSession && activeLocalMode) ? activeLocalMode : remoteMode;
    const nextVault = isAddingToActiveSession
      ? mergeVaultStates(currentState.vault, remoteVault)
      : safeClone(remoteVault);
    if (!nextVault.profile) nextVault.profile = {};
    const lProf = currentState.vault?.profile || {};
    const rProf = remoteVault.profile || {};
    if (isAddingToActiveSession && !lProf.shopName && !lProf.shopPhone && !lProf.shopAddress) {
      nextVault.profile.shopName = rProf.shopName || '';
      nextVault.profile.shopAddress = rProf.shopAddress || '';
      nextVault.profile.shopPhone = rProf.shopPhone || '';
      if (!lProf.avatar && !lProf.avatarRemoved) {
        nextVault.profile.avatar = rProf.avatar || '';
      }
    }
    nextVault.profile.accountMode = resolvedMode;
    nextVault.profile.appPasswordHash = rProf.appPasswordHash || nextVault.profile.appPasswordHash || '';

    if (!nextVault.profile.avatar && !nextVault.profile.avatarRemoved && providerUser?.avatar) {
      nextVault.profile = { ...nextVault.profile, avatar: providerUser.avatar, updatedAt: Date.now() };
    }
    currentState.vault = await saveLocalVault(nextVault);
    currentState.settings = await saveAppSettings({
      ...mergedProviderFields,
      authProvider: nextProvider,
      accountMode: resolvedMode,
      customBgColor: nextVault.profile?.customBgColor || settings.customBgColor || '',
      needsModeSelection: false,
      linkingFromLocal: false,
      pendingPasswordHash: '',
      lastSyncAt: Date.now()
    });
    notify();
    if ((isAddingToActiveSession || bothLinked) && navigator.onLine) {
      await syncNow({ silent: true, interactive: provider === 'google' });
    }
    return { isFirstTime: false, mode: resolvedMode };
  }

  // First-time cloud link from an active offline/cloud session -> preserve & merge all existing vault data
  const existingLocalMode = settings.accountMode || currentState.vault?.profile?.accountMode || null;
  if (existingLocalMode && isAddingToActiveSession) {
    const keepRemoved = Boolean(currentState.vault?.profile?.avatarRemoved);
    const nextAvatar = keepRemoved ? '' : (currentState.vault?.profile?.avatar || providerUser?.avatar || '');
    currentState.vault = await saveLocalVault({
      ...currentState.vault,
      profile: {
        ...currentState.vault.profile,
        avatar: nextAvatar,
        accountMode: existingLocalMode,
        appPasswordHash: currentState.vault.profile?.appPasswordHash || '',
        updatedAt: Date.now()
      }
    });
    currentState.settings = await saveAppSettings({
      ...mergedProviderFields,
      authProvider: nextProvider,
      accountMode: existingLocalMode,
      needsModeSelection: false,
      linkingFromLocal: false,
      pendingPasswordHash: ''
    });
    notify();
    if (navigator.onLine) {
      await syncNow({ silent: true, interactive: provider === 'google' });
    }
    return { isFirstTime: false, mode: existingLocalMode };
  }

  // Brand-new registration -> ask Personal vs Business once
  currentState.settings = await saveAppSettings({
    ...mergedProviderFields,
    authProvider: nextProvider,
    accountMode: null,
    needsModeSelection: true,
    linkingFromLocal: false,
    pendingPasswordHash: ''
  });
  notify();
  return { isFirstTime: true, mode: null };
}

/**
 * Called immediately after Telegram OTP / 2FA / QR verification.
 */
export async function completeTelegramAuth(tgUser) {
  sessionGeneration++;
  const settings = currentState.settings;
  let remoteVault = null;
  let channelId = settings.tgChannelId;
  let msgId = settings.tgVaultMsgId;

  const tg = await import('./telegramSync.js');
  try {
    const pulled = await tg.pullFromTelegramVault(
      settings.tgApiId,
      settings.tgApiHash,
      settings.tgChannelId,
      settings.tgVaultMsgId
    );
    channelId = pulled.channelId;
    msgId = pulled.msgId;
    remoteVault = pulled.vault;
  } catch {
    try {
      await tg.signOutTelegram(settings.tgApiId, settings.tgApiHash);
    } catch {
      // ignore
    }
    throw new Error('টেলিগ্রাম ভল্ট যাচাই করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
  }

  return resolveCloudAuthResult({
    provider: 'telegram',
    providerUser: tgUser,
    remoteVault,
    extraSettings: {
      telegramUser: tgUser,
      tgChannelId: channelId,
      tgVaultMsgId: msgId
    }
  });
}

/**
 * Called immediately after Google Sign-In + Drive appDataFolder authorization.
 */
export async function completeGoogleAuth(googleUser) {
  sessionGeneration++;
  const settings = currentState.settings;
  let remoteVault = null;
  let driveFileId = settings.googleDriveFileId || null;

  const gd = await import('./googleDriveSync.js');
  try {
    const pulled = await gd.pullFromGoogleDriveVault(driveFileId, {
      email: googleUser?.email || '',
      interactive: true
    });
    driveFileId = pulled.fileId;
    remoteVault = pulled.vault;
  } catch (err) {
    gd.signOutGoogle();
    throw new Error(String(err?.message || 'Google Drive ভল্ট যাচাই করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'));
  }

  return resolveCloudAuthResult({
    provider: 'google',
    providerUser: googleUser,
    remoteVault,
    extraSettings: {
      googleUser,
      googleDriveFileId: driveFileId
    }
  });
}

export async function startLocalOfflineSession() {
  sessionGeneration++;
  const settings = currentState.settings;
  const existingMode = settings.accountMode || currentState.vault?.profile?.accountMode || null;

  currentState.settings = await saveAppSettings({
    ...settings,
    authProvider: 'local',
    accountMode: existingMode,
    needsModeSelection: !existingMode,
    linkingFromLocal: false,
    pendingPasswordHash: ''
  });
  notify();
}

/**
 * Locks the user's account permanently to 'personal' or 'business' on first registration.
 */
export async function finalizeAccountMode(mode) {
  if (mode !== 'personal' && mode !== 'business') return;
  sessionGeneration++;
  const settings = currentState.settings;
  const cloudUser = settings.telegramUser || settings.googleUser;

  // Initialize clean starter data appropriate to Personal or Business mode
  const freshVault = createInitialVault(mode);
  freshVault.profile = {
    ...freshVault.profile,
    shopName: mode === 'personal' ? (cloudUser?.name || '') : '',
    avatar: cloudUser?.avatar || '',
    avatarRemoved: false,
    customBgColor: settings.customBgColor || '',
    accountMode: mode,
    appPasswordHash: '',
    updatedAt: cloudUser?.name || settings.customBgColor ? Date.now() : 0
  };

  currentState.vault = await saveLocalVault(freshVault);
  currentState.settings = await saveAppSettings({
    ...settings,
    accountMode: mode,
    needsModeSelection: false,
    linkingFromLocal: false,
    pendingPasswordHash: ''
  });
  notify();

  if (hasCloudBackup(currentState.settings) && navigator.onLine) {
    await syncNow({ silent: true, interactive: hasLinkedGoogle(currentState.settings) });
  }
}

export async function resetVaultToEmpty() {
  const gen = sessionGeneration;
  await enqueueVaultTask(async () => {
    if (gen !== sessionGeneration) return;
    const mode = currentState.settings?.accountMode || currentState.vault?.profile?.accountMode || 'personal';
    const prevProfile = currentState.vault?.profile || {};
    const now = Date.now();
    const nextVault = {
      version: 1,
      updatedAt: now,
      transactions: (currentState.vault?.transactions || []).map((t) => ({ ...t, deleted: true, updatedAt: now })),
      customers: (currentState.vault?.customers || []).map((c) => ({
        ...c,
        deleted: true,
        updatedAt: now,
        entries: (c.entries || []).map((e) => ({ ...e, deleted: true, updatedAt: now }))
      })),
      alerts: (currentState.vault?.alerts || []).map((a) => ({ ...a, deleted: true, updatedAt: now })),
      profile: {
        ...prevProfile,
        accountMode: mode,
        updatedAt: now
      }
    };
    currentState.vault = await saveLocalVault(nextVault);
    pendingChanges = true;
  });
  notify();
  if (hasCloudBackup(currentState.settings) && navigator.onLine) {
    await syncNow({ silent: true, interactive: hasLinkedGoogle(currentState.settings) });
  }
}

export async function unlinkTelegramToLocal() {
  sessionGeneration++;
  const initialSettings = currentState.settings;
  if (!initialSettings) return;
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  try {
    const tg = await import('./telegramSync.js');
    await tg.signOutTelegram(initialSettings.tgApiId, initialSettings.tgApiHash);
  } catch {
    // ignore
  }
  const latest = currentState.settings || initialSettings;
  const keepGoogle = Boolean(latest.googleUser);
  if (!keepGoogle) {
    pendingChanges = false;
  }
  currentState.settings = await saveAppSettings({
    ...latest,
    authProvider: keepGoogle ? 'google' : 'local',
    linkingFromLocal: false,
    telegramUser: null,
    tgChannelId: null,
    tgVaultMsgId: null
  });
  currentState.syncState = navigator.onLine ? 'idle' : 'offline';
  currentState.syncMessage = '';
  notify();
  if (keepGoogle && pendingChanges && currentState.settings.accountMode) {
    scheduleAutoSync();
  }
}

export async function unlinkGoogleToLocal() {
  sessionGeneration++;
  const initialSettings = currentState.settings;
  if (!initialSettings) return;
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  try {
    const gd = await import('./googleDriveSync.js');
    gd.signOutGoogle();
  } catch {
    // ignore
  }
  const latest = currentState.settings || initialSettings;
  const keepTg = Boolean(latest.telegramUser);
  if (!keepTg) {
    pendingChanges = false;
  }
  currentState.settings = await saveAppSettings({
    ...latest,
    authProvider: keepTg ? 'telegram' : 'local',
    linkingFromLocal: false,
    googleUser: null,
    googleDriveFileId: null
  });
  currentState.syncState = navigator.onLine ? 'idle' : 'offline';
  currentState.syncMessage = '';
  notify();
  if (keepTg && pendingChanges && currentState.settings.accountMode) {
    scheduleAutoSync();
  }
}

export async function importBackupVault(rawBackupObj, { mode = 'merge' } = {}) {
  const normalized = validateAndNormalizeBackupJson(rawBackupObj);
  const gen = sessionGeneration;

  return enqueueVaultTask(async () => {
    if (gen !== sessionGeneration) {
      return { transactionsCount: 0, customersCount: 0 };
    }
    const lockedMode = currentState.settings?.accountMode || currentState.vault?.profile?.accountMode || normalized.profile?.accountMode || 'personal';
    const lockedPwdHash = currentState.vault?.profile?.appPasswordHash || '';
    const now = Date.now();

    let nextVault;
    if (mode === 'replace') {
      const importedTxIds = new Set(normalized.transactions.map((x) => x.id));
      const importedCustIds = new Set(normalized.customers.map((x) => x.id));
      const importedAlertIds = new Set((normalized.alerts || []).map((x) => x.id));
      const prevCustMap = new Map((currentState.vault?.customers || []).filter((c) => c?.id).map((c) => [c.id, c]));

      const tombstoneTx = (currentState.vault?.transactions || [])
        .filter((t) => t?.id && !importedTxIds.has(t.id))
        .map((t) => ({ ...t, deleted: true, updatedAt: now }));
      const tombstoneCust = (currentState.vault?.customers || [])
        .filter((c) => c?.id && !importedCustIds.has(c.id))
        .map((c) => ({
          ...c,
          deleted: true,
          updatedAt: now,
          entries: (c.entries || []).map((e) => ({ ...e, deleted: true, updatedAt: now }))
        }));
      const tombstoneAlerts = (currentState.vault?.alerts || [])
        .filter((a) => a?.id && !importedAlertIds.has(a.id))
        .map((a) => ({ ...a, deleted: true, updatedAt: now }));

      const freshImportedTx = normalized.transactions.map((t) => ({ ...t, updatedAt: now }));
      const freshImportedCust = normalized.customers.map((c) => {
        const prevCust = prevCustMap.get(c.id);
        const importedEntryIds = new Set((c.entries || []).map((e) => e.id));
        const tombstoneEntries = prevCust
          ? (prevCust.entries || []).filter((e) => e?.id && !importedEntryIds.has(e.id)).map((e) => ({ ...e, deleted: true, updatedAt: now }))
          : [];
        return {
          ...c,
          updatedAt: now,
          entries: [...(c.entries || []).map((e) => ({ ...e, updatedAt: now })), ...tombstoneEntries]
        };
      });

      nextVault = {
        version: 1,
        updatedAt: now,
        transactions: [...freshImportedTx, ...tombstoneTx],
        customers: [...freshImportedCust, ...tombstoneCust],
        alerts: [...(normalized.alerts || []).map((a) => ({ ...a, updatedAt: now })), ...tombstoneAlerts].slice(0, 40),
        profile: {
          ...currentState.vault?.profile,
          shopName: currentState.vault?.profile?.shopName || normalized.profile?.shopName || '',
          shopAddress: currentState.vault?.profile?.shopAddress || normalized.profile?.shopAddress || '',
          shopPhone: currentState.vault?.profile?.shopPhone || normalized.profile?.shopPhone || '',
          accountMode: lockedMode,
          appPasswordHash: lockedPwdHash,
          updatedAt: now
        }
      };
    } else {
      const resurrectedBackup = {
        ...normalized,
        transactions: (normalized.transactions || []).map((t) => (t.deleted ? t : { ...t, updatedAt: now })),
        customers: (normalized.customers || []).map((c) => ({
          ...(c.deleted ? c : { ...c, updatedAt: now }),
          entries: (c.entries || []).map((e) => (e.deleted ? e : { ...e, updatedAt: now }))
        })),
        alerts: (normalized.alerts || []).map((a) => (a.deleted ? a : { ...a, updatedAt: now })),
        profile: {
          ...normalized.profile,
          accountMode: lockedMode,
          appPasswordHash: lockedPwdHash
        }
      };
      nextVault = mergeVaultStates(currentState.vault, resurrectedBackup);
      nextVault.profile = {
        ...nextVault.profile,
        accountMode: lockedMode,
        appPasswordHash: lockedPwdHash,
        updatedAt: now
      };
    }

    currentState.vault = await saveLocalVault(nextVault);
    pendingChanges = true;
    notify();
    scheduleAutoSync();
    return {
      transactionsCount: (nextVault.transactions || []).filter((t) => !t.deleted).length,
      customersCount: (nextVault.customers || []).filter((c) => !c.deleted).length
    };
  });
}

export async function setAppPin(pin4) {
  const code = normalizeDigits(pin4).trim();
  if (!/^\d{4}$/.test(code)) {
    throw new Error('৪ সংখ্যার সঠিক পিন দিন');
  }
  const appPinHash = await hashSecretPBKDF2(`pin_${code}`);
  currentState.settings = await saveAppSettings({
    ...currentState.settings,
    appPinEnabled: true,
    appPinHash,
    pinFailCount: 0,
    pinLockedUntil: 0
  });
  notify();
}

export async function verifyAppPin(pin4) {
  const savedHash = currentState.settings?.appPinHash || '';
  if (!savedHash) return true;
  const code = normalizeDigits(pin4).trim();
  if (!/^\d{4}$/.test(code)) return false;
  return verifySecretHash(`pin_${code}`, savedHash);
}

export async function disableAppPin() {
  currentState.settings = await saveAppSettings({
    ...currentState.settings,
    appPinEnabled: false,
    appPinHash: '',
    pinFailCount: 0,
    pinLockedUntil: 0
  });
  notify();
}

export async function saveCustomBgColor(hexOrEmpty = '') {
  const cleanHex = normalizeHex(hexOrEmpty);
  const gen = sessionGeneration;
  currentState.settings = await saveAppSettings({
    ...currentState.settings,
    customBgColor: cleanHex
  });
  if (currentState.vault && currentState.settings?.accountMode) {
    await enqueueVaultTask(async () => {
      if (gen !== sessionGeneration || !currentState.vault) return;
      const nextVault = safeClone(currentState.vault);
      nextVault.profile = {
        ...nextVault.profile,
        customBgColor: cleanHex,
        updatedAt: Date.now()
      };
      currentState.vault = await saveLocalVault(nextVault);
      pendingChanges = true;
    });
    notify();
    scheduleAutoSync();
  } else {
    notify();
  }
}

export async function logoutCurrentProvider() {
  sessionGeneration++;
  const settings = currentState.settings;
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  pendingChanges = false;
  if (hasLinkedTelegram(settings)) {
    try {
      const tg = await import('./telegramSync.js');
      await tg.signOutTelegram(settings.tgApiId, settings.tgApiHash);
    } catch {
      // ignore
    }
  }
  if (hasLinkedGoogle(settings)) {
    try {
      const gd = await import('./googleDriveSync.js');
      gd.signOutGoogle();
    } catch {
      // ignore
    }
  }
  try {
    window.NCKhataNative?.clearExportCache?.();
  } catch {
    // ignore
  }
  currentState.vault = await saveLocalVault(createInitialVault(null));
  currentState.settings = await saveAppSettings({
    ...settings,
    authProvider: null,
    accountMode: null,
    needsModeSelection: false,
    linkingFromLocal: false,
    customBgColor: '',
    hideBalances: false,
    appPinEnabled: false,
    appPinHash: '',
    pinFailCount: 0,
    pinLockedUntil: 0,
    pendingPasswordHash: '',
    telegramUser: null,
    googleUser: null,
    googleDriveFileId: null,
    tgChannelId: null,
    tgVaultMsgId: null,
    lastSyncAt: null
  });
  currentState.syncState = 'idle';
  currentState.syncMessage = '';
  notify();
}
