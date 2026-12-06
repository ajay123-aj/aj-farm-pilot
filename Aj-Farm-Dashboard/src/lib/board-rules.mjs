// Board field rules, shared by the server and the browser (Boards page). Plain JS, no Node APIs.
// Must match the firmware: BOARD_ID in Config.h, topics "aj-farm/<BOARD_ID>/...".

export const BOARD_NAME_MAX = 60;
export const MQTT_USER_MAX = 64;
export const MQTT_PASSWORD_MAX = 128;

const BOARD_ID_RE = /^[a-z0-9][a-z0-9-]{2,31}$/;
const HOST_RE = /^[A-Za-z0-9.-]{1,253}$/;
/** Names used by other dashboard pages (/dashboard/users, /dashboard/models, /dashboard/leads...). */
const RESERVED = new Set(["users", "boards", "new", "models", "leads", "activity"]);

/**
 * @param {string} boardId
 * @returns {string} MQTT topic base for this board
 */
export function topicBase(boardId) {
  return `aj-farm/${boardId}`;
}

/**
 * @param {string} id
 * @returns {string | null}
 */
export function boardIdError(id) {
  if (!BOARD_ID_RE.test(id)) return "Board ID must be 3-32 lowercase letters, digits or '-', starting with a letter or digit.";
  if (RESERVED.has(id)) return `"${id}" is reserved, pick another board ID.`;
  return null;
}

/**
 * @param {{ name: string, host: string, port: number, username: string, password?: string }} b
 * @returns {string | null}
 */
export function boardFieldsError(b) {
  if (!b.name || b.name.length > BOARD_NAME_MAX) return `Board name must be 1-${BOARD_NAME_MAX} characters.`;
  if (!HOST_RE.test(b.host)) return "MQTT broker must be an IP address or host name (e.g. 192.168.29.137).";
  if (!Number.isInteger(b.port) || b.port < 1 || b.port > 65535) return "MQTT port must be 1-65535 (usually 1883).";
  if (b.username.length > MQTT_USER_MAX) return `MQTT username must be at most ${MQTT_USER_MAX} characters.`;
  if (b.password !== undefined && b.password.length > MQTT_PASSWORD_MAX) return `MQTT password must be at most ${MQTT_PASSWORD_MAX} characters.`;
  return null;
}

/**
 * Suggested ID for a new board, e.g. "farm-7k2q".
 * @returns {string}
 */
export function suggestBoardId() {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  return "farm-" + Array.from(bytes, (b) => abc[b % abc.length]).join("");
}
