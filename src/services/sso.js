// HappiMynd single sign-on.
//
// Quizzard has no passwords of its own: "Continue with HappiMynd" sends the user
// to happimynd.com/v2/sso, which logs them in with their mobile OTP (or sees they
// are already logged in on the website) and sends them back here with
// ?sso_code=... . The backend swaps that code for a signed session token, which
// every API call sends as "Authorization: Bearer <token>".

export const SSO_START_URL = 'https://happimynd.com/v2/sso';

const TOKEN_KEY = 'quizzard_token';
const USER_KEY = 'currentUser';
// Set once per tab, so the silent "are you logged in on the website?" check
// happens on the first visit only and can never loop.
const SILENT_CHECK_KEY = 'quizzard_sso_checked';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSession(user, token) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearSession() {
  try {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Where to come back to: the current page, without any sso_* parameters. */
function returnUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete('sso_code');
  url.searchParams.delete('sso_error');
  url.hash = '';
  return url.toString();
}

/**
 * Go to the HappiMynd login. `silent` only checks whether the user is already
 * logged in on the website and comes straight back either way (no login form).
 */
export function startSso({ silent = false } = {}) {
  const params = new URLSearchParams({ app: 'quizzard', return_to: returnUrl() });
  if (silent) params.set('prompt', 'none');
  window.location.assign(`${SSO_START_URL}?${params.toString()}`);
}

/** Read ?sso_code / ?sso_error from the URL and remove them so a refresh can't reuse them. */
export function takeSsoParams() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('sso_code');
  const error = url.searchParams.get('sso_error');
  if (code !== null || error !== null) {
    url.searchParams.delete('sso_code');
    url.searchParams.delete('sso_error');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }
  return { code, error };
}

/** True the first time in this tab; marks the silent check as done. */
export function shouldRunSilentCheck() {
  try {
    if (sessionStorage.getItem(SILENT_CHECK_KEY)) return false;
    sessionStorage.setItem(SILENT_CHECK_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

/** Headers for a backend call, with the session token when signed in. */
export function authHeader() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
