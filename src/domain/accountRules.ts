/**
 * Username and password rules. Kept simple on purpose: easy to type on a phone, hard to
 * get completely wrong. The same limits are enforced in firestore.rules.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 64;
export const DISPLAY_NAME_MAX = 40;

/** Lower-case English letters, digits, dot, dash and underscore; starts with a letter or digit. */
const USERNAME = /^[a-z0-9][a-z0-9._-]*$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Hebrew error, or null when the username is fine. */
export function usernameProblem(raw: string): string | null {
  const u = normalizeUsername(raw);
  if (u.length < USERNAME_MIN) return `שם משתמש: לפחות ${USERNAME_MIN} תווים`;
  if (u.length > USERNAME_MAX) return `שם משתמש: עד ${USERNAME_MAX} תווים`;
  if (!USERNAME.test(u)) return "שם משתמש: רק אותיות באנגלית, ספרות, נקודה, מקף או קו תחתון";
  return null;
}

/** The password rules, one line each, for showing under the field. */
export const PASSWORD_RULES = [`לפחות ${PASSWORD_MIN} תווים`, "לפחות אות אחת (עברית או אנגלית)", "לפחות ספרה אחת"];

export interface PasswordCheck {
  length: boolean;
  letter: boolean;
  digit: boolean;
}

export function checkPassword(pw: string): PasswordCheck {
  return {
    length: pw.length >= PASSWORD_MIN && pw.length <= PASSWORD_MAX,
    letter: /[A-Za-z\u0590-\u05FF]/.test(pw),
    digit: /\d/.test(pw),
  };
}

export function passwordProblem(pw: string): string | null {
  const c = checkPassword(pw);
  if (pw.length > PASSWORD_MAX) return `סיסמה: עד ${PASSWORD_MAX} תווים`;
  if (!c.length) return `סיסמה: לפחות ${PASSWORD_MIN} תווים`;
  if (!c.letter) return "סיסמה: צריכה לפחות אות אחת";
  if (!c.digit) return "סיסמה: צריכה לפחות ספרה אחת";
  return null;
}

export function displayNameProblem(raw: string): string | null {
  const n = raw.trim();
  if (!n) return "צריך שם להצגה";
  if (n.length > DISPLAY_NAME_MAX) return `שם להצגה: עד ${DISPLAY_NAME_MAX} תווים`;
  return null;
}

/**
 * Firebase signs in with an email address. Users only ever see their username; this address
 * is built from it and never receives mail.
 */
export const LOGIN_DOMAIN = "users.tsaad-running.app";
export function loginEmail(username: string): string {
  return `${normalizeUsername(username)}@${LOGIN_DOMAIN}`;
}
