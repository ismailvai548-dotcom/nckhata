import '@fontsource/hind-siliguri/400.css';
import '@fontsource/hind-siliguri/500.css';
import '@fontsource/hind-siliguri/600.css';
import '@fontsource/hind-siliguri/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import {
  uid,
  roundMoney,
  safeIsoDate,
  compressAvatarFile
} from './services/localDb.js';
import { buildSparklineSvg, buildMonthlyChartSvg } from './utils/charts.js';
import { renderVoucherPngDataUrl, renderCustomerStatementPngDataUrl } from './utils/receiptImage.js';
import {
  computeAdaptiveTheme,
  applyThemeToDocument,
  normalizeHex,
  hexToRgb,
  rgbToHsv,
  hsvToRgb,
  rgbToHex
} from './utils/themeEngine.js';
import {
  initStore,
  getStoreState,
  subscribeStore,
  updateSettings,
  mutateVault,
  syncNow,
  completeTelegramAuth,
  startLocalOfflineSession,
  finalizeAccountMode,
  resetVaultToEmpty,
  unlinkTelegramToLocal,
  logoutCurrentProvider,
  startLinkingTelegramFromLocal,
  cancelLinkingTelegramFromLocal,
  completeGoogleAuth,
  unlinkGoogleToLocal,
  importBackupVault,
  setAppPin,
  verifyAppPin,
  disableAppPin,
  saveCustomBgColor
} from './services/syncManager.js';
import {
  sendTelegramLoginCode,
  resendTelegramLoginCode,
  verifyTelegramCode,
  verifyTelegram2FA,
  startTelegramQrLogin,
  cancelTelegramQrLogin,
  sendTelegramReminderMessage,
  uploadTelegramReportFile
} from './services/telegramSync.js';
import {
  signInWithGoogle,
  isGoogleAuthConfigured
} from './services/googleDriveSync.js';

const ICONS = {
  brand: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M8 7h8"/><path d="M8 11h5"/></svg>`,
  phone: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>`,
  layout: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></svg>`,
  sync: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`,
  moon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  sun: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  wallet: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>`,
  book: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
  chart: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>`,
  bell: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  settings: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  send: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`,
  search: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  inArrow: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 7 7 17"/><path d="M17 17H7V7"/></svg>`,
  outArrow: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>`,
  trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  plus: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  minus: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>`,
  csv: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>`,
  print: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/></svg>`,
  userPlus: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/></svg>`,
  download: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
  upload: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>`,
  user: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  store: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/></svg>`,
  globe: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`,
  logout: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>`,
  chevronRight: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
  camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  lock: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  eye: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>`,
  phoneCall: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  whatsapp: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>`,
  sms: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  share: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/></svg>`,
  shield: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/></svg>`,
  info: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`,
  palette: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
  backspace: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><line x1="18" x2="12" y1="9" y2="15"/><line x1="12" x2="18" y1="9" y2="15"/></svg>`,
  google: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/><path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.18 7.21 24 12 24Z"/><path fill="#FBBC05" d="M5.03 14.02c-.25-.73-.39-1.51-.39-2.32s.14-1.59.39-2.32V6.24H1.03C.37 7.56 0 9.04 0 11.7s.37 4.14 1.03 5.46l4-3.14Z"/><path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.09 15.3 0 12 0 7.21 0 3.05 2.82 1.03 6.24l4 3.14c.98-2.94 3.73-5.13 6.97-5.13Z"/></svg>`
};

const CAT_MAP = {
  'Daily Sale': { en: 'Daily Sale', bn: 'দৈনিক বিক্রি' },
  'Baki Collection': { en: 'Due Collection', bn: 'বাকি আদায়' },
  'Wholesale Order': { en: 'Wholesale', bn: 'পাইকারি বিক্রি' },
  'Other Income': { en: 'Other Income', bn: 'অন্যান্য আয়' },
  'Stock Purchase': { en: 'Stock Purchase', bn: 'মাল ক্রয়' },
  'Shop Rent': { en: 'Shop Rent', bn: 'দোকান ভাড়া' },
  'Transport & Tea': { en: 'Transport & Misc', bn: 'পরিবহন ও নাস্তা' },
  'Electricity & Bills': { en: 'Utility Bills', bn: 'বিদ্যুৎ ও বিল' },
  'Staff Salary': { en: 'Staff Salary', bn: 'কর্মচারী বেতন' },
  'General Income': { en: 'Money Received', bn: 'টাকা এসেছে' },
  'General Expense': { en: 'General Expense', bn: 'সাধারণ খরচ' }
};

const PM_MAP = {
  cash: { en: 'Cash', bn: 'নগদ' },
  bkash: { en: 'bKash', bn: 'বিকাশ' },
  nagad: { en: 'Nagad', bn: 'নগদ অ্যাপ' },
  bank: { en: 'Bank', bn: 'ব্যাংক' }
};

const STR = {
  en: {
    appName: 'NC Khata',
    subLogin: 'Google Drive & Telegram Cloud Vault',
    loginTitle: 'Create account or sign in',
    loginDesc: 'Sign in with Google or Telegram to keep your ledger automatically backed up.',
    phoneLbl: 'Telegram phone number',
    sendOtp: 'Send Telegram code',
    otpLbl: 'Verification code',
    twoFaLbl: 'Telegram two-step password',
    verifyBtn: 'Confirm & continue',
    demoBtn: 'Continue offline without login',
    syncBtn: 'Sync',
    navCashbox: 'Cashbox',
    navCashboxPersonal: 'My Money',
    navBaki: 'Customers',
    navBakiPersonal: 'Owed / Owing',
    navReports: 'Reports',
    navAlerts: 'Activity',
    navSettings: 'Settings',
    netCash: 'Cash balance',
    netCashPersonal: 'Current balance',
    todaySale: 'Sales',
    todaySalePersonal: 'Money in',
    todayExpense: 'Expenses',
    duePaboMini: 'Receivable',
    addIncome: 'Add sale',
    addIncomePersonal: 'Money in',
    addExpense: 'Add expense',
    all: 'All',
    income: 'Sales',
    incomePersonal: 'Money in',
    expense: 'Expenses',
    recentTx: 'Cashbook entries',
    recentTxPersonal: 'Recent entries',
    totalPabo: 'Receivable (Pabo)',
    totalPaboPersonal: 'They owe me',
    totalDibo: 'Payable (Dibo)',
    totalDiboPersonal: 'I owe them',
    netLedger: 'Net due',
    addCustomer: 'Add customer / party',
    addPerson: 'Add person',
    bakiGiven: 'Give credit',
    bakiGivenPersonal: 'I gave (will receive)',
    jomaReceived: 'Record payment',
    jomaReceivedPersonal: 'I received / took',
    sendReminder: 'Send reminder on Telegram',
    monthlyOverview: 'Cashflow overview',
    catBreakdown: 'Expense breakdown',
    summaryTitle: 'Profit & balance sheet',
    summaryTitlePersonal: 'Personal summary',
    netProfit: 'Net balance',
    collectionRate: 'Due collection rate',
    exportCsv: 'Export CSV',
    printPdf: 'Print statement',
    backupReportTg: 'Save report to Telegram',
    quickMsg: 'Send Telegram message',
    syncNow: 'Sync now with Telegram',
    darkMode: 'Dark theme',
    language: 'Language: English',
    logout: 'Sign out',
    mobileView: 'Mobile',
    wideView: 'Desktop',
    pToday: 'Today',
    pWeek: '7 days',
    pMonth: 'This month',
    pAll: 'All time',
    shopProfile: 'Business profile',
    personalProfile: 'Personal profile'
  },
  bn: {
    appName: 'NC Khata',
    subLogin: 'Google Drive ও Telegram ক্লাউড ভল্ট',
    loginTitle: 'রেজিস্ট্রেশন বা লগইন করুন',
    loginDesc: 'আপনার সব হিসাব অটোমেটিক ব্যাকআপ রাখতে Google অথবা Telegram দিয়ে লগইন করুন।',
    phoneLbl: 'টেলিগ্রাম মোবাইল নম্বর',
    sendOtp: 'টেলিগ্রামে কোড পাঠান',
    otpLbl: 'টেলিগ্রাম ভেরিফিকেশন কোড',
    twoFaLbl: 'টেলিগ্রাম টু-স্টেপ পাসওয়ার্ড',
    verifyBtn: 'কনফার্ম করুন',
    demoBtn: 'অফলাইনে / লগইন ছাড়াই শুরু করুন',
    syncBtn: 'সিঙ্ক',
    navCashbox: 'ক্যাশবক্স',
    navCashboxPersonal: 'আয় ও খরচ',
    navBaki: 'বাকি খাতা',
    navBakiPersonal: 'পাওনা-দেনা',
    navReports: 'রিপোর্ট',
    navAlerts: 'অ্যাক্টিভিটি',
    navSettings: 'সেটিংস',
    netCash: 'বর্তমান ক্যাশ ব্যালেন্স',
    netCashPersonal: 'আমার বর্তমান ব্যালেন্স',
    todaySale: 'মোট বিক্রি',
    todaySalePersonal: 'টাকা এসেছে',
    todayExpense: 'মোট খরচ',
    duePaboMini: 'মোট পাবো',
    addIncome: 'বিক্রি যোগ',
    addIncomePersonal: 'টাকা এসেছে',
    addExpense: 'খরচ যোগ',
    all: 'সব',
    income: 'বিক্রি',
    incomePersonal: 'টাকা এসেছে',
    expense: 'খরচ',
    recentTx: 'ক্যাশবুক ভাউচার তালিকা',
    recentTxPersonal: 'হিসাবের তালিকা',
    totalPabo: 'মোট পাবো (বাকি)',
    totalPaboPersonal: 'আমি পাবো (পাওনা)',
    totalDibo: 'মোট দিবো (মহাজন)',
    totalDiboPersonal: 'আমার কাছে পাবে (দেনা)',
    netLedger: 'নিট বকেয়া স্থিতি',
    addCustomer: 'নতুন কাস্টমার / মহাজন যোগ করুন',
    addPerson: 'নতুন ব্যক্তি যোগ করুন',
    bakiGiven: 'বাকি দিলাম',
    bakiGivenPersonal: 'আমি দিলাম (পাবো)',
    jomaReceived: 'জমা নিলাম',
    jomaReceivedPersonal: 'পেলাম / নিলাম (দেনা)',
    sendReminder: 'টেলিগ্রামে তাগাদা পাঠান',
    monthlyOverview: 'মাসিক ক্যাশফ্লো চিত্র',
    catBreakdown: 'খাতভিত্তিক ব্যয় বিশ্লেষণ',
    summaryTitle: 'আয়-ব্যয় ও ব্যালেন্স বিবরণী',
    summaryTitlePersonal: 'ব্যক্তিগত হিসাব সারসংক্ষেপ',
    netProfit: 'নিট নগদ উদ্বৃত্ত',
    collectionRate: 'বাকি আদায়ের হার',
    exportCsv: 'CSV ডাউনলোড',
    printPdf: 'স্টেটমেন্ট প্রিন্ট',
    backupReportTg: 'রিপোর্ট টেলিগ্রামে সংরক্ষণ',
    quickMsg: 'টেলিগ্রামে মেসেজ পাঠান',
    syncNow: 'টেলিগ্রামের সাথে এখনই সিঙ্ক করুন',
    darkMode: 'ডার্ক থিম',
    language: 'ভাষা: বাংলা',
    logout: 'লগআউট',
    mobileView: 'মোবাইল',
    wideView: 'ডেস্কটপ',
    pToday: 'আজ',
    pWeek: '৭ দিন',
    pMonth: 'এই মাস',
    pAll: 'সব সময়',
    shopProfile: 'ব্যবসা প্রতিষ্ঠানের তথ্য',
    personalProfile: 'ব্যক্তিগত তথ্য'
  }
};

