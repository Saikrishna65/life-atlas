/** Display policy only; never grants data or native-action authorization. */
export function canShowAtlasLauncher(path: string, blocked = false, keyboard = false) {
  return !blocked && !keyboard && !/^\/secret\/(?:vault|control-room|account)\/?$/.test(path) && /^\/secret(?:\/|$)/.test(path) && !/^\/secret\/(?:atlas|unlock|lock|auth|security)(?:\/|$)/.test(path);
}
