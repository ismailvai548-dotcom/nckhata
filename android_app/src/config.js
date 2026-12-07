const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

export const APP_CONFIG = {
  TG_API_ID: String(env.VITE_TG_API_ID || '').trim(),
  TG_API_HASH: String(env.VITE_TG_API_HASH || '').trim(),
  GOOGLE_WEB_CLIENT_ID: String(env.VITE_GOOGLE_WEB_CLIENT_ID || '').trim(),
  GOOGLE_ANDROID_CLIENT_ID: String(env.VITE_GOOGLE_ANDROID_CLIENT_ID || '').trim()
};