const BN_DIGITS = ['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
const isCapacitorNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

const ui = {
  tab: 'cashbox',
  period: 'all',
  reportPeriod: 'all',
  pmFilter: 'all',
  selectedCustomerId: null,
  filterType: 'all',
  bakiFilter: 'all',
  search: '',
  custSearch: '',
  qTargetDraft: 'me',
  qMsgDraft: '',
  wideMode: !isCapacitorNative() && window.innerWidth >= 860,
  loginMode: 'phone',
  loginStep: 'phone',
  loginPhone: '',
  loginOtpDraft: '',
  loginHint: '',
  loginBusy: false,
  googleBusy: false,
  loginError: '',
  googleError: '',
  pinUnlocked: false,
  pinVerifying: false,
  pinDraft: '',
  pinFailCount: 0,
  pinLockedUntil: 0,
  pinErrorMsg: '',
  lastBackPressAt: 0,
  hiddenAt: 0,
  qrSvg: ''
};

function resetUiSessionFilters() {
  ui.tab = 'cashbox';
  ui.period = 'all';
  ui.reportPeriod = 'all';
  ui.pmFilter = 'all';
  ui.selectedCustomerId = null;
  ui.filterType = 'all';
  ui.bakiFilter = 'all';
  ui.search = '';
  ui.custSearch = '';
  ui.qTargetDraft = 'me';
  ui.qMsgDraft = '';
  ui.pinUnlocked = false;
  ui.pinDraft = '';
  ui.pinFailCount = 0;
  ui.pinLockedUntil = 0;
  ui.pinErrorMsg = '';
}

function isBn() {
  return getStoreState().settings?.isBangla !== false;
}

function isPersonalMode() {
  return getStoreState().settings?.accountMode === 'personal';
}

function t(k) {
  const bn = isBn();
  return STR[bn ? 'bn' : 'en'][k];
}

function fmtNum(n) {
  const rounded = roundMoney(n || 0);
  const formatted = rounded.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  if (!isBn()) return formatted;
  return formatted.replace(/\d/g, (d) => BN_DIGITS[d]);
}

function fmtMoney(n) {
  return '৳' + fmtNum(n);
}

function fmtMoneyDisplay(n) {
  if (getStoreState().settings?.hideBalances) return '৳••••';
  return fmtMoney(n);
}

function fmtCat(key) {
  const k = String(key || '');
  if (Object.prototype.hasOwnProperty.call(CAT_MAP, k)) {
    return isBn() ? CAT_MAP[k].bn : CAT_MAP[k].en;
  }
  return k;
}

function fmtPmLabel(pm) {
  const k = String(pm || 'cash');
  const item = Object.prototype.hasOwnProperty.call(PM_MAP, k) ? PM_MAP[k] : PM_MAP.cash;
  return isBn() ? item.bn : item.en;
}

function fmtDateTime(isoOrTs) {
  const d = new Date(isoOrTs);
  const datePart = d.toLocaleDateString(isBn() ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short' });
  const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${datePart}, ${isBn() ? timePart.replace(/\d/g, (x) => BN_DIGITS[x]) : timePart}`;
}

function todayLabel() {
  const d = new Date();
  return d.toLocaleDateString(isBn() ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function normalizeBnDigits(str) {
  return String(str || '').replace(/[০-৯]/g, (ch) => {
    const idx = BN_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

function evalMathExpr(raw) {
  if (!raw) return null;
  const cleaned = normalizeBnDigits(raw).replace(/\s+/g, '');
  if (!cleaned || cleaned.length > 80) return null;

  const tokens = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let start = i;
      let dots = 0;
      while (i < cleaned.length && ((cleaned[i] >= '0' && cleaned[i] <= '9') || cleaned[i] === '.')) {
        if (cleaned[i] === '.') dots++;
        if (dots > 1) return null;
        i++;
      }
      const numStr = cleaned.slice(start, i);
      if (numStr === '.') return null;
      const val = Number.parseFloat(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ t: 'num', v: val });
    } else if ('+-*/()'.includes(ch)) {
      tokens.push({ t: 'op', v: ch });
      i++;
    } else {
      return null;
    }
  }
  if (!tokens.length) return null;

  let pos = 0;
  const peek = () => tokens[pos] || null;
  const take = () => tokens[pos++] || null;

  const parseExpr = () => {
    let left = parseTerm();
    while (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = take().v;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = () => {
    let left = parseFactor();
    while (peek()?.t === 'op' && (peek().v === '*' || peek().v === '/')) {
      const op = take().v;
      const right = parseFactor();
      if (op === '/') {
        if (right === 0) throw new Error('div0');
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  };

  const parseFactor = () => {
    const tok = peek();
    if (!tok || tok.t !== 'op') {
      if (tok?.t === 'num') {
        take();
        return tok.v;
      }
      throw new Error('syntax');
    }
    if (tok.v === '+') {
      take();
      return parseFactor();
    }
    if (tok.v === '-') {
      take();
      return -parseFactor();
    }
    if (tok.v === '(') {
      take();
      const val = parseExpr();
      if (peek()?.t !== 'op' || peek().v !== ')') throw new Error('paren');
      take();
      return val;
    }
    throw new Error('syntax');
  };

  try {
    const val = parseExpr();
    if (pos !== tokens.length) return null;
    if (typeof val === 'number' && Number.isFinite(val) && val > 0 && val <= 1e12) {
      return roundMoney(val);
    }
  } catch {
    return null;
  }
  return null;
}

function matchesPeriod(iso, periodVal = ui.period) {
  if (!periodVal || periodVal === 'all') return true;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  if (periodVal === 'today') return d.toDateString() === now.toDateString();
  if (periodVal === 'week') {
    const startOf7DaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return d >= startOf7DaysAgo && d <= endOfToday;
  }
  if (periodVal === 'month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  return true;
}

function toLocalDateInputValue(isoOrTs) {
  const parsed = isoOrTs ? new Date(isoOrTs) : new Date();
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function combineDateWithTime(dateStr, fallbackIso) {
  if (!dateStr) return safeIsoDate(fallbackIso);
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y || !m || !d) return safeIsoDate(fallbackIso);
  const parsedBase = fallbackIso ? new Date(fallbackIso) : new Date();
  const base = Number.isNaN(parsedBase.getTime()) ? new Date() : parsedBase;
  const out = new Date(y, m - 1, d, base.getHours(), base.getMinutes(), base.getSeconds());
  return Number.isNaN(out.getTime()) ? new Date().toISOString() : out.toISOString();
}

function localDayKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateGroupLabel(iso) {
  const bn = isBn();
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return bn ? 'আজ' : 'Today';
  if (d.toDateString() === yest.toDateString()) return bn ? 'গতকাল' : 'Yesterday';
  return d.toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined });
}

function activeCustomerEntries(c) {
  return (c?.entries || []).filter((e) => !e.deleted);
}

function custBalance(c) {
  return roundMoney(activeCustomerEntries(c).reduce((acc, e) => acc + (e.type === 'bakiGiven' ? (Number(e.amount) || 0) : -(Number(e.amount) || 0)), 0));
}

function nextVoucherNumber(txs = []) {
  let maxNum = 100;
  for (const tx of txs || []) {
    const m = /^VCH-(\d+)$/.exec(String(tx?.voucher || ''));
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
}

function safeFilename(raw, fallback = 'nc_khata_file') {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9\u0980-\u09FF._-]+/g, '_').replace(/^[._]+|[._]+$/g, '');
  return cleaned || fallback;
}

function shopDisplayName() {
  const { vault, settings } = getStoreState();
  const custom = vault?.profile?.shopName;
  if (custom && custom.trim()) return custom.trim();
  if (settings?.telegramUser?.name) return settings.telegramUser.name;
  if (settings?.googleUser?.name) return settings.googleUser.name;
  if (isPersonalMode()) return isBn() ? 'আমার ব্যক্তিগত হিসাব' : 'My Personal Ledger';
  return isBn() ? 'আমার দোকান' : 'My Business';
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  if (toastTimer) clearTimeout(toastTimer);
  el.textContent = String(msg ?? '');
  el.classList.add('show');
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    toastTimer = null;
  }, 2500);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clearLoginUiState() {
  ui.loginMode = 'phone';
  ui.loginStep = 'phone';
  ui.loginPhone = '';
  ui.loginOtpDraft = '';
  ui.loginHint = '';
  ui.loginBusy = false;
  ui.googleBusy = false;
  ui.loginError = '';
  ui.googleError = '';
  ui.qrSvg = '';
}

function exportTextFile(filename, mimeType, content, toastMsg) {
  const safeName = safeFilename(filename, 'export.txt');
  if (window.NCKhataNative && typeof window.NCKhataNative.exportTextFile === 'function') {
    const ok = window.NCKhataNative.exportTextFile(safeName, mimeType, content);
    if (ok) {
      if (toastMsg) showToast(toastMsg);
    } else {
      showToast(isBn() ? 'ফাইল এক্সপোর্ট করা যায়নি' : 'Could not export file');
    }
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  if (toastMsg) showToast(toastMsg);
}

function printCurrentPage(jobName = 'NC Khata Statement', modalOnly = false) {
  if (modalOnly) {
    document.body.classList.add('modal-printing');
  }
  const clearPrintClass = () => {
    document.body.classList.remove('modal-printing');
  };
  if (window.NCKhataNative && typeof window.NCKhataNative.printPage === 'function') {
    window.NCKhataNative.printPage(jobName);
    setTimeout(clearPrintClass, 2500);
    return;
  }
  window.addEventListener('afterprint', clearPrintClass, { once: true });
  window.print();
  setTimeout(clearPrintClass, 1200);
}

async function sharePngDataUrl(filename, dataUrl, toastMsg) {
  const safeName = safeFilename(filename, 'nc_khata_image.png');
  if (window.NCKhataNative && typeof window.NCKhataNative.shareBase64Image === 'function') {
    const ok = window.NCKhataNative.shareBase64Image(safeName, dataUrl);
    if (ok) {
      if (toastMsg) showToast(toastMsg);
    } else {
      showToast(isBn() ? 'ছবি শেয়ার করা যায়নি' : 'Could not share image');
    }
    return;
  }
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], safeName, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: safeName });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    // fallback to download
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = safeName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (toastMsg) showToast(toastMsg);
}

function openExternalUrl(url) {
  if (!url) return;
  if (window.NCKhataNative && typeof window.NCKhataNative.openExternalUrl === 'function') {
    window.NCKhataNative.openExternalUrl(url);
    return;
  }
  if (url.startsWith('http')) {
    window.open(url, '_blank', 'noopener');
  } else {
    window.location.href = url;
  }
}

function extractPhoneDigits(raw) {
  const s = normalizeBnDigits(raw).trim();
  if (!s || s.startsWith('@')) return '';
  const match = s.match(/(?:\+?\d[\d\s()-]{6,}\d)/);
  const token = match ? match[0] : s;
  let digits = token.replace(/\D+/g, '');
  if (/^01\d{9}$/.test(digits)) digits = '88' + digits;
  return digits.length >= 8 ? digits : '';
}

function formatTelHref(raw) {
  const s = normalizeBnDigits(raw).trim();
  if (!s || s.startsWith('@')) return '';
  const match = s.match(/(?:\+?\d[\d\s()-]{6,}\d)/);
  const token = (match ? match[0] : s).trim();
  const digits = token.replace(/\D+/g, '');
  if (digits.length < 7) return '';
  if (token.startsWith('+') || /^8801\d{9}$/.test(digits)) {
    return `tel:+${digits}`;
  }
  if (/^01\d{9}$/.test(digits)) {
    return `tel:+88${digits}`;
  }
  return `tel:${digits}`;
}

function pwdInputHtml(id, placeholder, value = '', disabled = false) {
  return `
    <div class="pwd-wrap">
      <input class="input" id="${id}" type="password" placeholder="${esc(placeholder)}" value="${esc(value)}" ${disabled ? 'disabled' : ''} />
      <button type="button" class="pwd-eye-btn" data-toggle-pwd="${id}" aria-label="Toggle password visibility">${ICONS.eye}</button>
    </div>
  `;
}

function wirePasswordToggles(root = document) {
  root.querySelectorAll('[data-toggle-pwd]').forEach((btn) => {
    btn.onclick = () => {
      const inp = document.getElementById(btn.dataset.togglePwd);
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.innerHTML = show ? ICONS.eyeOff : ICONS.eye;
    };
  });
}

function getResolvedAvatarUrl() {
  const { vault, settings } = getStoreState();
  if (vault?.profile?.avatarRemoved) return '';
  return vault?.profile?.avatar || settings?.telegramUser?.avatar || settings?.googleUser?.avatar || '';
}

function getProfileDisplayName() {
  const { vault, settings } = getStoreState();
  const bn = isBn();
  if (vault?.profile?.shopName?.trim()) return vault.profile.shopName.trim();
  if (settings?.telegramUser?.name?.trim()) return settings.telegramUser.name.trim();
  if (settings?.telegramUser?.handle) return settings.telegramUser.handle;
  if (settings?.googleUser?.name?.trim()) return settings.googleUser.name.trim();
  if (settings?.googleUser?.email) return settings.googleUser.email;
  return settings?.accountMode === 'personal'
    ? (bn ? 'ব্যক্তিগত খাতা' : 'Personal Account')
    : (bn ? 'আমার দোকান' : 'My Business');
}

function updateTopProfileButton() {
  const { settings, syncState, syncMessage } = getStoreState();
  const wrap = document.getElementById('topProfileWrap');
  const btn = document.getElementById('topProfileBtn');
  const dot = document.getElementById('topSyncDot');
  if (!btn) return;
  const visible = Boolean(settings?.authProvider && settings?.accountMode && !settings?.needsModeSelection);
  if (wrap) wrap.style.display = visible ? 'inline-flex' : 'none';
  btn.style.display = visible ? 'grid' : 'none';
  if (!visible) return;

  const avatar = getResolvedAvatarUrl();
  const name = getProfileDisplayName();
  const initial = (name.replace(/^@/, '').trim()[0] || 'N').toUpperCase();
  btn.title = isBn() ? `${name} — প্রোফাইল ও সেটিংস` : `${name} — Profile & Settings`;
  btn.innerHTML = avatar
    ? `<img src="${esc(avatar)}" alt="${esc(name)}" referrerpolicy="no-referrer" />`
    : `<span>${esc(initial)}</span>`;

  const hasGoogle = Boolean(settings?.googleUser || settings?.authProvider === 'google' || settings?.authProvider === 'both');
  const hasTg = Boolean(settings?.telegramUser || settings?.authProvider === 'telegram' || settings?.authProvider === 'both');
  const hasCloud = hasGoogle || hasTg;

  if (dot) {
    if (!hasCloud) {
      dot.className = 'avatar-sync-dot';
    } else if (syncState === 'syncing') {
      dot.className = 'avatar-sync-dot syncing';
    } else if (syncState === 'synced') {
      dot.className = 'avatar-sync-dot synced';
    } else {
      dot.className = 'avatar-sync-dot offline';
    }
  }

  const syncSub = document.getElementById('syncStatusSub');
  if (syncSub) {
    const lastText = settings?.lastSyncAt
      ? `${isBn() ? 'সর্বশেষ সিঙ্ক' : 'Last synced'}: ${fmtDateTime(settings.lastSyncAt)}`
      : (isBn() ? 'এখনো সিঙ্ক হয়নি' : 'Not synced yet');
    const syncingText = (hasGoogle && hasTg)
      ? (isBn() ? 'Google ও Telegram-এ সিঙ্ক হচ্ছে...' : 'Syncing Google & Telegram...')
      : (hasGoogle
        ? (isBn() ? 'Google Drive-এ সিঙ্ক হচ্ছে...' : 'Syncing with Google Drive...')
        : (isBn() ? 'টেলিগ্রামে সিঙ্ক হচ্ছে...' : 'Syncing with Telegram...'));
    syncSub.textContent = syncState === 'syncing'
      ? syncingText
      : (syncMessage || lastText);
  }
  const syncPushBtn = document.getElementById('syncPushBtn');
  if (syncPushBtn) {
    syncPushBtn.disabled = syncState === 'syncing';
    syncPushBtn.textContent = syncState === 'syncing' ? (isBn() ? 'সিঙ্ক হচ্ছে...' : 'Syncing...') : (isBn() ? 'সিঙ্ক করুন' : 'Sync Now');
  }
}

let pinLockoutTimer = null;

function setBackgroundInert(locked) {
  const topbar = document.querySelector('.topbar');
  const workspace = document.querySelector('.workspace');
  [topbar, workspace].forEach((el) => {
    if (!el) return;
    el.inert = Boolean(locked);
    if (locked) el.setAttribute('aria-hidden', 'true');
    else el.removeAttribute('aria-hidden');
  });
}

function renderPinLockOverlay() {
  const { settings } = getStoreState();
  const overlay = document.getElementById('pinLockOverlay');
  if (!overlay) return;
  const loggedIntoMode = Boolean(settings?.authProvider && settings?.accountMode && !settings?.needsModeSelection);
  const locked = Boolean(loggedIntoMode && settings?.appPinEnabled && settings?.appPinHash && !ui.pinUnlocked);
  setBackgroundInert(locked);
  overlay.classList.toggle('open', locked);
  if (!locked) {
    overlay.innerHTML = '';
    return;
  }

  const bn = isBn();
  const curLen = ui.pinDraft.length;
  const now = Date.now();
  const effectiveLockedUntil = Math.max(Number(settings?.pinLockedUntil) || 0, ui.pinLockedUntil || 0);
  const effectiveFailCount = Math.max(Number(settings?.pinFailCount) || 0, ui.pinFailCount || 0);
  const waitSec = effectiveLockedUntil > now ? Math.ceil((effectiveLockedUntil - now) / 1000) : 0;
  const lockedOut = waitSec > 0;
  const padDisabled = lockedOut || ui.pinVerifying;
  const errLine = lockedOut
    ? (bn ? `অনেকবার ভুল পিন! ${fmtNum(waitSec)} সেকেন্ড অপেক্ষা করুন` : `Too many attempts. Wait ${waitSec}s`)
    : (ui.pinErrorMsg || '');

  overlay.innerHTML = `
    <div class="brand-icon" style="width:48px;height:48px;border-radius:14px;margin-bottom:12px">${ICONS.lock}</div>
    <div style="font-size:18px;font-weight:700;color:var(--text-primary)">${bn ? 'NC Khata লক করা আছে' : 'NC Khata Locked'}</div>
    <div class="row-sub" style="margin-top:4px">${bn ? '৪ সংখ্যার সিকিউরিটি পিন দিন' : 'Enter your 4-digit security PIN'}</div>
    <div class="pin-dots">
      ${[0, 1, 2, 3].map((i) => `<span class="pin-dot ${i < curLen ? 'filled' : ''}"></span>`).join('')}
    </div>
    <div class="pin-err-msg" id="pinErrMsg">${esc(errLine)}</div>
    <div class="pin-pad">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => `<button type="button" class="pin-key" data-pkey="${d}" ${padDisabled ? 'disabled' : ''}>${bn ? BN_DIGITS[Number(d)] : d}</button>`).join('')}
      <button type="button" class="pin-key muted" id="pinClearBtn" ${padDisabled ? 'disabled' : ''}>${bn ? 'মুছুন' : 'Clear'}</button>
      <button type="button" class="pin-key" data-pkey="0" ${padDisabled ? 'disabled' : ''}>${bn ? BN_DIGITS[0] : '0'}</button>
      <button type="button" class="pin-key muted" id="pinBackBtn" ${padDisabled ? 'disabled' : ''}>${ICONS.backspace}</button>
    </div>
    <button type="button" class="pin-forgot-btn" id="pinForgotBtn">${bn ? 'পিন ভুলে গেছেন? লগআউট করে রিসেট করুন' : 'Forgot PIN? Sign out to reset'}</button>
  `;

  if (lockedOut) {
    if (pinLockoutTimer) clearTimeout(pinLockoutTimer);
    pinLockoutTimer = setTimeout(() => {
      pinLockoutTimer = null;
      if (Date.now() >= effectiveLockedUntil) {
        ui.pinLockedUntil = 0;
        ui.pinErrorMsg = '';
        if (settings?.pinLockedUntil) {
          updateSettings({ pinLockedUntil: 0 }, { silentUi: true });
        }
      }
      renderPinLockOverlay();
    }, 1000);
  }

  overlay.querySelectorAll('[data-pkey]').forEach((btn) => {
    btn.onclick = async () => {
      if (ui.pinVerifying || Date.now() < effectiveLockedUntil || ui.pinDraft.length >= 4) return;
      ui.pinErrorMsg = '';
      ui.pinDraft += btn.dataset.pkey;
      if (ui.pinDraft.length === 4) {
        const entered = ui.pinDraft;
        ui.pinVerifying = true;
        renderPinLockOverlay();
        try {
          const ok = await verifyAppPin(entered);
          if (ok) {
            ui.pinUnlocked = true;
            ui.pinDraft = '';
            ui.pinFailCount = 0;
            ui.pinLockedUntil = 0;
            ui.pinErrorMsg = '';
            if (settings?.pinFailCount || settings?.pinLockedUntil) {
              await updateSettings({ pinFailCount: 0, pinLockedUntil: 0 }, { silentUi: true });
            }
            render();
          } else {
            ui.pinDraft = '';
            let nextFail = effectiveFailCount + 1;
            let nextLocked = 0;
            if (nextFail >= 5) {
              nextLocked = Date.now() + 30000;
              nextFail = 0;
              ui.pinErrorMsg = bn ? '৫ বার ভুল পিন! ৩০ সেকেন্ডের জন্য লক হয়েছে' : '5 wrong attempts. Locked for 30s';
            } else {
              ui.pinErrorMsg = bn ? 'ভুল পিন! আবার চেষ্টা করুন' : 'Incorrect PIN. Try again';
            }
            ui.pinFailCount = nextFail;
            ui.pinLockedUntil = nextLocked;
            await updateSettings({ pinFailCount: nextFail, pinLockedUntil: nextLocked }, { silentUi: true });
            ui.pinVerifying = false;
            showToast(ui.pinErrorMsg);
            renderPinLockOverlay();
          }
        } finally {
          ui.pinVerifying = false;
        }
      } else {
        renderPinLockOverlay();
      }
    };
  });

  document.getElementById('pinClearBtn').onclick = () => {
    if (ui.pinVerifying || Date.now() < effectiveLockedUntil) return;
    ui.pinDraft = '';
    ui.pinErrorMsg = '';
    renderPinLockOverlay();
  };
  document.getElementById('pinBackBtn').onclick = () => {
    if (ui.pinVerifying || Date.now() < effectiveLockedUntil) return;
    ui.pinDraft = ui.pinDraft.slice(0, -1);
    ui.pinErrorMsg = '';
    renderPinLockOverlay();
  };
  document.getElementById('pinForgotBtn').onclick = async () => {
    const provider = settings?.authProvider;
    const hasGoogle = provider === 'google' || provider === 'both' || Boolean(settings?.googleUser);
    const hasTg = provider === 'telegram' || provider === 'both' || Boolean(settings?.telegramUser);
    const msg = (hasGoogle && hasTg)
      ? (bn
        ? 'লগআউট করলে PIN লক রিসেট হবে। পরে আবার Google অথবা Telegram যেকোনো একটি দিয়ে লগইন করলে আপনার সব হিসাব ফিরে আসবে।'
        : 'Signing out resets this PIN lock. Sign back in with Google or Telegram to restore all your data.')
      : (hasGoogle
        ? (bn
          ? 'লগআউট করলে PIN লক রিসেট হবে। পরে আবার Google দিয়ে লগইন করলে আপনার সব হিসাব Google Drive থেকে ফিরে আসবে।'
          : 'Signing out resets this PIN lock. Sign back in with Google to restore all your data from Google Drive.')
        : (hasTg
          ? (bn
            ? 'লগআউট করলে PIN লক রিসেট হবে। পরে আবার টেলিগ্রাম OTP দিয়ে লগইন করলে আপনার সব হিসাব টেলিগ্রাম ভল্ট থেকে ফিরে আসবে।'
            : 'Signing out resets this PIN lock. Sign back in with Telegram OTP to restore all your data.')
          : (bn
            ? 'আপনি অফলাইন মোডে আছেন। PIN রিসেট করতে লগআউট করলে এই ডিভাইসে থাকা অফলাইন হিসাবগুলো মুছে যাবে (আগে JSON ব্যাকআপ না থাকলে)।'
            : 'You are in offline mode. Signing out to reset this PIN will clear unsynced local data on this device.')));
    const ok = await openConfirmDialog({
      title: bn ? 'PIN ভুলে গেছেন?' : 'Forgot PIN?',
      message: msg,
      confirmLabel: bn ? 'লগআউট ও PIN রিসেট' : 'Sign out & reset PIN',
      danger: true,
      dismissible: false
    });
    if (ok) {
      resetUiSessionFilters();
      await logoutCurrentProvider();
    }
  };
}

function render() {
  const { vault, settings } = getStoreState();
  if (!vault || !settings) return;

  const activeEl = document.activeElement;
  const activeId = activeEl && ['searchInput', 'custSearchInput', 'qTarget', 'qMsg', 'phoneInput', 'otpInput'].includes(activeEl.id) ? activeEl.id : '';
  const selStart = activeEl && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
  const selEnd = activeEl && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

  const bn = isBn();
  const dark = settings.isDark !== false;
  const personal = isPersonalMode();
  document.body.classList.toggle('lang-bn', bn);
  applyThemeToDocument(settings.customBgColor || '', dark);

  const nativeApp = isCapacitorNative();
  const loggedIntoMode = Boolean(settings.authProvider && settings.accountMode && !settings.needsModeSelection);

  const frame = document.getElementById('appFrame');
  frame.classList.toggle('wide-mode', !nativeApp && !!ui.wideMode);
  frame.classList.toggle('logged-in', loggedIntoMode);

  document.getElementById('brandMark').innerHTML = '<img src="/icon-192.png" alt="NC Khata" class="brand-logo-img" />';
  document.getElementById('topTitle').textContent = t('appName');

  updateTopProfileButton();

  const subEl = document.getElementById('topSub');
  const dock = document.getElementById('dockWrap');
  const navEl = document.getElementById('bottomNav');

  if (!settings.authProvider) {
    subEl.textContent = t('subLogin');
    dock.style.display = 'none';
    renderLogin();
    renderPinLockOverlay();
    return;
  }

  if (settings.needsModeSelection || !settings.accountMode) {
    subEl.textContent = bn ? 'অ্যাকাউন্টের ধরন নির্বাচন' : 'Choose account type';
    dock.style.display = 'none';
    renderModeSelection();
    renderPinLockOverlay();
    return;
  }

  const pinLocked = Boolean(settings.appPinEnabled && settings.appPinHash && !ui.pinUnlocked);
  if (pinLocked) {
    if (document.getElementById('modalBackdrop')?.classList.contains('open')) {
      closeModal(true);
    }
    document.getElementById('mainContent').innerHTML = '';
    dock.style.display = 'none';
    renderPinLockOverlay();
    return;
  }

  const modeBadge = personal ? (bn ? 'ব্যক্তিগত' : 'Personal') : (bn ? 'ব্যবসা' : 'Business');
  subEl.textContent = `${shopDisplayName()} · ${modeBadge}`;
  document.getElementById('railFooter').innerHTML = `
    <div style="font-weight:600;color:var(--text-primary);margin-bottom:2px">${esc(shopDisplayName())}</div>
    <div>${personal ? (bn ? 'ব্যক্তিগত হিসাব' : 'Personal ledger') : esc(vault.profile?.shopAddress || '')}</div>
    <div style="margin-top:6px;font-size:11px;color:var(--text-muted)">${bn ? 'সিঙ্ক' : 'Sync'}: ${settings.lastSyncAt ? fmtDateTime(settings.lastSyncAt) : (bn ? 'লোকাল' : 'Local')}</div>
  `;

  // In Personal mode, hide the Business-only Activity/Alerts tab (keep 4 clean tabs)
  if (personal && ui.tab === 'alerts') ui.tab = 'cashbox';
  navEl.classList.toggle('cols-4', personal);
  document.querySelectorAll('[data-tab="alerts"]').forEach((btn) => {
    btn.style.display = personal ? 'none' : '';
  });

  dock.style.display = 'block';
  document.querySelectorAll('[data-ico]').forEach((el) => { el.innerHTML = ICONS[el.dataset.ico]; });
  document.querySelectorAll('[data-lbl]').forEach((el) => {
    const key = el.dataset.lbl;
    if (personal && key === 'navCashbox') el.textContent = t('navCashboxPersonal');
    else if (personal && key === 'navBaki') el.textContent = t('navBakiPersonal');
    else el.textContent = t(key);
  });
  document.querySelectorAll('.nav-item, .rail-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === ui.tab);
  });

  const content = document.getElementById('mainContent');
  if (ui.tab === 'cashbox') renderCashbox(content);
  else if (ui.tab === 'baki') renderBaki(content);
  else if (ui.tab === 'reports') renderReports(content);
  else if (ui.tab === 'alerts') renderAlerts(content);
  else if (ui.tab === 'settings') renderSettings(content);
  renderPinLockOverlay();

  if (activeId) {
    const restored = document.getElementById(activeId);
    if (restored) {
      restored.focus();
      if (selStart !== null && selEnd !== null && typeof restored.setSelectionRange === 'function') {
        try { restored.setSelectionRange(selStart, selEnd); } catch {}
      }
    }
  }
}

function renderLogin() {
  const { settings } = getStoreState();
  const el = document.getElementById('mainContent');
  const bn = isBn();

  const startQrFlow = async () => {
    ui.loginMode = 'qr';
    ui.loginError = '';
    ui.googleError = '';
    ui.qrSvg = '';
    render();
    try {
      const user = await startTelegramQrLogin(settings.tgApiId, settings.tgApiHash, {
        onQrSvg: (svg) => {
          ui.qrSvg = svg;
          const holder = document.getElementById('qrSvgHolder');
          if (holder) holder.innerHTML = svg;
        },
        onScanned: () => showToast(bn ? 'স্ক্যান হয়েছে! যাচাই হচ্ছে...' : 'QR scanned! Verifying...'),
        getPassword: async (hint) => {
          const val = await openPromptDialog({
            title: bn ? 'টেলিগ্রাম টু-স্টেপ পাসওয়ার্ড' : 'Telegram 2FA Password',
            message: hint ? `${bn ? 'ইঙ্গিত' : 'Hint'}: ${hint}` : (bn ? 'আপনার টেলিগ্রাম টু-স্টেপ পাসওয়ার্ড দিন' : 'Enter your Telegram two-step password'),
            placeholder: '••••••••',
            isPassword: true,
            dismissible: false
          });
          return val || '';
        }
      });
      await completeTelegramAuth(user);
      clearLoginUiState();
      showToast(bn ? 'টেলিগ্রাম কনফার্ম হয়েছে' : 'Telegram verified');
    } catch (err) {
      if (!String(err?.message || '').toLowerCase().includes('abort')) {
        ui.qrSvg = '';
        ui.loginError = String(err?.message || err);
        render();
      }
    }
  };

  const linkingTgFromGoogle = Boolean(settings.linkingFromLocal && settings.googleUser);
  const googleReady = isGoogleAuthConfigured() && !linkingTgFromGoogle;
  const anyBusy = ui.loginBusy || ui.googleBusy;
  const headingText = linkingTgFromGoogle
    ? (bn ? 'টেলিগ্রাম যুক্ত করুন (ডুয়াল সিঙ্ক)' : 'Connect Telegram (Dual Sync)')
    : t('loginTitle');
  const descText = linkingTgFromGoogle
    ? (bn ? 'Google Drive-এর পাশাপাশি Telegram-ও যুক্ত করলে দুটি জায়গাতেই একই হিসাব অটোমেটিক সিঙ্ক থাকবে।' : 'Link Telegram alongside Google Drive so both clouds automatically stay synchronized.')
    : t('loginDesc');

  el.innerHTML = `
    <div class="view-anim" style="max-width:390px;margin:14px auto 0">
      <h2 style="margin:0 0 6px;font-size:21px;font-weight:700;letter-spacing:-0.015em">${headingText}</h2>
      <p style="margin:0 0 16px;font-size:13px;color:var(--text-secondary);line-height:1.55">${descText}</p>

      ${googleReady ? `
        <button type="button" class="btn btn-google btn-pill" id="googleLoginBtn" ${anyBusy ? 'disabled' : ''}>
          ${ICONS.google}
          <span>${ui.googleBusy ? (bn ? 'Google যাচাই হচ্ছে...' : 'Connecting Google...') : (bn ? 'Google দিয়ে এগিয়ে যান' : 'Continue with Google')}</span>
        </button>
        ${ui.googleError ? `
          <div id="googleErrorBox" style="margin-top:8px;padding:10px 12px;border-radius:12px;border:1px solid var(--negative);background:var(--surface);color:var(--text-primary);font-size:12.5px;line-height:1.5">${esc(ui.googleError)}</div>
        ` : ''}
        <div class="auth-divider"><span>${bn ? 'অথবা Telegram দিয়ে লগইন করুন' : 'or sign in with Telegram'}</span></div>
      ` : ''}

      <div class="segmented-track" style="margin-bottom:12px">
        <button class="seg-btn ${ui.loginMode === 'phone' ? 'active' : ''}" id="modePhoneBtn" ${anyBusy ? 'disabled' : ''}>${bn ? 'মোবাইল নম্বর' : 'Phone Number'}</button>
        <button class="seg-btn ${ui.loginMode === 'qr' ? 'active' : ''}" id="modeQrBtn" ${anyBusy ? 'disabled' : ''}>${bn ? 'QR স্ক্যান' : 'QR Login'}</button>
      </div>

      ${ui.loginMode === 'qr' ? `
        <div class="card" style="text-align:center">
          <div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px">
            ${bn ? 'টেলিগ্রাম অ্যাপ → Settings → Devices → Link Desktop Device দিয়ে স্ক্যান করুন' : 'Open Telegram → Settings → Devices → Link Desktop Device'}
          </div>
          <div class="qr-box" id="qrSvgHolder">${ui.loginError ? `<div style="font-size:12.5px;color:var(--text-secondary);padding:16px">${bn ? 'QR পাওয়া যায়নি' : 'QR unavailable'}</div>` : (ui.qrSvg || (bn ? 'QR লোড হচ্ছে...' : 'Loading QR...'))}</div>
          ${ui.loginError ? `
            <div style="color:var(--negative);font-size:12.5px;margin-top:8px">${esc(ui.loginError)}</div>
            <button type="button" class="btn btn-secondary btn-pill" id="qrRetryBtn" style="margin-top:10px" ${anyBusy ? 'disabled' : ''}>${bn ? 'নতুন QR তৈরি করুন' : 'Generate new QR'}</button>
          ` : ''}
        </div>
      ` : `
        <div class="card">
          <label class="label-sm" style="display:block;margin-bottom:6px">${t('phoneLbl')}</label>
          <input class="input" id="phoneInput" placeholder="017XXXXXXXX বা +88017..." value="${esc(ui.loginPhone)}" ${ui.loginStep !== 'phone' || anyBusy ? 'disabled' : ''} />

          ${ui.loginStep === 'otp' ? `
            <label class="label-sm" style="display:block;margin-bottom:6px">${t('otpLbl')}</label>
            <input class="input" id="otpInput" placeholder="12345" value="${esc(ui.loginOtpDraft)}" ${anyBusy ? 'disabled' : ''} />
          ` : ''}

          ${ui.loginStep === '2fa' ? `
            <label class="label-sm" style="display:block;margin-bottom:6px">${t('twoFaLbl')} ${ui.loginHint ? `(${esc(ui.loginHint)})` : ''}</label>
            ${pwdInputHtml('twoFaInput', '••••••••', '', anyBusy)}
          ` : ''}

          ${ui.loginError ? `<div style="color:var(--negative);font-size:12.5px;margin-bottom:10px">${esc(ui.loginError)}</div>` : ''}

          <button class="btn btn-primary btn-pill" id="tgSubmitBtn" ${anyBusy ? 'disabled' : ''}>
            ${ui.loginBusy ? (bn ? 'অপেক্ষা করুন...' : 'Please wait...') : (ui.loginStep === 'phone' ? t('sendOtp') : t('verifyBtn'))}
          </button>

          ${ui.loginStep === 'otp' ? `
            <div class="grid-2" style="margin-top:8px;margin-bottom:0">
              <button class="btn btn-secondary btn-pill" id="resendCodeBtn" ${anyBusy ? 'disabled' : ''}>${bn ? 'আবার কোড পাঠান' : 'Resend'}</button>
              <button class="btn btn-secondary btn-pill" id="resetPhoneBtn" ${anyBusy ? 'disabled' : ''}>${bn ? 'নম্বর বদলান' : 'Change'}</button>
            </div>
          ` : (ui.loginStep === '2fa' ? `
            <button class="btn btn-secondary btn-pill" id="resetPhoneBtn" style="margin-top:8px" ${anyBusy ? 'disabled' : ''}>${bn ? 'নম্বর বদলান' : 'Change'}</button>
          ` : '')}
        </div>
      `}

      ${settings.linkingFromLocal
        ? `<button class="btn btn-secondary btn-pill" id="backToLocalBtn" ${anyBusy ? 'disabled' : ''}>← ${linkingTgFromGoogle ? (bn ? 'অ্যাপে ফিরে যান' : 'Back to app') : (bn ? 'অফলাইন মোডে ফিরে যান' : 'Back to offline mode')}</button>`
        : `<button class="btn btn-secondary btn-pill" id="localStartBtn" ${anyBusy ? 'disabled' : ''}>${t('demoBtn')}</button>`
      }
      <div style="text-align:center;margin-top:14px;font-size:12px;color:var(--text-muted)">
        <a href="/privacy.html" id="loginPrivacyLink" target="_blank" rel="noopener noreferrer" style="color:var(--text-secondary);text-decoration:underline">${bn ? 'প্রাইভেসি পলিসি (Privacy Policy)' : 'Privacy Policy'}</a>
      </div>
    </div>
  `;

  const loginPrivacy = document.getElementById('loginPrivacyLink');
  if (loginPrivacy && isCapacitorNative()) {
    loginPrivacy.onclick = (e) => {
      e.preventDefault();
      openExternalUrl('https://nc-khata.netlify.app/privacy.html');
    };
  }

  const googleBtn = document.getElementById('googleLoginBtn');
  if (googleBtn) {
    googleBtn.onclick = async () => {
      cancelTelegramQrLogin();
      ui.googleBusy = true;
      ui.loginError = '';
      ui.googleError = '';
      render();
      try {
        const gUser = await signInWithGoogle();
        await completeGoogleAuth(gUser);
        clearLoginUiState();
        showToast(bn ? 'Google Drive ব্যাকআপ যুক্ত হয়েছে' : 'Connected with Google Drive');
      } catch (err) {
        ui.googleError = String(err?.message || err);
      } finally {
        ui.googleBusy = false;
        render();
      }
    };
  }

  document.getElementById('modePhoneBtn').onclick = () => {
    cancelTelegramQrLogin();
    ui.loginMode = 'phone';
    ui.loginError = '';
    ui.googleError = '';
    render();
  };

  document.getElementById('modeQrBtn').onclick = startQrFlow;
  const qrRetryBtn = document.getElementById('qrRetryBtn');
  if (qrRetryBtn) qrRetryBtn.onclick = startQrFlow;

  const localBtn = document.getElementById('localStartBtn');
  if (localBtn) {
    localBtn.onclick = async () => {
      cancelTelegramQrLogin();
      clearLoginUiState();
      await startLocalOfflineSession();
    };
  }

  const backLocalBtn = document.getElementById('backToLocalBtn');
  if (backLocalBtn) {
    backLocalBtn.onclick = async () => {
      cancelTelegramQrLogin();
      clearLoginUiState();
      await cancelLinkingTelegramFromLocal();
    };
  }

  const resetBtn = document.getElementById('resetPhoneBtn');
  if (resetBtn) {
    resetBtn.onclick = () => {
      ui.loginStep = 'phone';
      ui.loginOtpDraft = '';
      ui.loginError = '';
      ui.loginHint = '';
      render();
    };
  }

  const phoneInp = document.getElementById('phoneInput');
  if (phoneInp) {
    phoneInp.oninput = (e) => { ui.loginPhone = e.target.value; };
  }
  const otpInp = document.getElementById('otpInput');
  if (otpInp) {
    otpInp.oninput = (e) => { ui.loginOtpDraft = e.target.value; };
  }

  const resendBtn = document.getElementById('resendCodeBtn');
  if (resendBtn) {
    resendBtn.onclick = async () => {
      ui.loginBusy = true;
      ui.loginError = '';
      render();
      try {
        await resendTelegramLoginCode(settings.tgApiId, settings.tgApiHash);
        showToast(bn ? 'নতুন কোড পাঠানো হয়েছে' : 'New code sent');
      } catch (err) {
        ui.loginError = String(err?.message || err);
      } finally {
        ui.loginBusy = false;
        render();
      }
    };
  }

  wirePasswordToggles(el);

  const submitBtn = document.getElementById('tgSubmitBtn');
  if (submitBtn) {
    submitBtn.onclick = async () => {
      ui.loginError = '';
      ui.googleError = '';
      if (ui.loginStep === 'phone') {
        const phone = document.getElementById('phoneInput').value.trim();
        if (!phone) {
          ui.loginError = bn ? 'মোবাইল নম্বর লিখুন' : 'Enter phone number';
          render();
          return;
        }
        ui.loginPhone = phone;
        ui.loginBusy = true;
        render();
        try {
          const res = await sendTelegramLoginCode(settings.tgApiId, settings.tgApiHash, phone);
          if (res.alreadyLoggedIn && res.user) {
            await completeTelegramAuth(res.user);
            clearLoginUiState();
            return;
          }
          ui.loginStep = 'otp';
          showToast(bn ? 'আপনার টেলিগ্রাম অ্যাপে কোড গেছে' : 'Code sent to your Telegram app');
        } catch (err) {
          ui.loginError = String(err?.message || err);
        } finally {
          ui.loginBusy = false;
          render();
        }
      } else if (ui.loginStep === 'otp') {
        const code = document.getElementById('otpInput').value.trim();
        if (!code) {
          ui.loginError = bn ? 'কোড লিখুন' : 'Enter verification code';
          render();
          return;
        }
        ui.loginBusy = true;
        render();
        try {
          const res = await verifyTelegramCode(settings.tgApiId, settings.tgApiHash, code);
          if (res.needPassword) {
            ui.loginStep = '2fa';
            ui.loginHint = res.hint || '';
          } else if (res.user) {
            await completeTelegramAuth(res.user);
            clearLoginUiState();
            return;
          }
        } catch (err) {
          ui.loginError = String(err?.message || err);
        } finally {
          ui.loginBusy = false;
          render();
        }
      } else if (ui.loginStep === '2fa') {
        const pwd = document.getElementById('twoFaInput').value;
        if (!pwd) {
          ui.loginError = bn ? 'টু-স্টেপ পাসওয়ার্ড লিখুন' : 'Enter two-step password';
          render();
          return;
        }
        ui.loginBusy = true;
        render();
        try {
          const user = await verifyTelegram2FA(settings.tgApiId, settings.tgApiHash, pwd);
          await completeTelegramAuth(user);
          clearLoginUiState();
          return;
        } catch (err) {
          ui.loginError = String(err?.message || err);
        } finally {
          ui.loginBusy = false;
          render();
        }
      }
    };
  }
}

function renderModeSelection() {
  const el = document.getElementById('mainContent');
  const bn = isBn();
  el.innerHTML = `
    <div class="view-anim" style="max-width:410px;margin:20px auto 0">
      <h2 style="margin:0 0 6px;font-size:21px;font-weight:700">
        ${bn ? 'আপনি কিসের জন্য হিসাব রাখবেন?' : 'How will you use NC Khata?'}
      </h2>
      <p style="margin:0 0 18px;font-size:13px;color:var(--text-secondary);line-height:1.55">
        ${bn ? 'একটি বেছে নিন। আপনার অ্যাকাউন্টটি এই মোডেই সংরক্ষিত থাকবে এবং পরবর্তীতে লগইন করলে সরাসরি এটিই চালু হবে।' : 'Choose one option. Your account will stay locked to this workspace on future logins.'}
      </p>

      <button class="mode-choice-card" id="pickPersonalBtn">
        <div class="row-left">
          <div class="icon-slot" style="color:var(--accent)">${ICONS.user}</div>
          <div>
            <div class="row-title" style="font-size:15.5px">${bn ? 'নিজের জন্য (Personal)' : 'Personal use'}</div>
            <div class="row-sub" style="white-space:normal;margin-top:4px;line-height:1.45">
              ${bn ? 'নিজের আয়-ব্যয় (নোট/খাত ঐচ্ছিক) এবং কার কাছে টাকা পাবেন বা কে পাবে—সহজ ব্যক্তিগত হিসাব।' : 'Simple personal income/expenses with optional notes and who owes whom.'}
            </div>
          </div>
        </div>
      </button>

      <button class="mode-choice-card" id="pickBusinessBtn">
        <div class="row-left">
          <div class="icon-slot" style="color:var(--accent)">${ICONS.store}</div>
          <div>
            <div class="row-title" style="font-size:15.5px">${bn ? 'ব্যবসার জন্য (Business)' : 'Business / Shop'}</div>
            <div class="row-sub" style="white-space:normal;margin-top:4px;line-height:1.45">
              ${bn ? 'দোকানের ক্যাশবক্স, ভাউচার রিসিট প্রিন্ট, কাস্টমার-মহাজন বাকি খাতা, তাগাদা ও পূর্ণাঙ্গ রিপোর্ট।' : 'Full shop cashbox, receipt vouchers, customer/supplier credit ledger, and statements.'}
            </div>
          </div>
        </div>
      </button>

      <button class="btn btn-secondary btn-pill" id="modeLogoutBtn" style="margin-top:6px">← ${bn ? 'লগআউট / অন্য অ্যাকাউন্টে যান' : 'Sign out / Switch account'}</button>
    </div>
  `;

  const pBtn = document.getElementById('pickPersonalBtn');
  const bBtn = document.getElementById('pickBusinessBtn');
  const outBtn = document.getElementById('modeLogoutBtn');
  const pickMode = async (mode, msg) => {
    pBtn.disabled = true;
    bBtn.disabled = true;
    outBtn.disabled = true;
    try {
      ui.tab = 'cashbox';
      ui.selectedCustomerId = null;
      await finalizeAccountMode(mode);
      showToast(msg);
    } finally {
      pBtn.disabled = false;
      bBtn.disabled = false;
      outBtn.disabled = false;
    }
  };

  pBtn.onclick = () => pickMode('personal', bn ? 'ব্যক্তিগত হিসাব চালু হয়েছে' : 'Personal workspace ready');
  bBtn.onclick = () => pickMode('business', bn ? 'ব্যবসার হিসাব চালু হয়েছে' : 'Business workspace ready');
  outBtn.onclick = async () => {
    outBtn.disabled = true;
    clearLoginUiState();
    resetUiSessionFilters();
    await logoutCurrentProvider();
  };
}

function activeTransactions() {
  return (getStoreState().vault?.transactions || []).filter((t) => !t.deleted);
}

function activeCustomers() {
  return (getStoreState().vault?.customers || []).filter((c) => !c.deleted);
}

function renderCashListHost(periodTxs) {
  const host = document.getElementById('cashListHost');
  if (!host) return;
  const personal = isPersonalMode();
  const bn = isBn();
  const listTitle = personal ? t('recentTxPersonal') : t('recentTx');
  const q = ui.search.trim().toLowerCase();

  const list = periodTxs
    .filter((x) => {
      if (ui.filterType !== 'all' && x.type !== ui.filterType) return false;
      if (ui.pmFilter !== 'all' && (x.pm || 'cash') !== ui.pmFilter) return false;
      if (q) {
        const hay = `${x.voucher || ''} ${x.category || ''} ${fmtCat(x.category)} ${x.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const tA = new Date(a.created_at || 0).getTime() || 0;
      const tB = new Date(b.created_at || 0).getTime() || 0;
      if (tB !== tA) return tB - tA;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

  if (periodTxs.length === 0 && !q && ui.filterType === 'all' && ui.pmFilter === 'all') {
    host.innerHTML = `
      <div class="section-bar">
        <span class="section-heading">${listTitle}</span>
        <span class="section-count">${fmtNum(0)}</span>
      </div>
      <div class="empty-state-card">
        <div class="empty-ico">${ICONS.wallet}</div>
        <div class="empty-title">${bn ? 'এখনো কোনো লেনদেন লেখা হয়নি' : 'No entries recorded yet'}</div>
        <div class="empty-desc">${bn ? 'আপনার প্রতিদিনের আয়-ব্যয়ের হিসাব এখান থেকেই শুরু করুন' : 'Start tracking your daily income and expenses here'}</div>
        <button class="mini-action-btn primary" id="emptyAddCashBtn" style="margin-top:12px">${ICONS.plus} ${personal ? t('addIncomePersonal') : t('addIncome')}</button>
      </div>
    `;
    const emptyBtn = document.getElementById('emptyAddCashBtn');
    if (emptyBtn) emptyBtn.onclick = () => openCashModal('income');
    return;
  }

  // Group filtered items by local calendar day
  const groups = [];
  const groupMap = new Map();
  for (const tx of list) {
    const key = localDayKey(tx.created_at);
    let grp = groupMap.get(key);
    if (!grp) {
      grp = { key, label: formatDateGroupLabel(tx.created_at), net: 0, items: [] };
      groupMap.set(key, grp);
      groups.push(grp);
    }
    grp.items.push(tx);
    grp.net = roundMoney(grp.net + (tx.type === 'income' ? (Number(tx.amount) || 0) : -(Number(tx.amount) || 0)));
  }

  host.innerHTML = `
    <div class="section-bar">
      <span class="section-heading">${listTitle}</span>
      <span class="section-count">${fmtNum(list.length)}</span>
    </div>

    ${list.length === 0 ? `
      <div class="empty-state-card">
        <div class="empty-ico">${ICONS.search}</div>
        <div class="empty-title">${bn ? 'কোনো হিসাব পাওয়া যায়নি' : 'No matching entries'}</div>
        <div class="empty-desc">${bn ? 'ফিল্টার বা সার্চ বদলে আবার দেখুন' : 'Try clearing your search or changing filters'}</div>
      </div>
    ` : groups.map((g) => `
      <div class="date-group-hdr">
        <span>${esc(g.label)}</span>
        <span class="${g.net >= 0 ? 'text-pos' : 'text-neg'}">${g.net > 0 ? '+' : (g.net < 0 ? '-' : '')}${fmtMoneyDisplay(Math.abs(g.net))}</span>
      </div>
      <div class="list-group" style="margin-bottom:8px">
        ${g.items.map((tx) => `
          <div class="list-row clickable" data-vch="${esc(tx.id)}">
            <div class="row-left">
              <div class="icon-slot ${tx.type === 'income' ? 'text-pos' : 'text-neg'}">
                ${tx.type === 'income' ? ICONS.inArrow : ICONS.outArrow}
              </div>
              <div style="min-width:0;flex:1">
                <div class="row-title-wrap">
                  <span class="row-title">${esc(fmtCat(tx.category || (tx.type === 'income' ? 'General Income' : 'General Expense')))}</span>
                  <span class="neutral-pill">${esc(fmtPmLabel(tx.pm))}</span>
                  ${!personal && tx.voucher ? `<span class="voucher-code">#${esc(tx.voucher)}</span>` : ''}
                </div>
                <div class="row-sub">${tx.note ? `<span class="bn-ledger">${esc(tx.note)}</span> · ` : ''}${fmtDateTime(tx.created_at)}</div>
              </div>
            </div>
            <div class="row-right">
              <div class="row-amount ${tx.type === 'income' ? 'text-pos' : 'text-neg'}">${tx.type === 'income' ? '+' : '-'}${fmtMoneyDisplay(tx.amount)}</div>
              ${!personal ? `<div class="row-sub">${bn ? 'রিসিট দেখুন' : 'Receipt'}</div>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    `).join('')}
  `;

  host.querySelectorAll('[data-vch]').forEach((row) => {
    row.onclick = () => {
      const tx = activeTransactions().find((x) => x.id === row.dataset.vch);
      if (!tx) return;
      if (personal) openCashModal(tx.type, tx);
      else openVoucherModal(tx);
    };
  });
}

function renderCashbox(el) {
  const { settings } = getStoreState();
  const personal = isPersonalMode();
  const bn = isBn();
  const hiddenBal = Boolean(settings?.hideBalances);
  const allTx = activeTransactions();
  const periodTxs = allTx.filter((x) => matchesPeriod(x.created_at));
  const income = roundMoney(periodTxs.filter((x) => x.type === 'income').reduce((a, b) => a + (Number(b.amount) || 0), 0));
  const expense = roundMoney(periodTxs.filter((x) => x.type === 'expense').reduce((a, b) => a + (Number(b.amount) || 0), 0));
  const net = roundMoney(income - expense);
  const custs = activeCustomers();
  const pabo = roundMoney(custs.reduce((s, c) => s + Math.max(0, custBalance(c)), 0));
  const topReceivables = custs
    .filter((c) => custBalance(c) > 0)
    .sort((a, b) => custBalance(b) - custBalance(a))
    .slice(0, 3);

  const pmTotals = { cash: 0, bkash: 0, nagad: 0, bank: 0 };
  for (const x of periodTxs) {
    const key = ['cash', 'bkash', 'nagad', 'bank'].includes(x.pm) ? x.pm : 'cash';
    pmTotals[key] = roundMoney(pmTotals[key] + (x.type === 'income' ? (Number(x.amount) || 0) : -(Number(x.amount) || 0)));
  }

  const periodTagMap = { today: t('pToday'), week: t('pWeek'), month: t('pMonth') };
  const periodTag = ui.period !== 'all' && periodTagMap[ui.period] ? ` (${periodTagMap[ui.period]})` : '';
  const netLabel = (personal ? t('netCashPersonal') : t('netCash')) + periodTag;
  const inLabel = personal ? t('todaySalePersonal') : t('todaySale');
  const addInLabel = personal ? t('addIncomePersonal') : t('addIncome');
  const filterInLabel = personal ? t('incomePersonal') : t('income');
  const eyeIcon = hiddenBal ? ICONS.eyeOff : ICONS.eye;

  el.innerHTML = `
    <div class="view-anim">
      <div class="desktop-kpi-strip">
        <div class="stat-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="label-sm">${netLabel}</span>
            <button type="button" class="balance-eye-btn js-bal-eye" title="${bn ? 'ব্যালেন্স দেখান/লুকান' : 'Show/Hide balance'}">${eyeIcon}</button>
          </div>
          <div class="stat-figure">${fmtMoneyDisplay(net)}</div>
        </div>
        <div class="stat-card"><div class="label-sm">${inLabel}</div><div class="stat-figure text-pos">+${fmtMoneyDisplay(income)}</div></div>
        <div class="stat-card"><div class="label-sm">${t('todayExpense')}</div><div class="stat-figure text-neg">-${fmtMoneyDisplay(expense)}</div></div>
        <div class="stat-card"><div class="label-sm">${personal ? t('totalPaboPersonal') : t('duePaboMini')}</div><div class="stat-figure">${fmtMoneyDisplay(pabo)}</div></div>
      </div>

      <div class="wide-grid">
        <div>
          <div class="hero-surface mobile-hero-only">
            <div class="hero-top">
              <div style="display:flex;align-items:center;gap:5px">
                <span class="label-sm">${netLabel}</span>
                <button type="button" class="balance-eye-btn js-bal-eye" title="${bn ? 'ব্যালেন্স দেখান/লুকান' : 'Show/Hide balance'}">${eyeIcon}</button>
              </div>
              <span class="date-pill">${todayLabel()}</span>
            </div>
            <div class="hero-main-row">
              <div class="balance-figure">${fmtMoneyDisplay(net)}</div>
              <div class="sparkline-box">${buildSparklineSvg(allTx, { width: 94, height: 36, gradId: 'spMob' })}</div>
            </div>
            <div class="metrics-strip">
              <div><div class="label-sm">${inLabel}</div><div class="metric-val text-pos">+${fmtMoneyDisplay(income)}</div></div>
              <div><div class="label-sm">${t('todayExpense')}</div><div class="metric-val text-neg">-${fmtMoneyDisplay(expense)}</div></div>
              <div><div class="label-sm">${personal ? (bn ? 'আমি পাবো' : 'Owed to me') : t('duePaboMini')}</div><div class="metric-val">${fmtMoneyDisplay(pabo)}</div></div>
            </div>
          </div>

          <div class="pm-strip">
            ${['cash', 'bkash', 'nagad', 'bank'].map((pm) => `
              <button type="button" class="pm-pill ${ui.pmFilter === pm ? 'active' : ''}" data-pmf="${pm}">
                <div class="pm-pill-lbl">${esc(fmtPmLabel(pm))}</div>
                <div class="pm-pill-val">${fmtMoneyDisplay(pmTotals[pm])}</div>
              </button>
            `).join('')}
          </div>

          <div class="grid-2">
            <button class="btn btn-primary btn-pill" id="addInBtn">${ICONS.plus} ${addInLabel}</button>
            <button class="btn btn-secondary btn-pill" id="addExBtn">${ICONS.minus} ${t('addExpense')}</button>
          </div>

          <div class="period-bar" style="margin-bottom:12px">
            <button class="period-chip ${ui.period === 'all' ? 'active' : ''}" data-p="all">${t('pAll')}</button>
            <button class="period-chip ${ui.period === 'today' ? 'active' : ''}" data-p="today">${t('pToday')}</button>
            <button class="period-chip ${ui.period === 'week' ? 'active' : ''}" data-p="week">${t('pWeek')}</button>
            <button class="period-chip ${ui.period === 'month' ? 'active' : ''}" data-p="month">${t('pMonth')}</button>
          </div>

          ${!personal ? `
            <div class="desktop-side-panel">
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                  <span class="section-heading">${bn ? 'ক্যাশফ্লো গতিপ্রকৃতি' : 'Cashflow trend'}</span>
                  <span class="date-pill">${todayLabel()}</span>
                </div>
                <div style="padding:6px 0">${buildSparklineSvg(allTx, { width: 320, height: 58, gradId: 'spDesk' })}</div>
              </div>
              <div class="card" style="margin-bottom:0">
                <div class="section-heading" style="margin-bottom:8px">${bn ? 'শীর্ষ বকেয়া কাস্টমার' : 'Top receivables'}</div>
                ${topReceivables.map((c) => `
                  <div class="kv-row" style="cursor:pointer" data-jumpcust="${esc(c.id)}">
                    <span class="bn-ledger">${esc(c.name)}</span>
                    <strong class="text-pos">${fmtMoneyDisplay(custBalance(c))}</strong>
                  </div>
                `).join('') || `<div class="row-sub">${bn ? 'কোনো বকেয়া নেই' : 'No receivables'}</div>`}
              </div>
            </div>
          ` : ''}
        </div>

        <div>
          <div class="toolbar-stack">
            <div class="search-wrap">
              <span class="search-icon">${ICONS.search}</span>
              <input class="input" id="searchInput" placeholder="${personal ? (bn ? 'খাত বা নোট খুঁজুন...' : 'Search note or category...') : (bn ? 'ভাউচার নং, খাত বা বিবরণ খুঁজুন...' : 'Search voucher, category, or note...')}" value="${esc(ui.search)}" />
            </div>

            <div class="segmented-track">
              <button class="seg-btn ${ui.filterType === 'all' ? 'active' : ''}" data-f="all">${t('all')}</button>
              <button class="seg-btn ${ui.filterType === 'income' ? 'active' : ''}" data-f="income">${filterInLabel}</button>
              <button class="seg-btn ${ui.filterType === 'expense' ? 'active' : ''}" data-f="expense">${t('expense')}</button>
            </div>
          </div>

          <div id="cashListHost"></div>
        </div>
      </div>
    </div>
  `;

  renderCashListHost(periodTxs);

  document.getElementById('addInBtn').onclick = () => openCashModal('income');
  document.getElementById('addExBtn').onclick = () => openCashModal('expense');
  el.querySelectorAll('.js-bal-eye').forEach((b) => {
    b.onclick = () => updateSettings({ hideBalances: !hiddenBal });
  });
  el.querySelectorAll('[data-pmf]').forEach((b) => {
    b.onclick = () => {
      ui.pmFilter = ui.pmFilter === b.dataset.pmf ? 'all' : b.dataset.pmf;
      render();
    };
  });
  document.getElementById('searchInput').oninput = (e) => {
    ui.search = e.target.value;
    renderCashListHost(periodTxs);
  };
  el.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { ui.filterType = b.dataset.f; render(); }; });
  el.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { ui.period = b.dataset.p; render(); }; });
  el.querySelectorAll('[data-jumpcust]').forEach((r) => {
    r.onclick = () => { ui.tab = 'baki'; ui.selectedCustomerId = r.dataset.jumpcust; render(); };
  });
}

function openVoucherModal(tx) {
  const { vault } = getStoreState();
  const bn = isBn();
  const subParts = [vault.profile?.shopAddress || '', vault.profile?.shopPhone || ''].filter(Boolean).join(' · ');
  openModal(`
    <div class="voucher-sheet">
      <div class="voucher-head">
        <div>
          <div style="font-size:15px;font-weight:700;color:var(--text-primary)">${esc(shopDisplayName())}</div>
          ${subParts ? `<div style="font-size:11.5px;color:var(--text-muted)">${esc(subParts)}</div>` : ''}
        </div>
        <span class="neutral-pill">#${esc(tx.voucher || 'VCH-100')}</span>
      </div>
      <div class="voucher-line"><span>${bn ? 'ধরন' : 'Type'}</span><strong>${tx.type === 'income' ? t('income') : t('expense')}</strong></div>
      <div class="voucher-line"><span>${bn ? 'খাত' : 'Category'}</span><strong>${esc(fmtCat(tx.category))}</strong></div>
      <div class="voucher-line"><span>${bn ? 'মাধ্যম' : 'Method'}</span><strong>${esc(fmtPmLabel(tx.pm))}</strong></div>
      <div class="voucher-line"><span>${bn ? 'তারিখ ও সময়' : 'Date & time'}</span><strong>${fmtDateTime(tx.created_at)}</strong></div>
      <div class="voucher-line"><span>${bn ? 'বিবরণ' : 'Note'}</span><strong class="bn-ledger">${esc(tx.note || '—')}</strong></div>
      <div class="voucher-line" style="border-top:1px solid var(--border);margin-top:6px;padding-top:10px;font-size:15px">
        <span>${bn ? 'মোট পরিমাণ' : 'Total amount'}</span>
        <strong class="${tx.type === 'income' ? 'text-pos' : 'text-neg'}">${fmtMoney(tx.amount)}</strong>
      </div>
    </div>
    <div class="grid-3">
      <button class="btn btn-secondary btn-pill" id="vPrintBtn">${ICONS.print} ${bn ? 'প্রিন্ট' : 'Print'}</button>
      <button class="btn btn-secondary btn-pill" id="vShareImgBtn">${ICONS.share} ${bn ? 'ছবি শেয়ার' : 'Share'}</button>
      <button class="btn btn-secondary btn-pill" id="vEditBtn">${ICONS.edit} ${bn ? 'এডিট' : 'Edit'}</button>
    </div>
    <button class="btn btn-danger-outline btn-pill" id="vDelBtn">${ICONS.trash} ${bn ? 'ভাউচার মুছুন' : 'Delete voucher'}</button>
  `, null, true);

  document.getElementById('vPrintBtn').onclick = () => printCurrentPage(`${shopDisplayName()} Voucher`, true);
  document.getElementById('vShareImgBtn').onclick = async () => {
    const shareBtn = document.getElementById('vShareImgBtn');
    shareBtn.disabled = true;
    try {
      const dataUrl = renderVoucherPngDataUrl({
        shopName: shopDisplayName(),
        shopAddress: vault.profile?.shopAddress || '',
        shopPhone: vault.profile?.shopPhone || '',
        voucher: tx.voucher || 'VCH-100',
        typeLabel: tx.type === 'income' ? t('income') : t('expense'),
        categoryLabel: fmtCat(tx.category),
        pmLabel: fmtPmLabel(tx.pm),
        dateStr: fmtDateTime(tx.created_at),
        note: tx.note || '—',
        amountStr: fmtMoney(tx.amount),
        isIncome: tx.type === 'income',
        isBn: bn
      });
      await sharePngDataUrl(`${safeFilename(tx.voucher || 'receipt', 'receipt')}.png`, dataUrl, bn ? 'রিসিট ছবি প্রস্তুত' : 'Receipt image ready');
    } finally {
      if (document.getElementById('vShareImgBtn')) document.getElementById('vShareImgBtn').disabled = false;
    }
  };
  document.getElementById('vEditBtn').onclick = () => { closeModal(); openCashModal(tx.type, tx); };
  const vDelBtn = document.getElementById('vDelBtn');
  vDelBtn.onclick = async () => {
    vDelBtn.disabled = true;
    try {
      await mutateVault((v) => {
        const now = Date.now();
        const target = v.transactions.find((x) => x.id === tx.id);
        if (target) {
          target.deleted = true;
          target.updatedAt = now;
        }
        syncLinkedBakiEntryFromTxDelete(v, tx.id, now);
      });
      closeModal();
      showToast(bn ? 'ভাউচার মুছে ফেলা হয়েছে' : 'Voucher deleted');
    } finally {
      if (document.getElementById('vDelBtn')) document.getElementById('vDelBtn').disabled = false;
    }
  };
}

function syncLinkedBakiEntryFromTxEdit(v, txId, { amount, pm, createdAtIso, now }) {
  if (!txId || !Array.isArray(v.customers)) return;
  for (const cust of v.customers) {
    if (!cust || !Array.isArray(cust.entries)) continue;
    let touched = false;
    for (const e of cust.entries) {
      if (e && !e.deleted && e.linkedTxId === txId) {
        e.amount = amount;
        e.pm = pm;
        e.created_at = createdAtIso;
        e.updatedAt = now;
        touched = true;
      }
    }
    if (touched) cust.updatedAt = now;
  }
}

function syncLinkedBakiEntryFromTxDelete(v, txId, now) {
  if (!txId || !Array.isArray(v.customers)) return;
  for (const cust of v.customers) {
    if (!cust || !Array.isArray(cust.entries)) continue;
    let touched = false;
    for (const e of cust.entries) {
      if (e && !e.deleted && e.linkedTxId === txId) {
        e.deleted = true;
        e.updatedAt = now;
        touched = true;
      }
    }
    if (touched) cust.updatedAt = now;
  }
}

function openCashModal(type, existingTx = null) {
  let chosenPm = existingTx ? (existingTx.pm || 'cash') : 'cash';
  const bn = isBn();
  const personal = isPersonalMode();
  const dateVal = toLocalDateInputValue(existingTx?.created_at);

  if (personal) {
    const quickPersonalCats = type === 'income'
      ? (bn ? ['বেতন / আয়', 'উপহার / বোনাস', 'ফেরত পেলাম', 'অন্যান্য'] : ['Salary', 'Bonus', 'Refund', 'Other'])
      : (bn ? ['বাজার', 'বাসা ভাড়া', 'যাতায়াত', 'খাবার', 'বিল', 'অন্যান্য'] : ['Groceries', 'Rent', 'Transport', 'Food', 'Bills', 'Other']);

    openModal(`
      <h3 style="margin:0 0 12px;font-size:17px;font-weight:600">
        ${existingTx ? (bn ? 'হিসাব সম্পাদনা' : 'Edit entry') : (type === 'income' ? t('addIncomePersonal') : t('addExpense'))}
      </h3>
      <input class="input" id="mAmt" type="text" inputmode="decimal" value="${esc(existingTx ? existingTx.amount : '')}" placeholder="${bn ? 'টাকার পরিমাণ (যেমন 500 বা 250*2)' : 'Amount (e.g. 500 or 250*2)'}" autofocus />
      <div class="calc-preview" id="calcPreview"></div>
      <div class="preset-row">
        ${[100, 500, 1000, 5000].map((v) => `<button type="button" class="preset-btn" data-add="${v}">+${fmtMoney(v)}</button>`).join('')}
      </div>
      <div class="pm-grid" id="pmSelector">
        ${['cash', 'bkash', 'nagad', 'bank'].map((k) => `<button type="button" class="pm-choice ${k === chosenPm ? 'active' : ''}" data-pm="${k}">${esc(fmtPmLabel(k))}</button>`).join('')}
      </div>
      <input class="input" id="mDate" type="date" value="${esc(dateVal)}" />
      <input class="input" id="mCatPersonal" value="${esc(existingTx ? (existingTx.category || '') : '')}" placeholder="${type === 'income' ? (bn ? 'কোথা থেকে আসছে? (ঐচ্ছিক)' : 'Source? (optional)') : (bn ? 'কোন খাতে খরচ? (ঐচ্ছিক)' : 'Expense category? (optional)')}" />
      <div class="period-bar" style="margin-bottom:10px">
        ${quickPersonalCats.map((c) => `<button type="button" class="period-chip" data-pcat="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
      <input class="input" id="mNote" value="${esc(existingTx ? (existingTx.note || '') : '')}" placeholder="${bn ? 'নোট লিখতে চাইলে লিখুন (ঐচ্ছিক)' : 'Optional note'}" />
      <button class="btn btn-primary btn-pill" id="mSave">${bn ? 'সেভ করুন' : 'Save'}</button>
      ${existingTx ? `<button class="btn btn-danger-outline btn-pill" id="mDelPersonal" style="margin-top:8px">${ICONS.trash} ${bn ? 'মুছে ফেলুন' : 'Delete'}</button>` : ''}
    `, async () => {
      const amt = evalMathExpr(document.getElementById('mAmt').value);
      if (!amt || amt <= 0) {
        showToast(bn ? 'সঠিক টাকার পরিমাণ লিখুন' : 'Enter a valid amount');
        return;
      }
      const customCat = document.getElementById('mCatPersonal').value.trim();
      const cat = customCat || (type === 'income' ? 'General Income' : 'General Expense');
      const note = document.getElementById('mNote').value.trim();
      const chosenDateStr = document.getElementById('mDate').value;
      const createdAtIso = combineDateWithTime(chosenDateStr, existingTx?.created_at);

      await mutateVault((v) => {
        const now = Date.now();
        if (existingTx) {
          const target = v.transactions.find((x) => x.id === existingTx.id);
          if (target) {
            target.amount = amt;
            target.pm = chosenPm;
            target.category = cat;
            target.note = note;
            target.created_at = createdAtIso;
            target.updatedAt = now;
          }
          syncLinkedBakiEntryFromTxEdit(v, existingTx.id, { amount: amt, pm: chosenPm, createdAtIso, now });
        } else {
          v.transactions.unshift({
            id: uid(),
            type,
            amount: amt,
            pm: chosenPm,
            category: cat,
            note,
            created_at: createdAtIso,
            updatedAt: now,
            deleted: false
          });
        }
      });
      closeModal();
    });

    const catInput = document.getElementById('mCatPersonal');
    document.querySelectorAll('[data-pcat]').forEach((b) => {
      b.onclick = () => { catInput.value = b.dataset.pcat; };
    });
    const delBtn = document.getElementById('mDelPersonal');
    if (delBtn && existingTx) {
      delBtn.onclick = async () => {
        delBtn.disabled = true;
        try {
          await mutateVault((v) => {
            const now = Date.now();
            const target = v.transactions.find((x) => x.id === existingTx.id);
            if (target) { target.deleted = true; target.updatedAt = now; }
            syncLinkedBakiEntryFromTxDelete(v, existingTx.id, now);
          });
          closeModal();
          showToast(bn ? 'মুছে ফেলা হয়েছে' : 'Deleted');
        } finally {
          if (document.getElementById('mDelPersonal')) document.getElementById('mDelPersonal').disabled = false;
        }
      };
    }
  } else {
    const baseCats = type === 'income'
      ? ['Daily Sale', 'Baki Collection', 'Wholesale Order', 'Other Income']
      : ['Stock Purchase', 'Shop Rent', 'Transport & Tea', 'Electricity & Bills', 'Staff Salary', 'General Expense'];
    const cats = existingTx?.category && !baseCats.includes(existingTx.category)
      ? [existingTx.category, ...baseCats]
      : baseCats;

    openModal(`
      <h3 style="margin:0 0 12px;font-size:17px;font-weight:600">${existingTx ? (bn ? 'ভাউচার সম্পাদনা' : 'Edit voucher') : (type === 'income' ? t('addIncome') : t('addExpense'))}</h3>
      <input class="input" id="mAmt" type="text" inputmode="decimal" value="${esc(existingTx ? existingTx.amount : '')}" placeholder="${bn ? 'টাকার পরিমাণ বা হিসাব লিখুন (যেমন 250*4)' : 'Amount or math (e.g. 250*4)'}" autofocus />
      <div class="calc-preview" id="calcPreview"></div>
      <div class="preset-row">
        ${[100, 500, 1000, 5000].map((v) => `<button type="button" class="preset-btn" data-add="${v}">+${fmtMoney(v)}</button>`).join('')}
      </div>
      <div class="pm-grid" id="pmSelector">
        ${['cash', 'bkash', 'nagad', 'bank'].map((k) => `<button type="button" class="pm-choice ${k === chosenPm ? 'active' : ''}" data-pm="${k}">${esc(fmtPmLabel(k))}</button>`).join('')}
      </div>
      <input class="input" id="mDate" type="date" value="${esc(dateVal)}" />
      <select class="input" id="mCat">
        ${cats.map((c) => `<option value="${esc(c)}" ${existingTx && existingTx.category === c ? 'selected' : ''}>${esc(fmtCat(c))}</option>`).join('')}
      </select>
      <input class="input" id="mNote" value="${esc(existingTx ? (existingTx.note || '') : '')}" placeholder="${bn ? 'ভাউচার নোট বা রেফারেন্স' : 'Voucher note or reference'}" />
      <button class="btn btn-primary btn-pill" id="mSave">${bn ? 'ভাউচার সংরক্ষণ করুন' : 'Save voucher'}</button>
    `, async () => {
      const amt = evalMathExpr(document.getElementById('mAmt').value);
      if (!amt || amt <= 0) {
        showToast(bn ? 'সঠিক টাকার পরিমাণ লিখুন' : 'Enter a valid amount');
        return;
      }
      const cat = document.getElementById('mCat').value;
      const note = document.getElementById('mNote').value.trim();
      const chosenDateStr = document.getElementById('mDate').value;
      const createdAtIso = combineDateWithTime(chosenDateStr, existingTx?.created_at);

      await mutateVault((v) => {
        const now = Date.now();
        if (existingTx) {
          const target = v.transactions.find((x) => x.id === existingTx.id);
          if (target) {
            target.amount = amt;
            target.pm = chosenPm;
            target.category = cat;
            target.note = note;
            target.created_at = createdAtIso;
            target.updatedAt = now;
          }
          syncLinkedBakiEntryFromTxEdit(v, existingTx.id, { amount: amt, pm: chosenPm, createdAtIso, now });
        } else {
          const num = nextVoucherNumber(v.transactions);
          v.transactions.unshift({
            id: uid(),
            voucher: `VCH-${num}`,
            type,
            amount: amt,
            pm: chosenPm,
            category: cat,
            note,
            created_at: createdAtIso,
            updatedAt: now,
            deleted: false
          });
        }
      });
      closeModal();
    });
  }

  const amtInput = document.getElementById('mAmt');
  const previewEl = document.getElementById('calcPreview');
  const updateCalc = () => {
    const val = evalMathExpr(amtInput.value);
    previewEl.textContent = (val && /[+\-*/]/.test(amtInput.value)) ? `= ${fmtMoney(val)}` : '';
  };
  amtInput.oninput = updateCalc;
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.onclick = () => {
      const cur = evalMathExpr(amtInput.value) || 0;
      amtInput.value = String(roundMoney(cur + Number(btn.dataset.add)));
      updateCalc();
    };
  });
  document.querySelectorAll('#pmSelector .pm-choice').forEach((btn) => {
    btn.onclick = () => {
      chosenPm = btn.dataset.pm;
      document.querySelectorAll('#pmSelector .pm-choice').forEach((x) => x.classList.toggle('active', x === btn));
    };
  });
}

