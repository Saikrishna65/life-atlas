/** The welcome screen is a native-app account entry point, not an online session check.
 * An already authenticated device continues to work without connectivity.
 */
export const FINANCE_SIGN_IN_REQUEST = "atlas-finance-sign-in-request";
export function requiresFinanceWelcome(native: boolean, email: string | null, pending: boolean): boolean {
  return native && (!email || pending);
}
export function requestFinanceSignIn() {
  window.dispatchEvent(new Event(FINANCE_SIGN_IN_REQUEST));
}
