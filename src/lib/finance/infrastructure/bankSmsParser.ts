import {KotakNotificationParser, type ParseResult} from "./kotakNotificationParser";
import type {RawNotificationEvent} from "../domain/notificationModels";

export const BANK_SMS_SENDERS = {
  KOTAKB: "kotak", HDFCBK: "hdfc", SBIINB: "sbi", ICICIB: "icici", AXISBK: "axis",
} as const;
export type SmsBank = typeof BANK_SMS_SENDERS[keyof typeof BANK_SMS_SENDERS];
export function bankFromSmsSender(sender: string): SmsBank | undefined {
  const match = sender.trim().toUpperCase().match(/^(?:[A-Z]{2}-)?([A-Z]{6})(?:-[STGP])?$/);
  return match ? BANK_SMS_SENDERS[match[1] as keyof typeof BANK_SMS_SENDERS] : undefined;
}
/** Direct SMS from known sender IDs only. Do not attribute an unfamiliar sender to Kotak. */
export function parseBankAlert(event: RawNotificationEvent): ParseResult {
  if (event.packageName !== "atlas.finance.sms") return KotakNotificationParser.parse(event);
  const bank = bankFromSmsSender(event.sender);
  if (!bank) return {success:false,rejectedReason:"Unsupported bank sender"};
  if (bank === "kotak") return KotakNotificationParser.parse(event);
  // Recognize common Indian bank alert fields, but avoid auto-posting non-Kotak formats until verified.
  const normalized = {...event,text:event.text.replace(/\b(?:acct|a\/c\s*no\.)\b/gi,"account")};
  const result = KotakNotificationParser.parse(normalized);
  if (!result.success || !result.transaction) return result;
  const t = result.transaction;
  if (!t.accountMask || !t.referenceNumber || t.merchantOrBeneficiary === "Kotak Transaction")
    return {success:false,rejectedReason:"Bank message needs an account, reference and merchant to be parsed safely"};
  return {success:true,transaction:{...t,bank,normalizedFingerprint:`ref:${bank}:${t.accountMask}:${t.referenceNumber.toUpperCase()}`,isAmbiguous:true,ambiguityReason:"Confirm this bank's transaction format and account."}};
}