function renderBakiListHost(allCusts) {
  const host = document.getElementById('bakiListHost');
  if (!host) return;
  const personal = isPersonalMode();
  const bn = isBn();
  const q = ui.custSearch.trim().toLowerCase();

  const custs = allCusts.filter((c) => {
    const bal = custBalance(c);
    if (ui.bakiFilter === 'pabo' && bal <= 0) return false;
    if (ui.bakiFilter === 'dibo' && bal >= 0) return false;
    if (q && !(`${c.name} ${c.contact || ''}`.toLowerCase().includes(q))) return false;
    return true;
  });

  host.innerHTML = custs.length === 0 ? `
    <div class="empty-state-card">
      <div class="empty-ico">${ICONS.book}</div>
      <div class="empty-title">
        ${q || ui.bakiFilter !== 'all'
          ? (bn ? 'কোনো হিসাব পাওয়া যায়নি' : 'No matching entries')
          : (personal ? (bn ? 'এখনও কোনো পাওনা-দেনার হিসাব যোগ করা হয়নি' : 'No entries added yet') : (bn ? 'এখনও কোনো কাস্টমার যোগ করা হয়নি' : 'No customers added yet'))}
      </div>
      <div class="empty-desc">
        ${q || ui.bakiFilter !== 'all'
          ? (bn ? 'ফিল্টার বা সার্চ বদলে আবার দেখুন' : 'Try clearing your search or filter')
          : (bn ? 'যাকে বাকি দিয়েছেন বা যার কাছে পাবেন তার নাম যোগ করুন' : 'Add your first contact to track receivables and payables')}
      </div>
    </div>
  ` : `
    <div class="list-group">
      ${custs.map((c) => {
        const bal = custBalance(c);
        const entryCount = activeCustomerEntries(c).length;
        const roleLabel = c.role === 'supplier' ? (bn ? 'মহাজন' : 'Supplier') : (bn ? 'কাস্টমার' : 'Customer');
        const statusTxt = bal > 0
          ? (personal ? (bn ? 'আমি পাবো' : 'Owed to me') : (bn ? 'পাবো' : 'Receivable'))
          : (bal < 0 ? (personal ? (bn ? 'সে পাবে' : 'I owe') : (bn ? 'দিবো' : 'Payable')) : (bn ? 'পরিশোধিত' : 'Settled'));
        const initChar = (c.name || '?').trim().slice(0, 1);
        return `
          <div class="list-row clickable" data-cust="${esc(c.id)}">
            <div class="row-left">
              <div class="avatar-slot">${esc(initChar)}</div>
              <div style="min-width:0;flex:1">
                <div class="row-title-wrap">
                  <span class="row-title bn-ledger">${esc(c.name)}</span>
                  ${!personal ? `<span class="neutral-pill">${esc(roleLabel)}</span>` : ''}
                </div>
                <div class="row-sub">${esc(c.contact || '—')} · ${fmtNum(entryCount)} ${bn ? 'টি এন্ট্রি' : 'txns'}</div>
              </div>
            </div>
            <div class="row-right">
              <div class="row-amount ${bal > 0 ? 'text-pos' : (bal < 0 ? 'text-neg' : '')}">${fmtMoneyDisplay(Math.abs(bal))}</div>
              <div class="row-sub">${statusTxt}</div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  host.querySelectorAll('[data-cust]').forEach((card) => {
    card.onclick = () => { ui.selectedCustomerId = card.dataset.cust; render(); };
  });
}

