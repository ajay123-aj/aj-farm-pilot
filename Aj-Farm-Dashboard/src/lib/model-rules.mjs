// Board model field rules, shared by the server and the browser (Board models page). Plain JS.
// code must match BOARD_MODEL in the firmware's Config.h ("m1"); its folder is AJ-Farm-Pilot-<CODE>.

export const MODEL_NAME_MAX = 60;
export const MODEL_DESC_MAX = 300;
const CODE_RE = /^[a-z0-9][a-z0-9-]{0,15}$/;

/**
 * @param {string} code
 * @returns {string | null}
 */
export function modelCodeError(code) {
  if (!CODE_RE.test(code)) return "Model code must be 1-16 lowercase letters, digits or '-' (e.g. m2), same as BOARD_MODEL in Config.h.";
  return null;
}

/**
 * @param {{ name: string, description: string }} m
 * @returns {string | null}
 */
export function modelFieldsError(m) {
  if (!m.name || m.name.length > MODEL_NAME_MAX) return `Model name must be 1-${MODEL_NAME_MAX} characters.`;
  if (m.description.length > MODEL_DESC_MAX) return `Description must be at most ${MODEL_DESC_MAX} characters.`;
  return null;
}

/**
 * Firmware folder for a model code: "m1" -> "AJ-Farm-Pilot-M1".
 * @param {string} code
 * @returns {string}
 */
export function firmwareFolder(code) {
  return `AJ-Farm-Pilot-${code.toUpperCase()}`;
}
