// User field rules, shared by the server, the browser (Users page) and scripts/migrate.mjs.
// Plain JS (no Node APIs) so all three can import it.

export const USERNAME_MAX = 50;
export const FULL_NAME_MAX = 100;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const USERNAME_RE = /^[A-Za-z0-9._-]{3,50}$/;
const MOBILE_RE = /^\+?\d{10,15}$/;

/**
 * "+91 98765-43210" -> "+919876543210" (spaces, dashes and brackets removed).
 * @param {string} s
 * @returns {string}
 */
export function normalizeMobile(s) {
  return String(s ?? "").replace(/[\s()-]/g, "");
}

/**
 * @param {string} u
 * @returns {string | null} error message, or null if valid
 */
export function usernameError(u) {
  return USERNAME_RE.test(u) ? null : "Username must be 3-50 letters, digits, dot, dash or underscore.";
}

/**
 * @param {string} m already normalized with normalizeMobile()
 * @returns {string | null}
 */
export function mobileError(m) {
  return MOBILE_RE.test(m) ? null : "Mobile must be 10-15 digits, optionally starting with + (e.g. 9876543210 or +919876543210).";
}

/**
 * @param {string} p
 * @returns {string | null}
 */
export function passwordError(p) {
  if (typeof p !== "string" || p.length < PASSWORD_MIN) return `Password must be at least ${PASSWORD_MIN} characters.`;
  if (p.length > PASSWORD_MAX) return `Password must be at most ${PASSWORD_MAX} characters.`;
  return null;
}

/**
 * @param {string} n
 * @returns {string | null}
 */
export function fullNameError(n) {
  return n.length > FULL_NAME_MAX ? `Name must be at most ${FULL_NAME_MAX} characters.` : null;
}

export const EMAIL_MAX = 190;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * " Ajay@Example.COM " -> "ajay@example.com"
 * @param {string} s
 * @returns {string}
 */
export function normalizeEmail(s) {
  return String(s ?? "").trim().toLowerCase();
}

/**
 * @param {string} e already normalized with normalizeEmail()
 * @returns {string | null}
 */
export function emailError(e) {
  if (!e) return "Email is required.";
  if (e.length > EMAIL_MAX || !EMAIL_RE.test(e)) return "Enter a valid email address (e.g. name@example.com).";
  return null;
}

/** How each role is named in the dashboard. */
export const ROLE_LABEL = { master: "Super admin", admin: "Sub-admin", client: "Client" };

/** Longest message on the main-page "Contact us" form. */
export const CONTACT_MESSAGE_MAX = 2000;