function renderBaki(el) {
  const personal = isPersonalMode();
  const bn = isBn();
  const allCusts = activeCustomers();
  if (ui.selectedCustomerId) {
    const c = allCusts.find((x) => x.id === ui.selectedCustomerId);
    if (c) return renderCustomerDetail(el, c);
  }
  const pabo = roundMoney(allCusts.reduce((s, c) => s + Math.max(0, custBalance(c)), 0));
  const dibo = roundMoney(allCusts.reduce((s, c) => s + Math.max(0, -custBalance(c)), 0));
  const netDue = roundMoney(pabo - dibo);

  el.innerHTML = `
    <div class="wide-grid view-anim">
      <div>
        <div class="hero-surface">
          <div class="label-sm">${t('netLedger')}</div>
          <div class="balance-figure" style="margin:6px 0 14px">${fmtMoneyDisplay(netDue)}</div>
          <div class="grid-2" style="margin-bottom:0;padding-top:12px;border-top:1px solid var(--border)">
            <div><div class="label-sm">${personal ? t('totalPaboPersonal') : t('totalPabo')}</div><div class="metric-val text-pos">${fmtMoneyDisplay(pabo)}</div></div>
            <div><div class="label-sm">${personal ? t('totalDiboPersonal') : t('totalDibo')}</div><div class="metric-val text-neg">${fmtMoneyDisplay(dibo)}</div></div>
          </div>
        </div>
        <button class="btn btn-primary btn-pill" id="addCustBtn" style="margin-bottom:14px">${ICONS.userPlus} ${personal ? t('addPerson') : t('addCustomer')}</button>
      </div>

      <div>
        <div class="toolbar-stack">
          <div class="search-wrap">
            <span class="search-icon">${ICONS.search}</span>
            <input class="input" id="custSearchInput" placeholder="${bn ? 'নাম বা নম্বর খুঁজুন...' : 'Search name or phone...'}" value="${esc(ui.custSearch)}" />
          </div>

          <div class="segmented-track">
            <button class="seg-btn ${ui.bakiFilter === 'all' ? 'active' : ''}" data-bf="all">${t('all')} (${fmtNum(allCusts.length)})</button>
            <button class="seg-btn ${ui.bakiFilter === 'pabo' ? 'active' : ''}" data-bf="pabo">${personal ? (bn ? 'আমি পাবো' : 'Owed to me') : (bn ? 'পাবো' : 'Receivable')}</button>
            <button class="seg-btn ${ui.bakiFilter === 'dibo' ? 'active' : ''}" data-bf="dibo">${personal ? (bn ? 'সে পাবে' : 'I owe') : (bn ? 'দিবো' : 'Payable')}</button>
          </div>
        </div>

        <div id="bakiListHost"></div>
      </div>
    </div>
  `;

  renderBakiListHost(allCusts);

  document.getElementById('custSearchInput').oninput = (e) => {
    ui.custSearch = e.target.value;
    renderBakiListHost(allCusts);
  };
  el.querySelectorAll('[data-bf]').forEach((b) => { b.onclick = () => { ui.bakiFilter = b.dataset.bf; render(); }; });
  document.getElementById('addCustBtn').onclick = () => {
    openModal(`
      <h3 style="margin:0 0 12px;font-size:17px;font-weight:600">${personal ? t('addPerson') : t('addCustomer')}</h3>
      <input class="input" id="cName" placeholder="${personal ? (bn ? 'ব্যক্তির নাম' : 'Person name') : (bn ? 'কাস্টমার বা মহাজনের নাম' : 'Party name')}" />
      ${!personal ? `
        <select class="input" id="cRole">
          <option value="customer">${bn ? 'কাস্টমার (খুচরা/পাইকারি)' : 'Customer'}</option>
          <option value="supplier">${bn ? 'মহাজন / সাপ্লায়ার' : 'Supplier'}</option>
        </select>
      ` : ''}
      <input class="input" id="cContact" placeholder="${bn ? 'মোবাইল নম্বর বা @username (ঐচ্ছিক)' : 'Phone or @username (optional)'}" />
      <button class="btn btn-primary btn-pill" id="mSave">${bn ? 'সেভ করুন' : 'Save'}</button>
    `, async () => {
      const name = document.getElementById('cName').value.trim();
      if (!name) {
        showToast(bn ? 'নাম লিখুন' : 'Enter a name');
        return;
      }
      const roleEl = document.getElementById('cRole');
      const role = roleEl ? roleEl.value : 'person';
      const contact = document.getElementById('cContact').value.trim();
      await mutateVault((v) => {
        v.customers.unshift({
          id: uid(),
          name,
          role,
          contact,
          entries: [],
          updatedAt: Date.now(),
          deleted: false
        });
      });
      closeModal();
    });
  };
}

