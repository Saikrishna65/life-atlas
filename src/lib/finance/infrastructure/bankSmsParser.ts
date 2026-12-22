import {KotakNotificationParser, type ParseResult} from "./kotakNotificationParser";
import type {RawNotificationEvent} from "../domain/notificationModels";

// Keep the historical bank type for previously saved records. Only Kotak is enabled for new SMS.
export type SmsBank = "kotak" | "hdfc" | "sbi" | "icici" | "axis";
export const BANK_SMS_SENDERS = { KOTAKB: "kotak" } as const;
export function bankFromSmsSender(sender: string): SmsBank | undefined {
  return /^(?:[A-Z]{2}-)?KOTAKB(?:-[STGP])?$/i.test(sender.trim()) ? "kotak" : undefined;
}
/** Native SMS and Google Messages previews must originate from the enabled Kotak sender ID. */
export function parseBankAlert(event: RawNotificationEvent): ParseResult {
  if (event.packageName === "atlas.finance.sms" || event.packageName === "com.google.android.apps.messaging") {
    if (bankFromSmsSender(event.sender) !== "kotak") return {success:false,rejectedReason:"Only Kotak bank SMS is enabled"};
  }
  return KotakNotificationParser.parse(event);
}