function openEditCustomerModal(c) {
  const bn = isBn();
  const personal = isPersonalMode();
  openModal(`
    <h3 style="margin:0 0 12px;font-size:17px;font-weight:600">${personal ? (bn ? 'ব্যক্তির তথ্য সম্পাদনা' : 'Edit person') : (bn ? 'কাস্টমার তথ্য সম্পাদনা' : 'Edit party')}</h3>
    <input class="input" id="ecName" value="${esc(c.name)}" placeholder="${personal ? (bn ? 'ব্যক্তির নাম' : 'Person name') : (bn ? 'কাস্টমার বা মহাজনের নাম' : 'Party name')}" />
    ${!personal ? `
      <select class="input" id="ecRole">
        <option value="customer" ${c.role !== 'supplier' ? 'selected' : ''}>${bn ? 'কাস্টমার (খুচরা/পাইকারি)' : 'Customer'}</option>
        <option value="supplier" ${c.role === 'supplier' ? 'selected' : ''}>${bn ? 'মহাজন / সাপ্লায়ার' : 'Supplier'}</option>
      </select>
    ` : ''}
    <input class="input" id="ecContact" value="${esc(c.contact || '')}" placeholder="${bn ? 'মোবাইল নম্বর বা @username (ঐচ্ছিক)' : 'Phone or @username (optional)'}" />
    <button class="btn btn-primary btn-pill" id="mSave">${bn ? 'সংরক্ষণ করুন' : 'Save changes'}</button>
    <button class="btn btn-danger-outline btn-pill" id="ecDelBtn" style="margin-top:8px">${ICONS.trash} ${personal ? (bn ? 'ব্যক্তি মুছুন' : 'Delete person') : (bn ? 'কাস্টমার মুছুন' : 'Delete party')}</button>
  `, async () => {
    const name = document.getElementById('ecName').value.trim();
    if (!name) {
      showToast(bn ? 'নাম লিখুন' : 'Enter a name');
      return;
    }
    const roleEl = document.getElementById('ecRole');
    const role = roleEl ? roleEl.value : (c.role || 'person');
    const contact = document.getElementById('ecContact').value.trim();
    await mutateVault((v) => {
      const target = v.customers.find((x) => x.id === c.id);
      if (target) {
        target.name = name;
        target.role = role;
        target.contact = contact;
        target.updatedAt = Date.now();
      }
    });
    closeModal();
    showToast(bn ? 'তথ্য আপডেট হয়েছে' : 'Updated');
  });

  const ecDelBtn = document.getElementById('ecDelBtn');
  ecDelBtn.onclick = async () => {
    const ok = await openConfirmDialog({
      title: personal ? (bn ? 'ব্যক্তি মুছবেন?' : 'Delete person?') : (bn ? 'কাস্টমার মুছবেন?' : 'Delete party?'),
      message: bn ? `"${c.name}" এবং এর সব হিসাব স্থায়ীভাবে মুছে ফেলতে চান?` : `Delete "${c.name}" and all entries?`,
      confirmLabel: bn ? 'হ্যাঁ, মুছুন' : 'Delete',
      danger: true
    });
    if (!ok) return;
    const now = Date.now();
    await mutateVault((v) => {
      const target = v.customers.find((x) => x.id === c.id);
      if (target) {
        const linkedIds = new Set((target.entries || []).map((e) => e.linkedTxId).filter(Boolean));
        if (linkedIds.size > 0) {
          for (const tx of v.transactions || []) {
            if (linkedIds.has(tx.id)) {
              tx.deleted = true;
              tx.updatedAt = now;
            }
          }
        }
        target.deleted = true;
        target.updatedAt = now;
        target.entries = (target.entries || []).map((e) => ({ ...e, deleted: true, updatedAt: now }));
      }
    });
    ui.selectedCustomerId = null;
    closeModal();
    showToast(bn ? 'মুছে ফেলা হয়েছে' : 'Deleted');
  };
}

function renderCustomerDetail(el, c) {
  const { settings } = getStoreState();
  const personal = isPersonalMode();
  const bal = custBalance(c);
  const bn = isBn();
  const activeEntries = activeCustomerEntries(c);
  const chronological = [...activeEntries].sort((a, b) => {
    const tA = new Date(a.created_at || 0).getTime() || 0;
    const tB = new Date(b.created_at || 0).getTime() || 0;
    if (tA !== tB) return tA - tB;
    return (a.updatedAt || 0) - (b.updatedAt || 0);
  });
  let running = 0;
  const withRunning = chronological.map((e) => {
    running = roundMoney(running + (e.type === 'bakiGiven' ? (Number(e.amount) || 0) : -(Number(e.amount) || 0)));
    return { ...e, runningAfter: running };
  }).reverse();

  const dialDigits = extractPhoneDigits(c.contact);
  const telHref = formatTelHref(c.contact);
  const amtText = fmtMoney(Math.abs(bal));
  const shop = shopDisplayName();
  let reminderText;
  if (bal > 0) {
    reminderText = bn
      ? (personal
        ? `আসসালামু আলাইকুম ${c.name}, আমার পাওনা হিসাবের বাকি ${amtText}। ধন্যবাদ।`
        : `আসসালামু আলাইকুম ${c.name}, ${shop} থেকে আপনার হিসাবের বাকি ${amtText}। ধন্যবাদ।`)
      : (personal
        ? `Hello ${c.name}, gentle reminder for the balance of ${amtText} owed to me. Thank you.`
        : `Hello ${c.name}, gentle reminder from ${shop} regarding your pending due balance of ${amtText}. Thank you.`);
  } else if (bal < 0) {
    reminderText = bn
      ? (personal
        ? `আসসালামু আলাইকুম ${c.name}, আমাদের হিসাবে আপনার পাওনা ${amtText} রয়েছে। ধন্যবাদ।`
        : `আসসালামু আলাইকুম ${c.name}, ${shop}-এর হিসাবে আপনার পাওনা ${amtText} রয়েছে। ধন্যবাদ।`)
      : (personal
        ? `Hello ${c.name}, confirmation that I owe a balance of ${amtText}. Thank you.`
        : `Hello ${c.name}, confirmation from ${shop} that your payable balance is ${amtText}. Thank you.`);
  } else {
    reminderText = bn
      ? (personal
        ? `আসসালামু আলাইকুম ${c.name}, আপনার সাথে পাওনা-দেনার হিসাব পরিশোধিত (${amtText})। ধন্যবাদ।`
        : `আসসালামু আলাইকুম ${c.name}, ${shop}-এর সাথে আপনার হিসাব পরিশোধিত (${amtText})। ধন্যবাদ।`)
      : (personal
        ? `Hello ${c.name}, our account balance is completely settled (${amtText}). Thank you.`
        : `Hello ${c.name}, your account with ${shop} is completely settled (${amtText}). Thank you.`);
  }

  const balanceTitleText = bal > 0
    ? (personal ? (bn ? 'আমি পাবো' : 'Owed to me') : (bn ? 'বর্তমান পাবো (জের)' : 'Closing receivable'))
    : (bal < 0
      ? (personal ? (bn ? 'সে পাবে' : 'I owe') : (bn ? 'বর্তমান দিবো (জের)' : 'Closing payable'))
      : (bn ? 'পরিশোধিত (হিসাব সমান)' : 'Settled'));

  el.innerHTML = `
    <div class="view-anim">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <button class="top-btn" id="backCust">← ${bn ? 'তালিকায় ফিরুন' : 'Back'}</button>
        ${!personal ? `<button class="top-btn" id="printCustBtn">${ICONS.print} ${bn ? 'খতিয়ান প্রিন্ট' : 'Print statement'}</button>` : ''}
      </div>
      <div class="hero-surface">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
          <div style="min-width:0;flex:1">
            <div class="bn-ledger" style="font-size:19px;font-weight:700">${esc(c.name)}</div>
            <div class="row-sub">${esc(c.contact || '—')}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            ${!personal ? `<span class="neutral-pill">${c.role === 'supplier' ? (bn ? 'মহাজন' : 'Supplier') : (bn ? 'কাস্টমার' : 'Customer')}</span>` : ''}
            <button class="mini-action-btn" id="editCustBtn">${ICONS.edit} ${bn ? 'এডিট' : 'Edit'}</button>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
          <span class="label-sm">${balanceTitleText}</span>
          <strong class="stat-figure ${bal > 0 ? 'text-pos' : (bal < 0 ? 'text-neg' : '')}" style="margin:0">${fmtMoneyDisplay(Math.abs(bal))}</strong>
        </div>
        <div class="quick-contact-bar">
          ${telHref ? `<button type="button" class="q-chip" id="callCustBtn">${ICONS.phoneCall} ${bn ? 'কল' : 'Call'}</button>` : ''}
          ${dialDigits ? `
            <button type="button" class="q-chip" id="waCustBtn">${ICONS.whatsapp} WhatsApp</button>
            <button type="button" class="q-chip" id="smsCustBtn">${ICONS.sms} SMS</button>
          ` : ''}
          ${bal > 0 && c.contact ? `<button type="button" class="q-chip" id="remindBtn">${ICONS.send} ${bn ? 'টেলিগ্রাম' : 'Telegram'}</button>` : ''}
          <button type="button" class="q-chip" id="shareCustImgBtn">${ICONS.share} ${bn ? 'খতিয়ান ছবি' : 'Ledger PNG'}</button>
        </div>
      </div>

      <div class="grid-2">
        ${(!personal && c.role === 'supplier') ? `
          <button class="btn btn-secondary btn-pill" id="jomaBtn">${ICONS.plus} ${bn ? 'বাকিতে মাল ক্রয়' : 'Credit purchase'}</button>
          <button class="btn btn-primary btn-pill" id="bakiBtn">${ICONS.minus} ${bn ? 'মহাজনকে পরিশোধ' : 'Pay supplier'}</button>
        ` : `
          <button class="btn btn-secondary btn-pill" id="bakiBtn">${ICONS.plus} ${personal ? t('bakiGivenPersonal') : t('bakiGiven')}</button>
          <button class="btn btn-primary btn-pill" id="jomaBtn">${ICONS.minus} ${personal ? t('jomaReceivedPersonal') : t('jomaReceived')}</button>
        `}
      </div>

      <div class="section-bar">
        <span class="section-heading">${bn ? 'লেনদেনের বিবরণী' : 'Entries'}</span>
        <span class="section-count">${fmtNum(withRunning.length)}</span>
      </div>

      ${withRunning.length === 0 ? `
        <div class="empty-state-card">
          <div class="empty-ico">${ICONS.book}</div>
          <div class="empty-title">${bn ? 'কোনো লেনদেন যোগ করা হয়নি' : 'No entries yet'}</div>
          <div class="empty-desc">${bn ? 'উপরের বাটন থেকে বাকি বা জমা হিসাব যোগ করুন' : 'Use the buttons above to record an entry'}</div>
        </div>
      ` : `
        <div class="list-group">
          ${withRunning.map((e) => {
            const isSup = !personal && c.role === 'supplier';
            const increasesDebt = isSup ? e.type === 'paymentReceived' : e.type === 'bakiGiven';
            const rowTitle = e.type === 'bakiGiven'
              ? (isSup ? (bn ? 'মহাজন পরিশোধ' : 'Paid supplier') : (personal ? (bn ? 'দিয়েছি (পাবো)' : 'Gave') : (bn ? 'বাকি প্রদান' : 'Credit given')))
              : (isSup ? (bn ? 'বাকিতে ক্রয় (দিবো)' : 'Credit purchase') : (personal ? (bn ? 'পেয়েছি / নিয়েছি' : 'Received') : (bn ? 'জমা গ্রহণ' : 'Payment received')));
            return `
            <div class="list-row no-icon clickable" data-entry="${esc(e.id)}">
              <div style="min-width:0;flex:1">
                <div class="row-title-wrap">
                  <span class="row-title">${rowTitle}</span>
                  <span class="neutral-pill">${esc(fmtPmLabel(e.pm))}</span>
                </div>
                <div class="row-sub">${e.note ? `<span class="bn-ledger">${esc(e.note)}</span> · ` : ''}${fmtDateTime(e.created_at)}</div>
              </div>
              <div class="row-right">
                <div class="row-amount ${increasesDebt ? 'text-neg' : 'text-pos'}">${increasesDebt ? '+' : '-'}${fmtMoneyDisplay(e.amount)}</div>
                <div class="row-sub">${bn ? 'জের' : 'Bal'}: ${fmtMoneyDisplay(Math.abs(e.runningAfter))}</div>
              </div>
            </div>
          `;
          }).join('')}
        </div>
      `}
    </div>
  `;

  document.getElementById('backCust').onclick = () => { ui.selectedCustomerId = null; render(); };
  const printCustBtn = document.getElementById('printCustBtn');
  if (printCustBtn) printCustBtn.onclick = () => printCurrentPage(`${c.name} Ledger`, false);
  document.getElementById('editCustBtn').onclick = () => openEditCustomerModal(c);
  document.getElementById('bakiBtn').onclick = () => openBakiModal(c, 'bakiGiven');
  document.getElementById('jomaBtn').onclick = () => openBakiModal(c, 'paymentReceived');

  const callBtn = document.getElementById('callCustBtn');
  if (callBtn && telHref) {
    callBtn.onclick = () => openExternalUrl(telHref);
  }
  const waBtn = document.getElementById('waCustBtn');
  if (waBtn && dialDigits) {
    waBtn.onclick = () => openExternalUrl(`https://wa.me/${dialDigits}?text=${encodeURIComponent(reminderText)}`);
  }
  const smsBtn = document.getElementById('smsCustBtn');
  if (smsBtn && dialDigits) {
    const smsPrefix = telHref ? telHref.replace(/^tel:/, 'sms:') : `sms:${dialDigits}`;
    smsBtn.onclick = () => openExternalUrl(`${smsPrefix}?body=${encodeURIComponent(reminderText)}`);
  }
  const shareImgBtn = document.getElementById('shareCustImgBtn');
  shareImgBtn.onclick = async () => {
    shareImgBtn.disabled = true;
    try {
      const isSup = !personal && c.role === 'supplier';
      const imgEntries = withRunning.map((e) => {
        const increasesDebt = isSup ? e.type === 'paymentReceived' : e.type === 'bakiGiven';
        return {
          title: e.type === 'bakiGiven'
            ? (isSup ? (bn ? 'মহাজন পরিশোধ' : 'Paid supplier') : (personal ? (bn ? 'দিয়েছি' : 'Gave') : (bn ? 'বাকি প্রদান' : 'Credit')))
            : (isSup ? (bn ? 'বাকিতে ক্রয়' : 'Credit purchase') : (personal ? (bn ? 'পেয়েছি' : 'Received') : (bn ? 'জমা গ্রহণ' : 'Payment'))),
          sub: `${fmtPmLabel(e.pm)} · ${fmtDateTime(e.created_at)}`,
          note: e.note || '',
          amountStr: `${increasesDebt ? '+' : '-'}${fmtMoney(e.amount)}`,
          balStr: `${bn ? 'জের' : 'Bal'}: ${fmtMoney(Math.abs(e.runningAfter))}`,
          isGiven: increasesDebt
        };
      });
      const dataUrl = renderCustomerStatementPngDataUrl({
        shopName: shopDisplayName(),
        customerName: c.name,
        customerContact: c.contact || '—',
        balanceStr: fmtMoney(Math.abs(bal)),
        balanceLabel: balanceTitleText,
        isPositive: bal >= 0,
        entries: imgEntries,
        isBn: bn
      });
      await sharePngDataUrl(`${safeFilename(c.name, 'customer')}_ledger.png`, dataUrl, bn ? 'খতিয়ান ছবি প্রস্তুত' : 'Ledger image ready');
    } finally {
      if (document.getElementById('shareCustImgBtn')) document.getElementById('shareCustImgBtn').disabled = false;
    }
  };

  el.querySelectorAll('[data-entry]').forEach((row) => {
    row.onclick = () => {
      const entry = activeEntries.find((x) => x.id === row.dataset.entry);
      if (entry) openBakiModal(c, entry.type, entry);
    };
  });
  const remBtn = document.getElementById('remindBtn');
  if (remBtn) {
    remBtn.onclick = async () => {
      if (!settings.telegramUser) {
        showToast(bn ? 'আগে সেটিংস থেকে টেলিগ্রাম যুক্ত করুন' : 'Connect Telegram in Settings first');
        return;
      }
      remBtn.disabled = true;
      try {
        await sendTelegramReminderMessage(settings.tgApiId, settings.tgApiHash, c.contact, reminderText, c.name);
        await mutateVault((v) => {
          v.alerts.unshift({
            id: uid(),
            title: bn ? 'তাগাদা পাঠানো হয়েছে' : 'Due reminder sent',
            subtitle: `${c.name} (${c.contact}) — ${fmtMoney(Math.abs(bal))}`,
            created_at: new Date().toISOString(),
            updatedAt: Date.now(),
            deleted: false
          });
          v.alerts = v.alerts.slice(0, 40);
        });
        showToast(bn ? 'টেলিগ্রামে পাঠানো হয়েছে' : 'Sent on Telegram');
      } catch (err) {
        showToast(String(err?.message || err));
      } finally {
        if (document.getElementById('remindBtn')) document.getElementById('remindBtn').disabled = false;
      }
    };
  }
}

function openBakiModal(customer, type, existingEntry = null) {
  let chosenPm = existingEntry?.pm || 'cash';
  const bn = isBn();
  const personal = isPersonalMode();
  const isSupplier = !personal && customer.role === 'supplier';
  const dateVal = toLocalDateInputValue(existingEntry?.created_at);
  const allowSyncCash = !existingEntry && !(isSupplier && type === 'paymentReceived');
  const defaultSyncCash = allowSyncCash && (isSupplier ? type === 'bakiGiven' : (type === 'paymentReceived' && !personal));
  const title = existingEntry
    ? (bn ? 'লেনদেন সম্পাদনা' : 'Edit entry')
    : (isSupplier
      ? (type === 'bakiGiven'
        ? (bn ? 'মহাজনকে পরিশোধ' : 'Pay supplier')
        : (bn ? 'বাকিতে মাল ক্রয়' : 'Credit purchase'))
      : (type === 'bakiGiven'
        ? (personal ? t('bakiGivenPersonal') : t('bakiGiven'))
        : (personal ? t('jomaReceivedPersonal') : t('jomaReceived'))));

  openModal(`
    <h3 style="margin:0 0 12px;font-size:17px;font-weight:600">${title}</h3>
    <input class="input" id="bAmt" type="text" inputmode="decimal" value="${esc(existingEntry ? existingEntry.amount : '')}" placeholder="${bn ? 'টাকার পরিমাণ বা হিসাব (যেমন 650*5)' : 'Amount or math (e.g. 650*5)'}" autofocus />
    <div class="calc-preview" id="bCalcPreview"></div>
    <div class="pm-grid" id="pmSelectorBaki">
      ${['cash', 'bkash', 'nagad', 'bank'].map((k) => `<button type="button" class="pm-choice ${k === chosenPm ? 'active' : ''}" data-pm="${k}">${esc(fmtPmLabel(k))}</button>`).join('')}
    </div>
    <input class="input" id="bDate" type="date" value="${esc(dateVal)}" />
    <input class="input" id="bNote" value="${esc(existingEntry ? (existingEntry.note || '') : '')}" placeholder="${bn ? 'নোট লিখুন (ঐচ্ছিক)' : 'Optional note'}" />
    ${allowSyncCash ? `
      <label class="check-row" for="bSyncCash">
        <input type="checkbox" id="bSyncCash" ${defaultSyncCash ? 'checked' : ''} />
        <span>${type === 'paymentReceived'
          ? (bn ? 'ক্যাশবক্সেও "আয় / জমা" হিসেবে যোগ করুন' : 'Also add as Income in Cashbox')
          : (isSupplier
            ? (bn ? 'ক্যাশবক্স থেকেও "খরচ / মহাজন পরিশোধ" হিসেবে বাদ দিন' : 'Also record as Supplier Expense in Cashbox')
            : (bn ? 'ক্যাশবক্স থেকেও "খরচ / প্রদান" হিসেবে বাদ দিন' : 'Also record as Expense in Cashbox'))}</span>
      </label>
    ` : ''}
    <button class="btn btn-primary btn-pill" id="mSave">${bn ? 'সেভ করুন' : 'Save'}</button>
    ${existingEntry ? `<button class="btn btn-danger-outline btn-pill" id="mDelBaki" style="margin-top:8px">${ICONS.trash} ${bn ? 'মুছে ফেলুন' : 'Delete'}</button>` : ''}
  `, async () => {
    const amt = evalMathExpr(document.getElementById('bAmt').value);
    if (!amt || amt <= 0) {
      showToast(bn ? 'সঠিক টাকার পরিমাণ লিখুন' : 'Enter a valid amount');
      return;
    }
    const note = document.getElementById('bNote').value.trim();
    const chosenDateStr = document.getElementById('bDate').value;
    const entryIso = combineDateWithTime(chosenDateStr, existingEntry?.created_at);
    const shouldSyncCash = Boolean(document.getElementById('bSyncCash')?.checked);
    const now = Date.now();

    await mutateVault((v) => {
      const target = v.customers.find((x) => x.id === customer.id);
      if (target) {
        if (existingEntry) {
          const entry = (target.entries || []).find((e) => e.id === existingEntry.id);
          if (entry) {
            entry.amount = amt;
            entry.pm = chosenPm;
            entry.note = note;
            entry.created_at = entryIso;
            entry.updatedAt = now;
            if (entry.linkedTxId) {
              const linked = (v.transactions || []).find((tx) => tx.id === entry.linkedTxId);
              if (linked) {
                linked.amount = amt;
                linked.pm = chosenPm;
                linked.note = note ? `${target.name} — ${note}` : target.name;
                linked.created_at = entryIso;
                linked.updatedAt = now;
              }
            }
          }
        } else {
          const txId = shouldSyncCash ? uid() : '';
          target.entries.unshift({
            id: uid(),
            type,
            pm: chosenPm,
            amount: amt,
            note,
            ...(txId ? { linkedTxId: txId } : {}),
            created_at: entryIso,
            updatedAt: now,
            deleted: false
          });
          if (shouldSyncCash) {
            const txType = type === 'paymentReceived' ? 'income' : 'expense';
            const num = nextVoucherNumber(v.transactions);
            v.transactions.unshift({
              id: txId,
              voucher: personal ? undefined : `VCH-${num}`,
              type: txType,
              amount: amt,
              pm: chosenPm,
              category: type === 'paymentReceived' ? (personal ? 'General Income' : 'Baki Collection') : (isSupplier ? 'Stock Purchase' : 'General Expense'),
              note: note ? `${customer.name} — ${note}` : customer.name,
              created_at: entryIso,
              updatedAt: now,
              deleted: false
            });
          }
        }
        target.updatedAt = now;
      }
    });
    closeModal();
    if (existingEntry) showToast(bn ? 'লেনদেন আপডেট হয়েছে' : 'Entry updated');
    else if (shouldSyncCash) showToast(bn ? 'খাতা ও ক্যাশবক্স দুটোতেই সেভ হয়েছে' : 'Saved to ledger & cashbox');
  });

  const bAmtInp = document.getElementById('bAmt');
  const bCalcPrev = document.getElementById('bCalcPreview');
  if (bAmtInp && bCalcPrev) {
    bAmtInp.oninput = () => {
      const val = evalMathExpr(bAmtInp.value);
      bCalcPrev.textContent = (val && /[+\-*/]/.test(bAmtInp.value)) ? `= ${fmtMoney(val)}` : '';
    };
  }

  document.querySelectorAll('#pmSelectorBaki .pm-choice').forEach((btn) => {
    btn.onclick = () => {
      chosenPm = btn.dataset.pm;
      document.querySelectorAll('#pmSelectorBaki .pm-choice').forEach((x) => x.classList.toggle('active', x === btn));
    };
  });

  const delBtn = document.getElementById('mDelBaki');
  if (delBtn && existingEntry) {
    delBtn.onclick = async () => {
      delBtn.disabled = true;
      const now = Date.now();
      try {
        await mutateVault((v) => {
          const target = v.customers.find((x) => x.id === customer.id);
          if (target) {
            const entry = (target.entries || []).find((e) => e.id === existingEntry.id);
            if (entry) {
              entry.deleted = true;
              entry.updatedAt = now;
              if (entry.linkedTxId) {
                const linked = (v.transactions || []).find((tx) => tx.id === entry.linkedTxId);
                if (linked) {
                  linked.deleted = true;
                  linked.updatedAt = now;
                }
              }
            }
            target.updatedAt = now;
          }
        });
        closeModal();
        showToast(bn ? 'মুছে ফেলা হয়েছে' : 'Deleted');
      } finally {
        if (document.getElementById('mDelBaki')) document.getElementById('mDelBaki').disabled = false;
      }
    };
  }
}

function renderReports(el) {
  const { settings } = getStoreState();
  const personal = isPersonalMode();
  const allTx = activeTransactions();
  const txs = allTx.filter((x) => matchesPeriod(x.created_at, ui.reportPeriod));
  const custs = activeCustomers();
  const bn = isBn();

  const income = roundMoney(txs.filter((x) => x.type === 'income').reduce((a, b) => a + (Number(b.amount) || 0), 0));
  const expense = roundMoney(txs.filter((x) => x.type === 'expense').reduce((a, b) => a + (Number(b.amount) || 0), 0));
  const net = roundMoney(income - expense);
  const pabo = roundMoney(custs.reduce((s, c) => s + Math.max(0, custBalance(c)), 0));
  const dibo = roundMoney(custs.reduce((s, c) => s + Math.max(0, -custBalance(c)), 0));

  const customerParties = custs.filter((c) => c.role !== 'supplier');
  const totalGiven = roundMoney(customerParties.reduce((s, c) => s + activeCustomerEntries(c).filter((e) => e.type === 'bakiGiven').reduce((a, b) => a + (Number(b.amount) || 0), 0), 0));
  const totalCollected = roundMoney(customerParties.reduce((s, c) => s + activeCustomerEntries(c).filter((e) => e.type === 'paymentReceived').reduce((a, b) => a + (Number(b.amount) || 0), 0), 0));
  const recoveryPct = totalGiven > 0 ? Math.min(100, Math.round((totalCollected / totalGiven) * 100)) : 0;

  const expTotals = new Map();
  txs.filter((x) => x.type === 'expense').forEach((x) => {
    const key = String(x.category || 'General Expense');
    expTotals.set(key, roundMoney((expTotals.get(key) || 0) + (Number(x.amount) || 0)));
  });
  const expEntries = Array.from(expTotals.entries()).sort((a, b) => b[1] - a[1]);

  const allTimeTag = ui.reportPeriod !== 'all' ? (bn ? ' (সর্বমোট)' : ' (All-time)') : '';
  const max = Math.max(1, income, expense, pabo, dibo);
  const bars = [
    { label: personal ? (bn ? 'টাকা এসেছে' : 'Money in') : (bn ? 'মোট বিক্রি' : 'Sales'), val: income, color: 'var(--accent)' },
    { label: bn ? 'মোট খরচ' : 'Expenses', val: expense, color: 'var(--text-secondary)' },
    { label: (personal ? (bn ? 'আমি পাবো' : 'Owed to me') : (bn ? 'বাকি পাবো' : 'Receivable')) + allTimeTag, val: pabo, color: 'var(--text-muted)' },
    { label: (personal ? (bn ? 'সে পাবে' : 'I owe') : (bn ? 'মহাজন দিবো' : 'Payable')) + allTimeTag, val: dibo, color: 'var(--text-muted)' }
  ];

  const r = 24;
  const circ = 2 * Math.PI * r;
  const dash = (recoveryPct / 100) * circ;

  el.innerHTML = `
    <div class="view-anim">
      <div class="period-bar" style="margin-bottom:12px">
        <button class="period-chip ${ui.reportPeriod === 'all' ? 'active' : ''}" data-rp="all">${t('pAll')}</button>
        <button class="period-chip ${ui.reportPeriod === 'today' ? 'active' : ''}" data-rp="today">${t('pToday')}</button>
        <button class="period-chip ${ui.reportPeriod === 'week' ? 'active' : ''}" data-rp="week">${t('pWeek')}</button>
        <button class="period-chip ${ui.reportPeriod === 'month' ? 'active' : ''}" data-rp="month">${t('pMonth')}</button>
      </div>

      <div class="wide-grid-equal">
        <div>
          <div class="card">
            <div class="section-heading">${bn ? '৬ মাসের আয় বনাম খরচ' : '6-Month Income vs Expense'}</div>
            <div class="monthly-chart-wrap">${buildMonthlyChartSvg(allTx, { isBn: bn, months: 6 })}</div>
            <div class="chart-legend">
              <span><span class="legend-dot" style="background:var(--accent)"></span>${personal ? (bn ? 'আয়' : 'Income') : (bn ? 'বিক্রি / আয়' : 'Sales')}</span>
              <span><span class="legend-dot" style="background:var(--negative)"></span>${bn ? 'খরচ' : 'Expense'}</span>
            </div>
          </div>

          <div class="card">
            <div class="section-heading">${t('monthlyOverview')}</div>
            <div class="metric-bars">
              ${bars.map((b) => `
                <div>
                  <div class="mbar-top"><span>${b.label}</span><strong>${fmtMoneyDisplay(b.val)}</strong></div>
                  <div class="mbar-track"><div class="mbar-fill" style="width:${b.val > 0 ? Math.max(4, (b.val / max) * 100) : 0}%;background:${b.color}"></div></div>
                </div>
              `).join('')}
            </div>

            ${!personal ? `
              <div class="analytics-ring-row">
                <div class="donut-wrap">
                  <svg width="60" height="60" viewBox="0 0 60 60" style="transform:rotate(-90deg)">
                    <circle cx="30" cy="30" r="${r}" fill="none" stroke="var(--surface-secondary)" stroke-width="5.5" />
                    <circle cx="30" cy="30" r="${r}" fill="none" stroke="var(--accent)" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" />
                  </svg>
                  <span class="donut-pct">${fmtNum(recoveryPct)}%</span>
                </div>
                <div>
                  <div style="font-size:13px;font-weight:600;color:var(--text-primary)">${t('collectionRate')}</div>
                  <div class="row-sub" style="white-space:normal">${fmtMoneyDisplay(totalCollected)} / ${fmtMoneyDisplay(totalGiven)}</div>
                </div>
              </div>
            ` : ''}
          </div>

          ${expEntries.length > 0 ? `
            <div class="card">
              <div class="section-heading" style="margin-bottom:8px">${t('catBreakdown')}</div>
              ${expEntries.map(([cat, val]) => {
                const pct = expense > 0 ? Math.round((val / expense) * 100) : 0;
                return `<div class="kv-row"><span>${esc(fmtCat(cat))} (${fmtNum(pct)}%)</span><strong>${fmtMoneyDisplay(val)}</strong></div>`;
              }).join('')}
            </div>
          ` : ''}
        </div>

        <div>
          <div class="card">
            <div class="section-heading" style="margin-bottom:6px">${personal ? t('summaryTitlePersonal') : t('summaryTitle')}</div>
            <div class="kv-row"><span>${personal ? t('todaySalePersonal') : t('income')}</span><strong class="text-pos">${fmtMoneyDisplay(income)}</strong></div>
            <div class="kv-row"><span>${t('expense')}</span><strong class="text-neg">${fmtMoneyDisplay(expense)}</strong></div>
            <div class="kv-row"><span>${t('netProfit')}</span><strong>${fmtMoneyDisplay(net)}</strong></div>
            <div class="kv-row"><span>${(personal ? t('totalPaboPersonal') : t('totalPabo')) + allTimeTag}</span><strong>${fmtMoneyDisplay(pabo)}</strong></div>
            <div class="kv-row"><span>${(personal ? t('totalDiboPersonal') : t('totalDibo')) + allTimeTag}</span><strong>${fmtMoneyDisplay(dibo)}</strong></div>
          </div>

          <div class="grid-2">
            <button class="btn btn-secondary btn-pill" id="csvBtn">${ICONS.csv} ${t('exportCsv')}</button>
            <button class="btn btn-secondary btn-pill" id="pdfBtn">${ICONS.print} ${t('printPdf')}</button>
          </div>
          <button class="btn btn-primary btn-pill" id="tgReportBtn">${ICONS.send} ${t('backupReportTg')}</button>
        </div>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-rp]').forEach((b) => {
    b.onclick = () => { ui.reportPeriod = b.dataset.rp; render(); };
  });

  const csvCell = (val) => {
    let s = String(val ?? '').replace(/[\r\n]+/g, ' ');
    if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const buildCsvString = () => {
    const rows = ['Section,Date,Voucher,Type,Category/Name,Method,Amount,Note'];
    txs.forEach((x) => rows.push(`Entries,${csvCell(localDayKey(x.created_at))},${csvCell(x.voucher || '')},${csvCell(x.type)},${csvCell(x.category)},${csvCell(x.pm || 'cash')},${roundMoney(x.amount || 0)},${csvCell(x.note || '')}`));
    custs.forEach((c) => rows.push(`OwedLedger,,,net_balance,${csvCell(c.name)},,${roundMoney(custBalance(c))},${csvCell(c.contact || '')}`));
    return '\uFEFF' + rows.join('\n');
  };

  document.getElementById('csvBtn').onclick = () => {
    exportTextFile(
      'nc_khata_statement.csv',
      'text/csv;charset=utf-8;',
      buildCsvString(),
      bn ? 'CSV ডাউনলোড হয়েছে' : 'CSV downloaded'
    );
  };
  document.getElementById('pdfBtn').onclick = () => printCurrentPage(`${shopDisplayName()} Statement`, false);
  const tgRepBtn = document.getElementById('tgReportBtn');
  tgRepBtn.onclick = async () => {
    if (!settings.telegramUser) {
      showToast(bn ? 'সেটিংস থেকে টেলিগ্রাম যুক্ত করুন' : 'Connect Telegram in Settings first');
      return;
    }
    tgRepBtn.disabled = true;
    try {
      await uploadTelegramReportFile(
        settings.tgApiId,
        settings.tgApiHash,
        'nc_khata_statement.csv',
        buildCsvString(),
        `${shopDisplayName()} • ${todayLabel()}`,
        settings.tgChannelId
      );
      showToast(bn ? 'টেলিগ্রাম চ্যানেলে সেভ হয়েছে' : 'Saved to Telegram channel');
    } catch (err) {
      showToast(String(err?.message || err));
    } finally {
      if (document.getElementById('tgReportBtn')) document.getElementById('tgReportBtn').disabled = false;
    }
  };
}

function renderAlerts(el) {
  const { vault, settings } = getStoreState();
  const alerts = (vault.alerts || []).filter((a) => !a.deleted);
  const bn = isBn();

  el.innerHTML = `
    <div class="wide-grid view-anim">
      <div class="card">
        <div class="section-heading" style="margin-bottom:10px">${t('quickMsg')}</div>
        <input class="input" id="qTarget" value="${esc(ui.qTargetDraft)}" placeholder="${bn ? 'প্রাপক (+880..., @username, বা me)' : 'Recipient (+880..., @username, or me)'}" />
        <input class="input" id="qMsg" value="${esc(ui.qMsgDraft)}" placeholder="${bn ? 'মেসেজ বা রশিদ নোট লিখুন...' : 'Message...'}" />
        <button class="btn btn-primary btn-pill" id="qSendBtn">${ICONS.send} ${bn ? 'পাঠান' : 'Send'}</button>
      </div>
      <div>
        <div class="section-bar"><span class="section-heading">${bn ? 'সাম্প্রতিক অ্যাক্টিভিটি লগ' : 'Recent activity'}</span></div>
        ${alerts.length === 0 ? `
          <div class="empty-state-card">
            <div class="empty-ico">${ICONS.bell}</div>
            <div class="empty-title">${bn ? 'কোনো অ্যাক্টিভিটি নেই' : 'No recent activity'}</div>
            <div class="empty-desc">${bn ? 'পাঠানো রিমাইন্ডার ও মেসেজের তালিকা এখানে জমা হবে' : 'Sent reminders and alerts will appear here'}</div>
          </div>
        ` : `
          <div class="list-group">
            ${alerts.map((a) => `
              <div class="list-row">
                <div class="row-left">
                  <div class="icon-slot">${ICONS.bell}</div>
                  <div style="min-width:0;flex:1">
                    <div class="row-title">${esc(a.title)}</div>
                    <div class="row-sub">${esc(a.subtitle)} · ${fmtDateTime(a.created_at)}</div>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>
  `;

  const qTargetEl = document.getElementById('qTarget');
  const qMsgEl = document.getElementById('qMsg');
  qTargetEl.oninput = () => { ui.qTargetDraft = qTargetEl.value; };
  qMsgEl.oninput = () => { ui.qMsgDraft = qMsgEl.value; };

  const qSendBtn = document.getElementById('qSendBtn');
  qSendBtn.onclick = async () => {
    const rawTarget = qTargetEl.value.trim();
    const target = rawTarget || 'me';
    const message = qMsgEl.value.trim();
    if (!message) return;
    if (!settings.telegramUser) {
      showToast(bn ? 'আগে টেলিগ্রাম যুক্ত করুন' : 'Connect Telegram first');
      return;
    }
    qSendBtn.disabled = true;
    try {
      await sendTelegramReminderMessage(settings.tgApiId, settings.tgApiHash, target, message);
      ui.qMsgDraft = '';
      await mutateVault((v) => {
        v.alerts.unshift({
          id: uid(),
          title: bn ? 'মেসেজ পাঠানো হয়েছে' : 'Message sent',
          subtitle: `${target}: ${message}`,
          created_at: new Date().toISOString(),
          updatedAt: Date.now(),
          deleted: false
        });
        v.alerts = v.alerts.slice(0, 40);
      });
      showToast(bn ? 'পাঠানো হয়েছে' : 'Sent');
    } catch (err) {
      showToast(String(err?.message || err));
    } finally {
      if (document.getElementById('qSendBtn')) document.getElementById('qSendBtn').disabled = false;
    }
  };
}

function openEditProfileModal() {
  const { vault, settings } = getStoreState();
  const bn = isBn();
  const personal = isPersonalMode();
  const tgUser = settings.telegramUser;
  const googleUser = settings.googleUser;
  const hasGoogle = Boolean(googleUser || settings.authProvider === 'google' || settings.authProvider === 'both');
  const hasTg = Boolean(tgUser || settings.authProvider === 'telegram' || settings.authProvider === 'both');
  let draftAvatarRemoved = Boolean(vault.profile?.avatarRemoved);
  let draftAvatar = draftAvatarRemoved ? '' : (vault.profile?.avatar || tgUser?.avatar || googleUser?.avatar || '');
  const curName = vault.profile?.shopName || '';
  const syncCaption = (hasGoogle && hasTg)
    ? (bn ? 'সেভ করলে প্রোফাইল ও ছবি Google Drive এবং Telegram উভয় ভল্টে সংরক্ষিত হবে।' : 'Profile & photo sync to both Google Drive and Telegram.')
    : (hasGoogle
      ? (bn ? 'সেভ করলে প্রোফাইল ও ছবি আপনার Google Drive ভল্টে সংরক্ষিত হবে।' : 'Profile & photo sync to your Google Drive vault.')
      : (hasTg
        ? (bn ? 'সেভ করলে প্রোফাইল ছবি টেলিগ্রাম ভল্টে সংরক্ষিত হবে।' : 'Profile & photo sync to your Telegram Cloud Vault.')
        : (bn ? 'লোকালে সেভ হবে; Google বা Telegram যুক্ত করলে ক্লাউডে সিঙ্ক হবে।' : 'Saved locally; connect Google or Telegram to sync.')));

  const renderPreview = () => {
    const box = document.getElementById('mAvatarPreview');
    if (!box) return;
    const label = (document.getElementById('mShopName')?.value.trim() || getProfileDisplayName() || 'N');
    const initial = (label.replace(/^@/, '')[0] || 'N').toUpperCase();
    box.innerHTML = draftAvatar
      ? `<img src="${esc(draftAvatar)}" alt="${esc(label)}" referrerpolicy="no-referrer" />`
      : `<span>${esc(initial)}</span>`;
  };

  openModal(`
    <div class="section-heading" style="margin-bottom:12px">${personal ? t('personalProfile') : t('shopProfile')}</div>
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px">
      <div class="settings-avatar-lg" id="mAvatarPreview" style="width:60px;height:60px;font-size:21px"></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;flex:1">
        <input type="file" id="mAvatarFile" accept="image/*" style="display:none" />
        <button type="button" class="mini-action-btn primary" id="mPickPhotoBtn">${ICONS.camera} ${bn ? 'ছবি আপলোড' : 'Upload photo'}</button>
        ${googleUser?.avatar ? `<button type="button" class="mini-action-btn" id="mUseGooglePhotoBtn">${bn ? 'Google ছবি' : 'Use Google'}</button>` : ''}
        ${tgUser?.avatar ? `<button type="button" class="mini-action-btn" id="mUseTgPhotoBtn">${bn ? 'টেলিগ্রাম ছবি' : 'Use Telegram'}</button>` : ''}
        <button type="button" class="mini-action-btn" id="mClearPhotoBtn">${bn ? 'সরান' : 'Remove'}</button>
      </div>
    </div>
    <label class="label-sm" style="display:block;margin-bottom:4px">${personal ? (bn ? 'আপনার নাম' : 'Your name') : (bn ? 'প্রতিষ্ঠানের নাম' : 'Shop name')}</label>
    <input class="input" id="mShopName" value="${esc(curName)}" placeholder="${esc(getProfileDisplayName())}" />
    ${!personal ? `
      <label class="label-sm" style="display:block;margin-bottom:4px">${bn ? 'ঠিকানা' : 'Address'}</label>
      <input class="input" id="mShopAddr" value="${esc(vault.profile?.shopAddress || '')}" placeholder="${bn ? 'বাজার / রোড নম্বর' : 'Street / Market'}" />
      <label class="label-sm" style="display:block;margin-bottom:4px">${bn ? 'মোবাইল নম্বর' : 'Phone'}</label>
      <input class="input" id="mShopPhone" value="${esc(vault.profile?.shopPhone || '')}" placeholder="01XXXXXXXXX" />
    ` : ''}
    <div class="row-sub" style="margin:-2px 0 12px">
      ${syncCaption}
    </div>
    <button class="btn btn-primary btn-pill" id="mSave">${bn ? 'সংরক্ষণ করুন' : 'Save changes'}</button>
  `, async () => {
    const shopName = document.getElementById('mShopName').value.trim();
    const addrEl = document.getElementById('mShopAddr');
    const phoneEl = document.getElementById('mShopPhone');
    const shopAddress = addrEl ? addrEl.value.trim() : (vault.profile?.shopAddress || '');
    const shopPhone = phoneEl ? phoneEl.value.trim() : (vault.profile?.shopPhone || '');
    await mutateVault((v) => {
      v.profile = {
        ...v.profile,
        shopName,
        shopAddress,
        shopPhone,
        avatar: draftAvatarRemoved ? '' : draftAvatar,
        avatarRemoved: draftAvatarRemoved,
        updatedAt: Date.now()
      };
    });
    closeModal();
    showToast(bn ? 'প্রোফাইল আপডেট হয়েছে' : 'Profile updated');
  });

  renderPreview();
  document.getElementById('mPickPhotoBtn').onclick = () => document.getElementById('mAvatarFile').click();
  document.getElementById('mAvatarFile').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      draftAvatar = await compressAvatarFile(file, 256, 0.8);
      draftAvatarRemoved = false;
      renderPreview();
    } catch (err) {
      showToast(String(err?.message || err));
    } finally {
      e.target.value = '';
    }
  };
  const gPhotoBtn = document.getElementById('mUseGooglePhotoBtn');
  if (gPhotoBtn) {
    gPhotoBtn.onclick = () => {
      draftAvatar = googleUser?.avatar || '';
      draftAvatarRemoved = false;
      renderPreview();
    };
  }
  const tgBtn = document.getElementById('mUseTgPhotoBtn');
  if (tgBtn) {
    tgBtn.onclick = () => {
      draftAvatar = tgUser?.avatar || '';
      draftAvatarRemoved = false;
      renderPreview();
    };
  }
  document.getElementById('mClearPhotoBtn').onclick = () => {
    draftAvatar = '';
    draftAvatarRemoved = true;
    renderPreview();
  };
}

function openSetPinModal() {
  const bn = isBn();
  openModal(`
    <div class="section-heading" style="margin-bottom:6px">${bn ? '৪ সংখ্যার অ্যাপ PIN সেট করুন' : 'Set 4-digit App PIN'}</div>
    <div class="row-sub" style="white-space:normal;margin-bottom:12px">
      ${bn ? 'অ্যাপ খোলার সময় এই পিন দিয়ে আনলক করতে হবে।' : 'You will enter this PIN whenever opening the app.'}
    </div>
    <label class="label-sm" style="display:block;margin-bottom:4px">${bn ? 'নতুন পিন (৪ সংখ্যা)' : 'New 4-digit PIN'}</label>
    <input class="input" id="pinNew" type="password" inputmode="numeric" maxlength="4" placeholder="••••" autofocus />
    <label class="label-sm" style="display:block;margin-bottom:4px">${bn ? 'পিন আবার লিখুন' : 'Confirm PIN'}</label>
    <input class="input" id="pinConf" type="password" inputmode="numeric" maxlength="4" placeholder="••••" />
    <button class="btn btn-primary btn-pill" id="mSave">${bn ? 'PIN চালু করুন' : 'Enable PIN Lock'}</button>
  `, async () => {
    const p1 = normalizeBnDigits(document.getElementById('pinNew').value).trim();
    const p2 = normalizeBnDigits(document.getElementById('pinConf').value).trim();
    if (!/^\d{4}$/.test(p1)) {
      showToast(bn ? 'ঠিক ৪ সংখ্যার নম্বর দিন (যেমন 1234)' : 'Enter exactly 4 digits');
      return;
    }
    if (p1 !== p2) {
      showToast(bn ? 'দুইবারের পিন মিলছে না' : 'PINs do not match');
      return;
    }
    await setAppPin(p1);
    ui.pinUnlocked = true;
    closeModal();
    showToast(bn ? 'অ্যাপ PIN লক চালু হয়েছে' : 'App PIN Lock enabled');
  });
}

function renderSettings(el) {
  const { vault, settings, syncState, syncMessage } = getStoreState();
  const bn = isBn();
  const dark = settings.isDark !== false;
  const customBg = normalizeHex(settings.customBgColor || '');
  const activePalette = customBg ? computeAdaptiveTheme(customBg) : null;
  const activeDark = activePalette ? activePalette.isDark : dark;
  const personal = isPersonalMode();
  const tgUser = settings.telegramUser;
  const googleUser = settings.googleUser;
  const hasGoogle = Boolean(googleUser || settings.authProvider === 'google' || settings.authProvider === 'both');
  const hasTg = Boolean(tgUser || settings.authProvider === 'telegram' || settings.authProvider === 'both');
  const hasBoth = hasGoogle && hasTg;
  const avatar = getResolvedAvatarUrl();
  const displayName = getProfileDisplayName();
  const initial = (displayName.replace(/^@/, '').trim()[0] || 'N').toUpperCase();
  const modeLabel = personal ? (bn ? 'নিজের জন্য (Personal)' : 'Personal') : (bn ? 'ব্যবসার জন্য (Business)' : 'Business');
  const subDetails = [modeLabel, !personal ? vault.profile?.shopPhone : '', !personal ? vault.profile?.shopAddress : ''].filter(Boolean).join(' · ');
  const cloudBadges = [
    googleUser?.email || (hasGoogle ? googleUser?.name : ''),
    tgUser ? (tgUser.handle || tgUser.phone || tgUser.name) : ''
  ].filter(Boolean).join(' · ');
  const lastSyncSub = syncState === 'syncing'
    ? (hasBoth
      ? (bn ? 'Google ও Telegram-এ সিঙ্ক হচ্ছে...' : 'Syncing Google & Telegram...')
      : (hasGoogle
        ? (bn ? 'Google Drive-এ সিঙ্ক হচ্ছে...' : 'Syncing with Google Drive...')
        : (bn ? 'টেলিগ্রামে সিঙ্ক হচ্ছে...' : 'Syncing with Telegram...')))
    : (syncMessage || (settings.lastSyncAt ? `${bn ? 'সর্বশেষ সিঙ্ক' : 'Last synced'}: ${fmtDateTime(settings.lastSyncAt)}` : (bn ? 'এখনো সিঙ্ক হয়নি' : 'Not synced yet')));
  const syncTitle = hasBoth
    ? (bn ? 'ডুয়াল ক্লাউড সিঙ্ক (Google + Telegram)' : 'Dual Cloud Sync (Google + Telegram)')
    : (hasGoogle
      ? (bn ? 'Google Drive ক্লাউড সিঙ্ক' : 'Google Drive Cloud Sync')
      : (bn ? 'Telegram ক্লাউড সিঙ্ক' : 'Telegram Cloud Sync'));

  el.innerHTML = `
    <div class="settings-stack view-anim">
      <div class="settings-hero">
        <div class="row-left" style="min-width:0;flex:1">
          <div class="settings-avatar-lg" id="heroAvatarClick" style="cursor:pointer">
            ${avatar ? `<img src="${esc(avatar)}" alt="${esc(displayName)}" referrerpolicy="no-referrer" />` : `<span>${esc(initial)}</span>`}
          </div>
          <div style="min-width:0">
            <div class="row-title">${esc(displayName)}</div>
            <div class="row-sub" style="white-space:normal">${esc(subDetails)}</div>
            ${cloudBadges ? `<div class="row-sub" style="margin-top:2px;color:var(--accent)">${esc(cloudBadges)}</div>` : ''}
          </div>
        </div>
        <button class="mini-action-btn" id="editProfileBtn">${ICONS.edit} ${bn ? 'এডিট' : 'Edit'}</button>
      </div>

      <div class="settings-sec-lbl">${bn ? 'ক্লাউড ব্যাকআপ ও ভল্ট' : 'Cloud Backup & Vault'}</div>
      <div class="list-group">
        ${(hasGoogle || hasTg) ? `
          <div class="list-row">
            <div class="row-left">
              <div class="icon-slot" style="color:var(--accent)">${ICONS.sync}</div>
              <div style="min-width:0">
                <div class="row-title">${syncTitle}</div>
                <div class="row-sub" id="syncStatusSub">${esc(lastSyncSub)}</div>
              </div>
            </div>
            <button type="button" class="mini-action-btn primary" id="syncPushBtn" ${syncState === 'syncing' ? 'disabled' : ''}>
              ${syncState === 'syncing' ? (bn ? 'সিঙ্ক হচ্ছে...' : 'Syncing...') : (bn ? 'সিঙ্ক করুন' : 'Sync Now')}
            </button>
          </div>
        ` : ''}
        ${googleUser ? `
          <div class="list-row">
            <div class="row-left">
              <div class="icon-slot">${ICONS.google}</div>
              <div style="min-width:0">
                <div class="row-title">Google Drive</div>
                <div class="row-sub">${esc(googleUser.email || googleUser.name)}</div>
              </div>
            </div>
            <button type="button" class="mini-action-btn" id="unlinkGoogleBtn">${bn ? 'বিচ্ছিন্ন' : 'Disconnect'}</button>
          </div>
        ` : (isGoogleAuthConfigured() ? `
          <div class="list-row clickable" id="linkGoogleNowBtn">
            <div class="row-left">
              <div class="icon-slot">${ICONS.google}</div>
              <div style="min-width:0">
                <div class="row-title">${bn ? 'Google Drive যুক্ত করুন' : 'Connect Google Drive'}</div>
                <div class="row-sub">${tgUser
                  ? (bn ? 'Telegram-এর সাথে একই হিসাব অটো সিঙ্ক করতে Google যুক্ত করুন' : 'Sync alongside Telegram so both clouds stay identical')
                  : (bn ? 'অফলাইন হিসাব রাখতে রাখতে Google Drive ব্যাকআপ চালু করুন' : 'Back up all offline entries automatically to Google Drive')}</div>
              </div>
            </div>
            <div class="chevron-muted">${ICONS.chevronRight}</div>
          </div>
        ` : '')}
        ${tgUser ? `
          <div class="list-row">
            <div class="row-left">
              <div class="icon-slot" style="color:var(--accent)">${ICONS.send}</div>
              <div style="min-width:0">
                <div class="row-title">Telegram</div>
                <div class="row-sub">${esc(tgUser.handle || tgUser.phone || tgUser.name)}</div>
              </div>
            </div>
            <button type="button" class="mini-action-btn" id="unlinkTgBtn">${bn ? 'বিচ্ছিন্ন' : 'Disconnect'}</button>
          </div>
        ` : `
          <div class="list-row clickable" id="linkTgNowBtn">
            <div class="row-left">
              <div class="icon-slot" style="color:var(--accent)">${ICONS.send}</div>
              <div style="min-width:0">
                <div class="row-title">${bn ? 'Telegram যুক্ত করুন' : 'Connect Telegram'}</div>
                <div class="row-sub">${googleUser
                  ? (bn ? 'Google Drive-এর সাথে একই হিসাব অটো সিঙ্ক করতে Telegram যুক্ত করুন' : 'Sync alongside Google Drive so both clouds stay identical')
                  : (bn ? 'অফলাইন মোড; টেলিগ্রাম ক্লাউড ব্যাকআপের জন্য যুক্ত করুন' : 'Offline IndexedDB mode; connect Telegram for cloud backup')}</div>
              </div>
            </div>
            <div class="chevron-muted">${ICONS.chevronRight}</div>
          </div>
        `}
        <div class="list-row clickable" id="jsonExportBtn">
          <div class="row-left">
            <div class="icon-slot">${ICONS.download}</div>
            <div style="min-width:0">
              <div class="row-title">${bn ? 'লোকাল JSON ব্যাকআপ ডাউনলোড' : 'Download JSON backup'}</div>
              <div class="row-sub">${bn ? 'ডিভাইসে সম্পূর্ণ হিসাবের ব্যাকআপ সেভ করুন' : 'Export full vault copy to device'}</div>
            </div>
          </div>
          <div class="chevron-muted">${ICONS.chevronRight}</div>
        </div>
        <div class="list-row clickable" id="jsonImportBtn">
          <div class="row-left">
            <div class="icon-slot">${ICONS.upload}</div>
            <div style="min-width:0">
              <div class="row-title">${bn ? 'JSON ব্যাকআপ রিস্টোর (ইমপোর্ট)' : 'Restore JSON backup (Import)'}</div>
              <div class="row-sub">${bn ? 'আগের ব্যাকআপ ফাইল থেকে হিসাব ফিরিয়ে আনুন' : 'Restore entries from exported JSON file'}</div>
            </div>
          </div>
          <div class="chevron-muted">${ICONS.chevronRight}</div>
          <input type="file" id="jsonImportFile" accept=".json,application/json" style="display:none" />
        </div>
      </div>

      <div class="settings-sec-lbl">${bn ? 'পছন্দসমূহ' : 'Preferences'}</div>
      <div class="list-group">
        <div class="list-row clickable" id="toggleDarkRow">
          <div class="row-left">
            <div class="icon-slot">${activeDark ? ICONS.moon : ICONS.sun}</div>
            <div>
              <div class="row-title">${t('darkMode')}</div>
              <div class="row-sub">${activePalette
                ? (bn ? 'কাস্টম রঙ চালু — চাপলে ডিফল্ট থিমে ফিরবে' : 'Custom color active — tap for preset')
                : (dark ? (bn ? 'ডার্ক থিম চালু' : 'Dark theme enabled') : (bn ? 'লাইট থিম চালু' : 'Light theme enabled'))}</div>
            </div>
          </div>
          <button type="button" class="toggle-switch ${activeDark ? 'on' : ''}" id="toggleDarkBtn" aria-label="Toggle Dark Mode"></button>
        </div>
        <div class="list-row clickable" id="customThemeRow">
          <div class="row-left">
            <div class="icon-slot" style="${activePalette ? `color:${activePalette.accentHex}` : ''}">${ICONS.palette}</div>
            <div style="min-width:0">
              <div class="row-title">${bn ? 'কাস্টম ব্যাকগ্রাউন্ড ও রঙ' : 'Custom Background & Contrast'}</div>
              <div class="row-sub">${activePalette
                ? `${activePalette.bgHex} · ${bn ? 'অটো বিপরীত টেক্সট' : 'Adaptive text'} (${activePalette.primaryContrast}:1)`
                : (bn ? 'ইলাস্ট্রেটরের মতো ড্র্যাগ বা রঙ কোড দিয়ে থিম বাছুন' : 'Drag canvas picker or enter hex color code')}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
            <span class="settings-color-chip" style="background:${activePalette ? activePalette.bgHex : (dark ? '#090A0D' : '#F8F9FB')};border-color:${activePalette ? activePalette.accentHex : 'var(--border)'}"></span>
            <div class="chevron-muted">${ICONS.chevronRight}</div>
          </div>
        </div>
        <div class="list-row">
          <div class="row-left">
            <div class="icon-slot">${ICONS.globe}</div>
            <div>
              <div class="row-title">${bn ? 'ভাষা' : 'Language'}</div>
              <div class="row-sub">${bn ? 'বাংলা নির্বাচন করা আছে' : 'English selected'}</div>
            </div>
          </div>
          <div class="seg-inline">
            <button type="button" class="seg-inline-btn ${bn ? 'active' : ''}" id="langBnBtn">বাংলা</button>
            <button type="button" class="seg-inline-btn ${!bn ? 'active' : ''}" id="langEnBtn">EN</button>
          </div>
        </div>
      </div>

      <div class="settings-sec-lbl">${bn ? 'অ্যাকাউন্ট ও ডেটা' : 'Account & Data'}</div>
      <div class="list-group">
        <div class="list-row clickable" id="pinLockRow">
          <div class="row-left">
            <div class="icon-slot">${ICONS.shield}</div>
            <div>
              <div class="row-title">${bn ? 'অ্যাপ PIN লক (৪ সংখ্যা)' : 'App PIN Lock (4-digit)'}</div>
              <div class="row-sub">${settings.appPinEnabled ? (bn ? 'চালু আছে — খুলতে পিন লাগবে' : 'Enabled — PIN required on open') : (bn ? 'গোপনীয়তার জন্য পিন লক চালু করুন' : 'Lock app access with a 4-digit PIN')}</div>
            </div>
          </div>
          <button type="button" class="toggle-switch ${settings.appPinEnabled ? 'on' : ''}" id="pinLockSwitch" aria-label="Toggle App PIN"></button>
        </div>
        <div class="list-row clickable" id="resetZeroBtn">
          <div class="row-left">
            <div class="icon-slot" style="color:var(--negative)">${ICONS.trash}</div>
            <div>
              <div class="row-title text-neg">${bn ? 'সকল হিসাব মুছে ৳০ করুন' : 'Clear all entries (reset to 0)'}</div>
              <div class="row-sub">${bn ? 'ক্যাশবুক ও বাকি খাতা রিসেট হবে' : 'Clear transactions and ledger balances'}</div>
            </div>
          </div>
          <div class="chevron-muted">${ICONS.chevronRight}</div>
        </div>
        <div class="list-row clickable" id="logoutBtn">
          <div class="row-left">
            <div class="icon-slot" style="color:var(--negative)">${ICONS.logout}</div>
            <div>
              <div class="row-title text-neg">${t('logout')}</div>
              <div class="row-sub">${bn ? 'বর্তমান সেশন থেকে লগ-আউট করুন' : 'Sign out from this session'}</div>
            </div>
          </div>
          <div class="chevron-muted">${ICONS.chevronRight}</div>
        </div>
      </div>

      <div class="settings-sec-lbl">${bn ? 'অ্যাপ সম্পর্কে' : 'About'}</div>
      <div class="list-group">
        <div class="list-row">
          <div class="row-left">
            <div class="icon-slot">${ICONS.info}</div>
            <div>
              <div class="row-title">NC Khata v1.1.1</div>
              <div class="row-sub" style="white-space:normal">${bn ? 'আপনার সব হিসাব কেবল ফোনের IndexedDB ও নিজের Google Drive বা টেলিগ্রাম প্রাইভেট ভল্টে সুরক্ষিত থাকে।' : 'Your data stays strictly on your device & your private Google Drive or Telegram vault.'}</div>
            </div>
          </div>
        </div>
        <div class="list-row clickable" id="privacyPolicyRow">
          <div class="row-left">
            <div class="icon-slot">${ICONS.shield}</div>
            <div>
              <div class="row-title">${bn ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}</div>
              <div class="row-sub">${bn ? 'আপনার ডেটা ও নিরাপত্তা নীতিমালা পড়ুন' : 'Read how your ledger data is protected'}</div>
            </div>
          </div>
          <div class="chevron-muted">${ICONS.chevronRight}</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('editProfileBtn').onclick = openEditProfileModal;
  document.getElementById('heroAvatarClick').onclick = openEditProfileModal;
  document.getElementById('privacyPolicyRow').onclick = () => {
    const url = isCapacitorNative() ? 'https://nc-khata.netlify.app/privacy.html' : '/privacy.html';
    if (isCapacitorNative()) {
      openExternalUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  document.getElementById('pinLockRow').onclick = async () => {
    if (settings.appPinEnabled) {
      const entered = await openPromptDialog({
        title: bn ? 'PIN লক বন্ধ করুন' : 'Disable App PIN',
        message: bn ? 'বন্ধ করতে বর্তমান ৪ সংখ্যার পিন দিন।' : 'Enter your current 4-digit PIN to disable.',
        placeholder: '••••',
        isPassword: true
      });
      if (!entered) return;
      const ok = await verifyAppPin(entered);
      if (!ok) {
        showToast(bn ? 'ভুল পিন' : 'Incorrect PIN');
        return;
      }
      await disableAppPin();
      showToast(bn ? 'PIN লক বন্ধ করা হয়েছে' : 'PIN Lock disabled');
    } else {
      openSetPinModal();
    }
  };

  document.getElementById('jsonExportBtn').onclick = () => {
    exportTextFile(
      'nc_khata_backup.json',
      'application/json',
      JSON.stringify(getStoreState().vault, null, 2),
      bn ? 'JSON ব্যাকআপ ডাউনলোড হয়েছে' : 'JSON backup downloaded'
    );
  };

  const jsonImportInp = document.getElementById('jsonImportFile');
  document.getElementById('jsonImportBtn').onclick = () => jsonImportInp.click();
  jsonImportInp.onchange = async (e) => {
    const file = e.target.files?.[0];
    jsonImportInp.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      openModal(`
        <div class="section-heading" style="margin-bottom:6px">${bn ? 'ব্যাকআপ কীভাবে রিস্টোর করবেন?' : 'How to restore backup?'}</div>
        <div class="row-sub" style="white-space:normal;line-height:1.5;margin-bottom:14px">
          ${bn ? '"মিলিয়ে নিন" দিলে বর্তমান হিসাবের সাথে ব্যাকআপ যুক্ত হবে; "সব বদলে রিস্টোর" দিলে বর্তমান হিসাবের জায়গায় ব্যাকআপ বসবে।' : 'Merge keeps current items and adds missing ones; Replace overwrites current items.'}
        </div>
        <button class="btn btn-primary btn-pill" id="impMergeBtn" style="margin-bottom:8px">${bn ? 'মিলিয়ে নিন (Merge)' : 'Merge with current'}</button>
        <button class="btn btn-danger-outline btn-pill" id="impReplaceBtn">${bn ? 'সব বদলে রিস্টোর করুন (Replace)' : 'Replace existing'}</button>
      `, null, true);

      const runImport = async (mode) => {
        try {
          const stats = await importBackupVault(parsed, { mode });
          closeModal();
          showToast(bn
            ? `রিস্টোর সম্পন্ন (${fmtNum(stats.transactionsCount)}টি লেনদেন, ${fmtNum(stats.customersCount)} জন)`
            : `Restored (${stats.transactionsCount} txns, ${stats.customersCount} contacts)`);
        } catch (err) {
          closeModal();
          showToast(String(err?.message || err));
        }
      };
      document.getElementById('impMergeBtn').onclick = () => runImport('merge');
      document.getElementById('impReplaceBtn').onclick = () => runImport('replace');
    } catch (err) {
      showToast(String(err?.message || err));
    }
  };

  const syncBtn = document.getElementById('syncPushBtn');
  if (syncBtn) {
    syncBtn.onclick = async () => {
      try {
        await syncNow({ silent: false, interactive: true });
        showToast(hasBoth
          ? (bn ? 'Google Drive ও Telegram দুই জায়গাতেই সিঙ্ক সম্পন্ন' : 'Synced with Google Drive & Telegram')
          : (hasGoogle
            ? (bn ? 'Google Drive-এ সিঙ্ক সম্পন্ন' : 'Synced with Google Drive')
            : (bn ? 'টেলিগ্রামে সিঙ্ক সম্পন্ন' : 'Synced with Telegram')));
      } catch (err) {
        showToast(String(err?.message || err));
      }
    };
  }

  const unlinkBtn = document.getElementById('unlinkTgBtn');
  if (unlinkBtn) {
    unlinkBtn.onclick = async () => {
      unlinkBtn.disabled = true;
      try {
        await unlinkTelegramToLocal();
      } finally {
        if (unlinkBtn.isConnected) unlinkBtn.disabled = false;
      }
    };
  }

  const unlinkGoogleBtn = document.getElementById('unlinkGoogleBtn');
  if (unlinkGoogleBtn) {
    unlinkGoogleBtn.onclick = async () => {
      unlinkGoogleBtn.disabled = true;
      try {
        await unlinkGoogleToLocal();
      } finally {
        if (unlinkGoogleBtn.isConnected) unlinkGoogleBtn.disabled = false;
      }
    };
  }

  const linkGoogleBtn = document.getElementById('linkGoogleNowBtn');
  if (linkGoogleBtn) {
    let linkingGoogle = false;
    linkGoogleBtn.onclick = async () => {
      if (linkingGoogle) return;
      linkingGoogle = true;
      linkGoogleBtn.style.opacity = '0.6';
      try {
        const hadTgBefore = Boolean(tgUser);
        const gUser = await signInWithGoogle();
        await completeGoogleAuth(gUser);
        showToast(hadTgBefore
          ? (bn ? 'Google Drive যুক্ত হয়েছে — এখন দুই জায়গাতেই অটো সিঙ্ক হবে!' : 'Google Drive linked — dual cloud sync active!')
          : (bn ? 'Google Drive ব্যাকআপ যুক্ত হয়েছে' : 'Connected with Google Drive'));
      } catch (err) {
        showToast(String(err?.message || err));
      } finally {
        linkingGoogle = false;
        if (linkGoogleBtn.isConnected) linkGoogleBtn.style.opacity = '';
      }
    };
  }

  const linkBtn = document.getElementById('linkTgNowBtn');
  if (linkBtn) {
    linkBtn.onclick = async () => {
      clearLoginUiState();
      await startLinkingTelegramFromLocal();
    };
  }

  document.getElementById('toggleDarkRow').onclick = async () => {
    const nextDark = activePalette ? !activePalette.isDark : (settings.isDark === false);
    await saveCustomBgColor('');
    await updateSettings({ isDark: nextDark });
  };
  document.getElementById('customThemeRow').onclick = () => openThemeCustomizerModal();
  document.getElementById('langBnBtn').onclick = () => { if (!bn) updateSettings({ isBangla: true }); };
  document.getElementById('langEnBtn').onclick = () => { if (bn) updateSettings({ isBangla: false }); };
  document.getElementById('resetZeroBtn').onclick = async () => {
    const ok = await openConfirmDialog({
      title: bn ? 'সব হিসাব ৳০ করবেন?' : 'Reset all balances to 0?',
      message: bn ? 'সব আয়-ব্যয় ও পাওনা-দেনার হিসাব মুছে ৳০ হয়ে যাবে।' : 'This will clear all cashbook and customer ledger entries.',
      confirmLabel: bn ? 'হ্যাঁ, মুছে ৳০ করুন' : 'Clear all',
      danger: true
    });
    if (!ok) return;
    await resetVaultToEmpty();
    showToast(bn ? 'সব হিসাব ৳০ করা হয়েছে' : 'Cleared to 0');
  };
  document.getElementById('logoutBtn').onclick = async () => {
    clearLoginUiState();
    resetUiSessionFilters();
    await logoutCurrentProvider();
  };
}

function openThemeCustomizerModal() {
  const { settings } = getStoreState();
  const bn = isBn();
  const origDark = settings.isDark !== false;
  const originalBg = normalizeHex(settings.customBgColor || '');
  const startHex = originalBg || (origDark ? '#090A0D' : '#F8F9FB');
  const startRgb = hexToRgb(startHex) || { r: 9, g: 10, b: 13 };
  const startHsv = rgbToHsv(startRgb.r, startRgb.g, startRgb.b);

  let hue = startHsv.h;
  let sat = startHsv.s;
  let val = startHsv.v;
  let currentHex = startHex;
  let committed = false;

  const PRESETS = [
    { hex: '#090A0D', label: bn ? 'ডিফল্ট ডার্ক' : 'Default Dark' },
    { hex: '#0B1528', label: bn ? 'মিডনাইট নেভি' : 'Midnight Navy' },
    { hex: '#0A1D16', label: bn ? 'ডিপ ফরেস্ট' : 'Deep Forest' },
    { hex: '#1B1226', label: bn ? 'রয়্যাল প্লাম' : 'Royal Plum' },
    { hex: '#1C1917', label: bn ? 'ওয়ার্ম চারকোল' : 'Warm Charcoal' },
    { hex: '#F8F9FB', label: bn ? 'ডিফল্ট লাইট' : 'Default Light' },
    { hex: '#FBF7EF', label: bn ? 'খাতা ক্রিম' : 'Paper Cream' },
    { hex: '#EEF5F0', label: bn ? 'মিন্ট স্লেট' : 'Mint Slate' },
    { hex: '#EFF4FF', label: bn ? 'স্কাই আইস' : 'Sky Ice' },
    { hex: '#FDF2F8', label: bn ? 'সফট রোজ' : 'Soft Rose' }
  ];

  openModal(`
    <div class="section-heading" style="margin-bottom:4px">${bn ? 'কাস্টম ব্যাকগ্রাউন্ড ও কনট্রাস্ট স্টুডিও' : 'Background Color Studio'}</div>
    <div class="row-sub" style="white-space:normal;line-height:1.45;margin-bottom:10px">
      ${bn
        ? 'ইলাস্ট্রেটরের মতো ড্র্যাগ করে বা রঙ কোড লিখে ব্যাকগ্রাউন্ড বেছে নিন — হিসাব ও বিপরীত হাইলাইট রঙ অটো স্পষ্ট হবে।'
        : 'Drag anywhere or enter a hex code — ledger text and complementary highlight adjust automatically for clarity.'}
    </div>

    <div class="theme-preview-card" id="cpLivePreview">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
        <span style="font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;background:var(--accent);color:var(--accent-fg)" id="cpAccentBadge">
          ${bn ? 'বিপরীত হাইলাইট' : 'Complementary Accent'}
        </span>
        <span style="font-size:11px;font-weight:600;color:var(--text-secondary)" id="cpContrastBadge">--</span>
      </div>
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">
        <div>
          <div style="font-size:11px;color:var(--text-secondary)">${bn ? 'হিসাব ব্যালেন্স' : 'Net Balance'}</div>
          <div style="font-size:20px;font-weight:700;color:var(--text-primary);letter-spacing:-0.02em">${fmtMoney(12450)}</div>
        </div>
        <div style="text-align:right;font-size:12px;font-weight:600;line-height:1.5">
          <div style="color:var(--positive)">+${fmtMoney(8200)}</div>
          <div style="color:var(--negative)">-${fmtMoney(2100)}</div>
        </div>
      </div>
    </div>

    <div class="cp-canvas-wrap" id="cpCanvasWrap" style="touch-action:none">
      <canvas id="cpCanvas" width="320" height="156" style="display:block;width:100%;height:100%"></canvas>
      <div class="cp-thumb" id="cpThumb"></div>
    </div>

    <div class="cp-hue-wrap" id="cpHueWrap" style="touch-action:none">
      <div class="cp-hue-thumb" id="cpHueThumb"></div>
    </div>

    <div class="cp-hex-row">
      <div class="cp-swatch-preview" id="cpSwatchPreview"></div>
      <div style="flex:1;min-width:0">
        <label class="label-sm" for="cpHexInput" style="display:block;margin-bottom:3px">${bn ? 'হেক্স রঙ কোড (Hex Code)' : 'Hex Color Code'}</label>
        <input class="input" id="cpHexInput" type="text" maxlength="7" spellcheck="false" autocomplete="off" placeholder="#090A0D" style="margin:0;font-family:monospace;text-transform:uppercase" />
      </div>
    </div>

    <div class="label-sm" style="margin:10px 0 6px">${bn ? 'প্রস্তুত থিম কালার' : 'Curated Swatches'}</div>
    <div class="cp-presets" id="cpPresets">
      ${PRESETS.map((p) => `<button type="button" class="cp-preset-dot" data-hex="${p.hex}" title="${esc(p.label)}" aria-label="${esc(p.label)}" style="background:${p.hex}"></button>`).join('')}
    </div>

    <button class="btn btn-primary btn-pill" id="mSave" style="margin-top:14px">${bn ? 'এই রঙ সেভ করুন' : 'Save Custom Color'}</button>
    <button class="btn btn-secondary btn-pill" id="cpResetBtn" style="margin-top:8px">${bn ? 'ডিফল্ট ডার্ক/লাইট থিমে ফিরুন' : 'Reset to Default Dark/Light'}</button>
  `, async () => {
    const valid = normalizeHex(currentHex) || startHex;
    committed = true;
    activeModalOnClose = null;
    await saveCustomBgColor(valid);
    closeModal();
    showToast(bn ? `ব্যাকগ্রাউন্ড রঙ (${valid}) সেভ হয়েছে` : `Saved color (${valid})`);
  }, false, () => {
    if (!committed) applyThemeToDocument(originalBg, origDark);
  });

  const canvas = document.getElementById('cpCanvas');
  const canvasWrap = document.getElementById('cpCanvasWrap');
  const hueWrap = document.getElementById('cpHueWrap');
  const thumb = document.getElementById('cpThumb');
  const hueThumb = document.getElementById('cpHueThumb');
  const hexInput = document.getElementById('cpHexInput');
  const swatchPreview = document.getElementById('cpSwatchPreview');
  const contrastBadge = document.getElementById('cpContrastBadge');
  const presetsWrap = document.getElementById('cpPresets');

  function drawSvCanvas() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const pure = hsvToRgb(hue, 100, 100);
    ctx.fillStyle = rgbToHex(pure.r, pure.g, pure.b);
    ctx.fillRect(0, 0, w, h);

    const whiteGrad = ctx.createLinearGradient(0, 0, w, 0);
    whiteGrad.addColorStop(0, 'rgba(255,255,255,1)');
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    const blackGrad = ctx.createLinearGradient(0, 0, 0, h);
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    blackGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(0, 0, w, h);
  }

  function syncPickerUi(syncHexText = true) {
    const rgb = hsvToRgb(hue, sat, val);
    currentHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    const palette = applyThemeToDocument(currentHex, origDark);

    if (thumb) {
      thumb.style.left = `${sat.toFixed(2)}%`;
      thumb.style.top = `${(100 - val).toFixed(2)}%`;
      thumb.style.background = currentHex;
      thumb.style.borderColor = palette?.isDark ? '#FFFFFF' : '#111827';
    }
    if (hueThumb) {
      hueThumb.style.left = `${((hue / 360) * 100).toFixed(2)}%`;
    }
    if (swatchPreview) {
      swatchPreview.style.background = currentHex;
    }
    if (hexInput && syncHexText) {
      hexInput.value = currentHex;
    }
    if (contrastBadge && palette) {
      contrastBadge.textContent = bn
        ? `কমপ্লিমেন্টারি অটো টেক্সট · কনট্রাস্ট ${palette.primaryContrast}:1`
        : `Complementary text · Contrast ${palette.primaryContrast}:1`;
    }
    if (presetsWrap) {
      presetsWrap.querySelectorAll('.cp-preset-dot').forEach((dot) => {
        dot.classList.toggle('active', dot.dataset.hex === currentHex);
      });
    }
  }

  function attachDrag(el, onPoint) {
    if (!el) return;
    let dragging = false;
    const handle = (e) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      onPoint(rx, ry);
    };
    el.addEventListener('pointerdown', (e) => {
      dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
      handle(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      e.preventDefault();
      handle(e);
    });
    const stop = (e) => {
      if (!dragging) return;
      dragging = false;
      try { el.releasePointerCapture(e.pointerId); } catch {}
    };
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
  }

  attachDrag(canvasWrap, (rx, ry) => {
    sat = rx * 100;
    val = (1 - ry) * 100;
    syncPickerUi(true);
  });

  attachDrag(hueWrap, (rx) => {
    hue = Math.min(359.5, rx * 360);
    drawSvCanvas();
    syncPickerUi(true);
  });

  if (hexInput) {
    hexInput.oninput = () => {
      const norm = normalizeHex(hexInput.value);
      if (!norm) return;
      const rgb = hexToRgb(norm);
      if (!rgb) return;
      const nextHsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
      hue = nextHsv.s > 1 ? nextHsv.h : hue;
      sat = nextHsv.s;
      val = nextHsv.v;
      drawSvCanvas();
      syncPickerUi(false);
    };
    hexInput.onblur = () => {
      hexInput.value = currentHex;
    };
  }

  if (presetsWrap) {
    presetsWrap.querySelectorAll('.cp-preset-dot').forEach((btn) => {
      btn.onclick = () => {
        const norm = normalizeHex(btn.dataset.hex);
        const rgb = norm ? hexToRgb(norm) : null;
        if (!rgb) return;
        const nextHsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        hue = nextHsv.s > 1 ? nextHsv.h : hue;
        sat = nextHsv.s;
        val = nextHsv.v;
        drawSvCanvas();
        syncPickerUi(true);
      };
    });
  }

  document.getElementById('cpResetBtn').onclick = async () => {
    committed = true;
    activeModalOnClose = null;
    await saveCustomBgColor('');
    closeModal();
    showToast(bn ? 'ডিফল্ট থিমে ফিরে এসেছে' : 'Reset to default theme');
  };

  drawSvCanvas();
  syncPickerUi(true);
}

let activeDialogResolver = null;
let activeModalOnClose = null;
let activeModalDismissible = true;

function runModalOnClose() {
  if (activeModalOnClose) {
    const cb = activeModalOnClose;
    activeModalOnClose = null;
    cb();
  }
}

function openModal(html, onSave, hideSaveHandler = false, onClose = null, dismissible = true) {
  if (activeDialogResolver) {
    const prev = activeDialogResolver;
    activeDialogResolver = null;
    prev(null);
  }
  runModalOnClose();
  activeModalOnClose = typeof onClose === 'function' ? onClose : null;
  activeModalDismissible = Boolean(dismissible);
  const bd = document.getElementById('modalBackdrop');
  const sheet = document.getElementById('modalSheet');
  sheet.innerHTML = `<div class="sheet-handle"></div>` + html + `<button class="btn btn-secondary btn-pill" id="mCancel" style="margin-top:8px">${isBn() ? 'বন্ধ করুন' : 'Close'}</button>`;
  bd.classList.add('open');
  document.getElementById('mCancel').onclick = () => closeModal();
  const saveBtn = document.getElementById('mSave');
  if (!hideSaveHandler && onSave && saveBtn) {
    let busy = false;
    saveBtn.onclick = async () => {
      if (busy) return;
      busy = true;
      saveBtn.disabled = true;
      try {
        await onSave();
      } finally {
        busy = false;
        if (document.getElementById('mSave') === saveBtn) {
          saveBtn.disabled = false;
        }
      }
    };
  }
}

function closeModal() {
  const bd = document.getElementById('modalBackdrop');
  const sheet = document.getElementById('modalSheet');
  bd.classList.remove('open');
  document.body.classList.remove('modal-printing');
  activeModalDismissible = true;
  if (activeDialogResolver) {
    const r = activeDialogResolver;
    activeDialogResolver = null;
    r(null);
  }
  if (sheet) sheet.innerHTML = '';
  runModalOnClose();
}

function openConfirmDialog({ title, message, confirmLabel, cancelLabel, danger = false, dismissible = true }) {
  const bn = isBn();
  return new Promise((resolve) => {
    const bd = document.getElementById('modalBackdrop');
    const sheet = document.getElementById('modalSheet');
    if (activeDialogResolver) {
      const prev = activeDialogResolver;
      activeDialogResolver = null;
      prev(null);
    }
    runModalOnClose();
    activeModalDismissible = Boolean(dismissible);
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      activeDialogResolver = null;
      activeModalDismissible = true;
      bd.classList.remove('open');
      sheet.innerHTML = '';
      resolve(val);
    };
    activeDialogResolver = () => finish(false);
    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="section-heading" style="margin-bottom:6px">${esc(title)}</div>
      <div class="row-sub" style="white-space:normal;line-height:1.5;margin-bottom:14px">${esc(message)}</div>
      <button class="btn ${danger ? 'btn-danger-outline' : 'btn-primary'} btn-pill" id="dlgYes">${esc(confirmLabel || (bn ? 'নিশ্চিত' : 'Confirm'))}</button>
      <button class="btn btn-secondary btn-pill" id="dlgNo" style="margin-top:8px">${esc(cancelLabel || (bn ? 'বাতিল করুন' : 'Cancel'))}</button>
    `;
    bd.classList.add('open');
    document.getElementById('dlgYes').onclick = () => finish(true);
    document.getElementById('dlgNo').onclick = () => finish(false);
  });
}

function openPromptDialog({ title, message = '', placeholder = '', isPassword = false, confirmLabel, dismissible = true }) {
  const bn = isBn();
  return new Promise((resolve) => {
    const bd = document.getElementById('modalBackdrop');
    const sheet = document.getElementById('modalSheet');
    if (activeDialogResolver) {
      const prev = activeDialogResolver;
      activeDialogResolver = null;
      prev(null);
    }
    runModalOnClose();
    activeModalDismissible = Boolean(dismissible);
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      activeDialogResolver = null;
      activeModalDismissible = true;
      bd.classList.remove('open');
      sheet.innerHTML = '';
      resolve(val);
    };
    activeDialogResolver = () => finish(null);
    sheet.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="section-heading" style="margin-bottom:6px">${esc(title)}</div>
      ${message ? `<div class="row-sub" style="white-space:normal;line-height:1.5;margin-bottom:10px">${esc(message)}</div>` : ''}
      ${isPassword
        ? pwdInputHtml('dlgInput', placeholder)
        : `<input class="input" id="dlgInput" type="text" placeholder="${esc(placeholder)}" />`}
      <button class="btn btn-primary btn-pill" id="dlgOk">${esc(confirmLabel || (bn ? 'নিশ্চিত করুন' : 'Submit'))}</button>
      <button class="btn btn-secondary btn-pill" id="dlgCancel" style="margin-top:8px">${bn ? 'বাতিল করুন' : 'Cancel'}</button>
    `;
    bd.classList.add('open');
    if (isPassword) wirePasswordToggles(sheet);
    const inp = document.getElementById('dlgInput');
    inp?.focus();
    inp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(inp.value || '');
      }
    });
    document.getElementById('dlgOk').onclick = () => finish(inp?.value || '');
    document.getElementById('dlgCancel').onclick = () => finish(null);
  });
}

window.__ncKhataHandleBack = () => {
  const pinOverlay = document.getElementById('pinLockOverlay');
  const modalBd = document.getElementById('modalBackdrop');
  if (pinOverlay && pinOverlay.classList.contains('open')) {
    if (modalBd && modalBd.classList.contains('open') && activeModalDismissible) {
      closeModal();
      return 'handled';
    }
    return 'exit';
  }
  if (modalBd && modalBd.classList.contains('open')) {
    if (activeModalDismissible) {
      closeModal();
    }
    return 'handled';
  }
  const { settings } = getStoreState();
  const loggedIntoMode = Boolean(settings?.authProvider && settings?.accountMode && !settings?.needsModeSelection);
  if (!settings?.authProvider) {
    if (ui.loginMode === 'qr') {
      cancelTelegramQrLogin();
      ui.loginMode = 'phone';
      ui.loginError = '';
      render();
      return 'handled';
    }
    if (ui.loginStep !== 'phone') {
      ui.loginStep = 'phone';
      ui.loginOtpDraft = '';
      ui.loginError = '';
      ui.loginHint = '';
      render();
      return 'handled';
    }
    if (settings?.linkingFromLocal) {
      cancelTelegramQrLogin();
      clearLoginUiState();
      cancelLinkingTelegramFromLocal();
      return 'handled';
    }
  }
  if (ui.tab === 'baki' && ui.selectedCustomerId) {
    ui.selectedCustomerId = null;
    render();
    return 'handled';
  }
  if (loggedIntoMode && ui.tab !== 'cashbox') {
    ui.tab = 'cashbox';
    render();
    return 'handled';
  }
  const now = Date.now();
  if (now - ui.lastBackPressAt < 2000) return 'exit';
  ui.lastBackPressAt = now;
  showToast(isBn() ? 'বের হতে আবার ব্যাক চাপুন' : 'Press back again to exit');
  return 'handled';
};

document.addEventListener('visibilitychange', () => {
  const { settings } = getStoreState();
  if (document.hidden) {
    ui.hiddenAt = Date.now();
  } else {
    const hiddenFor = ui.hiddenAt ? (Date.now() - ui.hiddenAt) : 0;
    ui.hiddenAt = 0;
    if (settings?.appPinEnabled && settings?.appPinHash && ui.pinUnlocked && hiddenFor > 15000) {
      ui.pinUnlocked = false;
      ui.pinDraft = '';
      ui.pinErrorMsg = '';
      render();
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const bd = document.getElementById('modalBackdrop');
    if (bd && bd.classList.contains('open') && activeModalDismissible) {
      closeModal();
    }
  }
});

document.getElementById('modalBackdrop').onclick = (e) => {
  if (e.target.id === 'modalBackdrop' && activeModalDismissible) closeModal();
};

if (!isCapacitorNative()) {
  window.addEventListener('resize', () => {
    const nextWide = window.innerWidth >= 860;
    if (nextWide !== ui.wideMode) {
      ui.wideMode = nextWide;
      render();
    }
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

document.getElementById('topProfileBtn').onclick = () => {
  ui.tab = 'settings';
  ui.selectedCustomerId = null;
  render();
};

document.querySelectorAll('.nav-item, .rail-item').forEach((btn) => {
  btn.onclick = () => {
    ui.tab = btn.dataset.tab;
    ui.selectedCustomerId = null;
    render();
  };
});

subscribeStore((_state, meta) => {
  if (meta?.syncOnly) {
    updateTopProfileButton();
    return;
  }
  render();
});

initStore();
