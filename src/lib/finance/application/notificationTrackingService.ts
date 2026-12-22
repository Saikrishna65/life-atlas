import type { RepaymentSelection } from "../shared/repayment";
import type { TransactionSplit } from "../shared/transactionSplit";
/**
 * Atlas Finance: Kotak Notification Tracking Application Service
 * 
 * Bridges native Android notification listener with Atlas Finance ledger:
 * - Drains durable native pending queue when app starts or resumes.
 * - Deduplicates direct Kotak SMS and supported legacy records.
 * - Matches transactions to active Kotak accounts.
 * - Categorizes and records transactions in the double-entry integer-paise ledger.
 * - Manages review queue for ambiguous or unmapped accounts.
 * - Parsing and categorization run locally; the separate backup service handles saved records.
 */

import { Capacitor, registerPlugin } from "@capacitor/core";
import { IUnitOfWork } from "../storage/interfaces";
import { TransactionService } from "./transactionService";
import { CategorizationService } from "./categorizationService";
import {
  RawNotificationEvent,
  ParsedNotificationTransaction,
  NotificationReviewItem,
  NotificationTrackingStatus,
} from "../domain/notificationModels";
import { parseBankAlert } from "../infrastructure/bankSmsParser";
import { ID, FinanceAccount, Transaction } from "../domain/models";

export interface ParseAlertResult {
  success: boolean;
  parsed?: ParsedNotificationTransaction;
  matchedAccount?: FinanceAccount | null;
  suggestedCategory?: { categoryId: string; categoryName: string } | null;
  isDuplicate?: boolean;
  duplicateReason?: string;
  error?: string;
}

// Capacitor Plugin Interface Contract
export interface IKotakNativePlugin {
  isNotificationAccessGranted(): Promise<{ granted: boolean }>;
  requestNotificationAccess(): Promise<{ opened: boolean }>;
  getTrackingStatus(): Promise<{
    enabled: boolean;
    permissionGranted: boolean;
    notificationPermissionGranted?: boolean;
    smsAvailable?: boolean;
    smsGranted?: boolean;
    captureStart?: number;
    lastInboxCheck?: number;
    lastEventTime: string | null;
    lastTransactionTime: string | null;
    lastError: string | null;
    eventsReceivedCount: number;
    duplicatesIgnoredCount: number;
    pendingCount: number;
  }>;
  setTrackingEnabled(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  getPendingNotifications(): Promise<{ notifications: RawNotificationEvent[]; count: number }>;
  acknowledgeNotifications(options: { ids: string[] }): Promise<{ success: boolean; remainingCount: number }>;
  recordTransactionProcessed(options: { timestamp: string }): Promise<{ success: boolean }>;
  recordDuplicateIgnored(): Promise<{ success: boolean; count: number }>;
  clearTrackingData(): Promise<{ success: boolean }>;
  requestSmsAccess?(): Promise<{ granted: boolean }>;
  reconcileSmsInbox?(): Promise<{imported:number;queueFull:boolean;more:boolean;completed:boolean}>;
  importSmsHistory?(options: { days: number }): Promise<{ imported: number; queueFull: boolean }>;
  requestReviewNotifications?(): Promise<{ granted: boolean }>;
  addListener(eventName: "notificationReceived", listener: (event: RawNotificationEvent) => void): Promise<{ remove: () => void }>;
}

let nativePluginInstance: IKotakNativePlugin | null = null;

function getNativePlugin(): IKotakNativePlugin | null {
  if (nativePluginInstance) return nativePluginInstance;
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("KotakNotificationTracker")) {
    try {
      nativePluginInstance = registerPlugin<IKotakNativePlugin>("KotakNotificationTracker");
      return nativePluginInstance;
    } catch (e) {
      console.warn("KotakNotificationTracker plugin registration failed:", e);
      return null;
    }
  }
  return null;
}

const AUTO_POST_KEY = "atlas-finance-auto-post-v1";
export function autoPostEnabled(): boolean {
  try { return typeof localStorage !== "undefined" && localStorage.getItem(AUTO_POST_KEY) === "true"; } catch { return false; }
}
export function setAutoPostEnabled(enabled: boolean): void { localStorage.setItem(AUTO_POST_KEY, String(enabled)); }

export class NotificationTrackingService {
  private processedFingerprints = new Set<string>();
  private reviewQueue: NotificationReviewItem[] = [];
  private unparsedSms = new Map<string,RawNotificationEvent>();
  private operationQueue: Promise<unknown> = Promise.resolve();
  private listener: { remove: () => void } | null = null;
  private isListening = false;
  private lifecycle = 0;
  private reconciling: Promise<void> | null = null;
  private lastReconciliation = 0;
  private inboxBacklog = false;

  constructor(
    private readonly uow: IUnitOfWork,
    private readonly transactionService: TransactionService,
    private readonly categorizationService: CategorizationService,
    private readonly nativePluginOverride?: IKotakNativePlugin
  ) {}

  /**
   * Initializes real-time listener and drains pending offline queue
   */
  async initialize(): Promise<void> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    if (!plugin) return;

    // Attach real-time listener once
    if (!this.isListening) {
      const lifecycle = this.lifecycle;
      this.isListening = true;
      try {
        const listener = await plugin.addListener("notificationReceived", () => {
          this.drainPendingNotifications().catch((error) => console.warn("Bank alert import failed", error));
        });
        if (lifecycle !== this.lifecycle) { await listener.remove(); return; }
        this.listener = listener;
      } catch (e) {
        this.isListening = false;
        console.warn("Could not register live notification listener:", e);
      }
    }

    // Drain queued events captured while app was closed
    await this.reconcileMissedSms();
  }

  /** No network required. Coalesce startup/focus/resume and drain after each
   * native batch; never advance the native checkpoint when the queue is full. */
  reconcileMissedSms(force=false):Promise<void>{
    if(this.reconciling)return this.reconciling;
    this.reconciling=(async()=>{
      await this.drainPendingNotifications();
      const plugin=this.nativePluginOverride??getNativePlugin();
      if(!plugin?.reconcileSmsInbox||(!force&&Date.now()-this.lastReconciliation<10000))return;
      const status=await plugin.getTrackingStatus();
      if(!status.enabled||!status.smsGranted)return;
      for(let i=0;i<8;i++){
        const result=await plugin.reconcileSmsInbox();
        await this.drainPendingNotifications();
        if(result.completed){this.inboxBacklog=false;this.lastReconciliation=Date.now();break;}
        this.inboxBacklog=result.more||result.queueFull;
        if(!result.more||result.queueFull)break;
      }
    })().finally(()=>{this.reconciling=null;});
    return this.reconciling;
  }

  /**
   * Drains and processes all pending notifications stored by native service
   */
  async drainPendingNotifications(): Promise<{ processed: number; duplicates: number }> {
    return this.serialize(async () => {
      const plugin = this.nativePluginOverride ?? getNativePlugin();
      if (!plugin) return { processed: 0, duplicates: 0 };
      const pending = await plugin.getPendingNotifications();
      const result = await this.processEvents(pending.notifications || []);
      if (typeof window !== "undefined") window.dispatchEvent(new Event("finance-notifications-updated"));
      return result;
    });
  }

  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.operationQueue.then(operation);
    this.operationQueue = result.catch(() => undefined);
    return result;
  }

  async dispose(): Promise<void> {
    this.lifecycle++;
    const listener = this.listener;
    this.listener = null;
    this.isListening = false;
    await listener?.remove();
  }

  /**
   * Deterministically parses a pasted Kotak SMS or notification alert text,
   * performs duplicate detection, matches accounts, and suggests categories.
   */
  async parseAlertText(text: string): Promise<ParseAlertResult> {
    if (!text || !text.trim()) {
      return {
        success: false,
        error: "Please enter or paste a valid Kotak transaction alert message.",
      };
    }

    const raw: RawNotificationEvent = {
      id: `manual_paste_${Date.now()}`,
      packageName: "com.msf.kbank.mobile",
      sender: "Kotak Bank",
      title: "Kotak Alert",
      text: text.trim(),
      postTime: Date.now(),
      postTimeIso: new Date().toISOString(),
    };

    const parseResult = parseBankAlert(raw);
    if (!parseResult.success || !parseResult.transaction) {
      return {
        success: false,
        error:
          parseResult.rejectedReason ||
          "Could not detect transaction details. Please check the text format and ensure amounts and debit/credit are present.",
      };
    }

    const parsed = parseResult.transaction;
    const isDuplicate = await this.checkExistingLedgerDuplicate(parsed);
    const matchedAccount = await this.matchBankAccount(parsed);

    let suggestedCategory: { categoryId: string; categoryName: string } | null = null;
    try {
      const catResult = await this.categorizationService.suggestCategory({
        description: text.trim(),
        merchant: parsed.merchantOrBeneficiary,
        amountPaise: parsed.amountPaise,
        direction: parsed.direction,
      });
      if (catResult) {
        const allCats = await this.uow.categories.getAll();
        const catObj = allCats.find((c) => c.id === catResult.categoryId);
        suggestedCategory = {
          categoryId: catResult.categoryId,
          categoryName: catObj?.name || "Auto-categorized",
        };
      }
    } catch {
      // Categorization suggestion failure should not abort parsing
    }

    return {
      success: true,
      parsed,
      matchedAccount,
      suggestedCategory,
      isDuplicate,
      duplicateReason: isDuplicate
        ? parsed.referenceNumber
          ? `Transaction with reference "${parsed.referenceNumber}" is already recorded in the ledger.`
          : `A matching transaction with the same amount and merchant already exists on this date.`
        : undefined,
    };
  }

  /**
   * Commits a parsed and user-reviewed transaction into the official ledger
   */
  async confirmParsedTransaction(options: {
    parsed: ParsedNotificationTransaction;
    accountId: string;
    categoryId?: string;
    description?: string;
    sharedSplit?: TransactionSplit;
    sharedRepayment?: RepaymentSelection;
  }): Promise<Transaction> {
    return this.serialize(() => this.recordConfirmedTransaction(options));
  }

  private async recordConfirmedTransaction(options: {
    parsed: ParsedNotificationTransaction;
    accountId: string;
    categoryId?: string;
    description?: string;
    sharedSplit?: TransactionSplit;
    sharedRepayment?: RepaymentSelection;
  }): Promise<Transaction> {
    const { parsed, accountId, categoryId, description } = options;
    if (await this.checkExistingLedgerDuplicate(parsed)) throw new Error("This bank transaction is already recorded.");

    const recorded = await this.transactionService.recordTransaction({
      accountId,
      paymentKind: parsed.paymentKind,
      currency: "INR",
      sharedSplit: options.sharedSplit,
      sharedRepayment: options.sharedRepayment,
      amountPaise: parsed.amountPaise,
      direction: parsed.direction,
      description: description?.trim() || parsed.merchantOrBeneficiary,
      merchant: parsed.merchantOrBeneficiary,
      categoryId,
      source: "manual",
      externalId: this.eventExternalId(parsed),
      occurredAt: parsed.occurredAt,
      status: "posted",
      reviewRequired: options.sharedRepayment ? false : parsed.isAmbiguous,
      notes: `[Kotak Smart Assistant] ${
        parsed.referenceNumber ? `Ref: ${parsed.referenceNumber}` : ""
      }`,
    });

    this.processedFingerprints.add(parsed.normalizedFingerprint);
    return recorded;
  }

  /**
   * Processes a batch of raw notification events with deduplication and ledger recording
   */
  async processRawEvents(
    events: RawNotificationEvent[]
  ): Promise<{ processed: number; duplicates: number }> {
    return this.serialize(() => this.processEvents(events));
  }

  private async processEvents(events: RawNotificationEvent[]): Promise<{ processed: number; duplicates: number }> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    const ackIds: string[] = [];
    let processedCount = 0;
    let duplicateCount = 0;

    for (const raw of events) {
      const parseResult = parseBankAlert(raw);

      if (!parseResult.success || !parseResult.transaction) {
        // Explicit non-transactions and pre-start history may be discarded. A new
        // Kotak format that passed native filtering stays queued for local review.
        const reason=parseResult.rejectedReason||"";
        if(raw.packageName==="atlas.finance.sms" && !/^(Rejected:|Transaction predates automatic capture|Only Kotak bank SMS)/.test(reason)){
          this.unparsedSms.set(raw.id,raw);
          continue;
        }
        this.unparsedSms.delete(raw.id);
        ackIds.push(raw.id);
        continue;
      }

      this.unparsedSms.delete(raw.id);
      const parsed = parseResult.transaction;
      const fp = parsed.normalizedFingerprint;

      // 1. Triple-Source Deduplication Check
      // Check in-memory processed set
      if (this.processedFingerprints.has(fp)) {
        duplicateCount++;
        if (plugin) await plugin.recordDuplicateIgnored();
        ackIds.push(raw.id);
        continue;
      }

      // Check existing ledger records by externalId or fingerprint
      const isDuplicate = await this.checkExistingLedgerDuplicate(parsed);
      if (isDuplicate) {
        this.processedFingerprints.add(fp);
        duplicateCount++;
        if (plugin) await plugin.recordDuplicateIgnored();
        ackIds.push(raw.id);
        continue;
      }

      const staged = this.reviewQueue.find((item) => item.status === "pending" && item.parsedTransaction.normalizedFingerprint === fp);
      if (staged) {
        if (staged.rawEventId !== raw.id) { duplicateCount++; ackIds.push(raw.id); }
        continue;
      }

      const matchedAccount = await this.matchBankAccount(parsed);
      let categoryId: ID | undefined;
      let ruleConfidence = 0;
      let explanation = "No merchant rule matched. Please check the category.";
      try {
        const suggestion = await this.categorizationService.suggestCategory({
          description: raw.text, merchant: parsed.merchantOrBeneficiary,
          amountPaise: parsed.amountPaise, direction: parsed.direction,
        });
        if (suggestion) { categoryId = suggestion.categoryId; ruleConfidence = suggestion.ruleMatched ? suggestion.confidence : 0; explanation = suggestion.ruleMatched ? `Rule matched: ${suggestion.ruleMatched}` : "Local merchant suggestion; verify before approving."; }
      } catch { /* Review remains available when categorisation fails. */ }
      // Explicitly opted-in, reference-backed purchases with an exact account mask and a confident local rule.
      // Transfers, repayments, refunds, salary and unknown categories stay in review to avoid false accounting.
      const matchedMask = matchedAccount?.metadata?.accountNumberLast4;
      if (autoPostEnabled() && raw.packageName === "atlas.finance.sms" && !parsed.bank && matchedAccount && categoryId &&
          parsed.direction === "outflow" && parsed.paymentKind === "purchase" && !parsed.isAmbiguous &&
          parsed.referenceNumber && parsed.accountMask && matchedMask === parsed.accountMask && ruleConfidence >= 0.9 &&
          !["cat_other_expense", "cat_other_income"].includes(categoryId)) {
        try {
          await this.transactionService.recordTransaction({ accountId: matchedAccount.id, currency: "INR", paymentKind: "purchase", amountPaise: parsed.amountPaise,
            direction: parsed.direction, description: parsed.merchantOrBeneficiary, merchant: parsed.merchantOrBeneficiary, categoryId,
            source: "notification", externalId: `${parsed.bank ?? "kotak"}_notif_${parsed.referenceNumber}`, occurredAt: parsed.occurredAt,
            status: "posted", reviewRequired: false, notes: "[Direct SMS — automatic local rule]"+(parsed.dateOnly?" (SMS date; time unknown)":"") });
          this.processedFingerprints.add(fp); ackIds.push(raw.id); processedCount++;
          continue;
        } catch { /* Ledger failure leaves the durable SMS pending for review. */ }
      }
      if (!categoryId) categoryId = parsed.direction === "outflow" ? "cat_other_expense" : "cat_other_income";
      this.stageInReviewQueue(parsed,
        !matchedAccount ? "Choose the account, check the category, then approve." : "Check the suggested category before approving.",
        matchedAccount ? [matchedAccount.id] : [], categoryId, explanation);
      // Every SMS requires approval. Keep its durable native event until that decision.
      processedCount++;

    }

    // Acknowledge processed notifications from native queue
    if (plugin && ackIds.length > 0) {
      try {
        await plugin.acknowledgeNotifications({ ids: ackIds });
      } catch (e) {
        console.warn("Failed to acknowledge native notification IDs:", e);
      }
    }

    return { processed: processedCount, duplicates: duplicateCount };
  }

  /**
   * Matches candidate Kotak accounts in user's ledger
   */
  private async matchBankAccount(parsed: ParsedNotificationTransaction): Promise<FinanceAccount | null> {
    if (!parsed.bank || parsed.bank === "kotak") return this.matchKotakAccount(parsed.accountMask);
    if (!parsed.accountMask) return null;
    const accounts = await this.uow.accounts.getAll("active");
    const bankNames: Record<string,RegExp> = {hdfc:/\bhdfc\b/i,sbi:/\bsbi\b|state bank of india/i,icici:/\bicici\b/i,axis:/\baxis\b/i};
    const bank = bankNames[parsed.bank]; if (!bank) return null;
    const matches=accounts.filter(a=>(a.accountType==="bank"||a.accountType==="savings") && bank.test(`${a.name} ${a.metadata?.institutionName ?? ""}`) && a.metadata?.accountNumberLast4 === parsed.accountMask);
    return matches.length===1?matches[0]:null;
  }

  async matchKotakAccount(accountMask?: string): Promise<FinanceAccount | null> {
    const allAccounts = await this.uow.accounts.getAll("active");
    const bankAccounts = allAccounts.filter((a) =>
      (a.accountType === "bank" || a.accountType === "savings") &&
      (!a.metadata?.institutionName || a.metadata.institutionName.toLowerCase().includes("kotak"))
    );

    if (bankAccounts.length === 0) return null;

    // 1. Try matching by mask if account number / mask is known
    if (accountMask) {
      const matches = bankAccounts.filter((a) => {
        const metaMask = (a.metadata as Record<string, unknown> | undefined)?.accountNumberLast4 || 
                         (a.metadata as Record<string, unknown> | undefined)?.accountNumberMask;
        const nameHasMask = a.name.includes(accountMask);
        return (typeof metaMask === "string" && metaMask.endsWith(accountMask)) || nameHasMask;
      });
      // An explicit but unknown mask must never fall back to a different account.
      return matches.length === 1 ? matches[0] : null;
    }

    // 2. Try matching by name containing "Kotak" or institution "Kotak"
    const kotakAccounts = bankAccounts.filter((a) => {
      const nameMatch = a.name.toLowerCase().includes("kotak");
      const instMatch = a.metadata?.institutionName?.toLowerCase().includes("kotak");
      return nameMatch || instMatch;
    });

    if (kotakAccounts.length === 1) {
      return kotakAccounts[0];
    }

    // If multiple Kotak accounts exist and mask couldn't distinguish, return null to prompt review
    return null;
  }

  /**
   * Checks whether the transaction was already recorded in the ledger
   */
  private eventExternalId(parsed:ParsedNotificationTransaction):string|undefined{
    if(parsed.referenceNumber)return `${parsed.bank??"kotak"}_notif_${parsed.referenceNumber}`;
    if(parsed.sourcePackage==="atlas.finance.sms")return `kotak_sms_${parsed.rawEventId}`;
    return undefined;
  }

  private async checkExistingLedgerDuplicate(parsed: ParsedNotificationTransaction): Promise<boolean> {
    // 1. Check by external reference ID
    const externalId=this.eventExternalId(parsed);
    if (externalId && await this.uow.transactions.getByExternalId(externalId)) return true;
    // A direct SMS has a stable message identity. Same amount/payee/day isn't
    // proof of duplication; preserve distinct payments for approval.
    if(parsed.sourcePackage==="atlas.finance.sms")return false;

    // 2. Check same-day matching amount & merchant
    const dayPrefix = parsed.occurredAt.split("T")[0];
    const sameDayTxns = await this.uow.transactions.query({
      startDate: `${dayPrefix}T00:00:00.000Z`,
      endDate: `${dayPrefix}T23:59:59.999Z`,
      direction: parsed.direction,
      minAmountPaise: parsed.amountPaise,
      maxAmountPaise: parsed.amountPaise,
    });

    const target = await this.matchBankAccount(parsed);
    for (const txn of sameDayTxns) {
      if (target && txn.accountId !== target.id) continue;
      if (parsed.bank && !target) continue;
      // Distinct bank references identify separate payments even for the same amount/payee.
      if (parsed.referenceNumber && txn.externalId?.includes("_notif_") && txn.externalId !== `${parsed.bank ?? "kotak"}_notif_${parsed.referenceNumber}`) continue;
      if (
        txn.merchant?.toLowerCase() === parsed.merchantOrBeneficiary.toLowerCase() ||
        txn.description.toLowerCase().includes(parsed.merchantOrBeneficiary.toLowerCase())
      ) {
        return true;
      }
    }

    return false;
  }

  private stageInReviewQueue(parsed: ParsedNotificationTransaction, reason: string, candidateAccountIds: ID[] = [], suggestedCategoryId?: ID, categoryExplanation?: string): void {
    if (this.reviewQueue.some((item) => item.status === "pending" && item.parsedTransaction.normalizedFingerprint === parsed.normalizedFingerprint)) return;
    const item: NotificationReviewItem = {
      id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      rawEventId: parsed.rawEventId,
      parsedTransaction: parsed,
      candidateAccountIds,
      suggestedCategoryId,
      categoryExplanation,
      reason,
      createdAt: new Date().toISOString(),
      status: "pending",
    };
    this.reviewQueue.push(item);
  }

  /**
   * Returns current tracking status across Android settings and review items
   */
  async getStatus(): Promise<NotificationTrackingStatus> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    const isNativeAndroid = Boolean(plugin && Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android");

    if (plugin) {
      try {
        const nativeStatus = await plugin.getTrackingStatus();
        return {
          enabled: nativeStatus.enabled,
          permissionGranted: nativeStatus.permissionGranted,
          notificationPermissionGranted: nativeStatus.notificationPermissionGranted,
          smsAvailable: nativeStatus.smsAvailable,
          smsGranted: nativeStatus.smsGranted,
          captureStart: nativeStatus.captureStart,
          lastInboxCheck: nativeStatus.lastInboxCheck,
          isNativeAndroid,
          lastEventTime: nativeStatus.lastEventTime,
          lastTransactionTime: nativeStatus.lastTransactionTime,
          lastError: nativeStatus.lastError,
          eventsReceivedCount: nativeStatus.eventsReceivedCount,
          duplicatesIgnoredCount: nativeStatus.duplicatesIgnoredCount,
          pendingCount: nativeStatus.pendingCount,
          pendingReviewCount: this.reviewQueue.filter((i) => i.status === "pending").length,
        };
      } catch (err: unknown) {
        console.warn("Failed to fetch native tracking status:", err);
      }
    }

    // Fallback status for web / non-Android environment
    return {
      enabled: false,
      permissionGranted: false,
      isNativeAndroid,
      lastEventTime: null,
      lastTransactionTime: null,
      lastError: isNativeAndroid ? null : "Notification tracking requires a native Android device installation.",
      eventsReceivedCount: 0,
      duplicatesIgnoredCount: 0,
      pendingCount: 0,
      pendingReviewCount: this.reviewQueue.filter((i) => i.status === "pending").length,
    };
  }

  /**
   * Toggles tracking enabled status in native Android preferences
   */
  async setTrackingEnabled(enabled: boolean): Promise<boolean> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    if (!plugin) return false;
    const res = await plugin.setTrackingEnabled({ enabled });
    if(res.enabled)await this.reconcileMissedSms(true).catch(()=>{});
    return res.enabled;
  }

  /**
   * Opens Android Notification Access system settings
   */
  async requestNotificationAccess(): Promise<void> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    if (!plugin) return;
    await plugin.requestNotificationAccess();
  }

  async requestSmsAccess(): Promise<boolean> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    const granted=(await plugin?.requestSmsAccess?.())?.granted??false;
    if(granted)await this.reconcileMissedSms(true).catch(()=>{});
    return granted;
  }

  async importSmsHistory(days: number): Promise<{ imported: number; queueFull: boolean }> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    if (!plugin?.importSmsHistory) throw new Error("SMS history requires the standalone Android app.");
    const result = await plugin.importSmsHistory({ days });
    await this.drainPendingNotifications();
    return result;
  }

  async requestReviewNotifications(): Promise<boolean> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    try { return (await plugin?.requestReviewNotifications?.())?.granted || false; }
    catch { return false; }
  }

  /**
   * Returns pending items in review queue
   */
  getUnparsedSms():RawNotificationEvent[]{return Array.from(this.unparsedSms.values());}
  async dismissUnparsedSms(id:string):Promise<void>{
    return this.serialize(async()=>{
      const plugin=this.nativePluginOverride??getNativePlugin();
      if(!this.unparsedSms.has(id))return;
      await plugin?.acknowledgeNotifications({ids:[id]});
      this.unparsedSms.delete(id);this.announceUpdate();
    });
  }
  getReviewQueue(): NotificationReviewItem[] {
    return this.reviewQueue.filter((i) => i.status === "pending");
  }

  /**
   * Resolves a review queue item by assigning an account and category
   */
  async resolveReviewItem(
    itemId: string,
    accountId: ID,
    categoryId?: ID,
    sharedSplit?: TransactionSplit,
    sharedRepayment?: RepaymentSelection,
    rememberMerchant = false
  ): Promise<void> {
    await this.serialize(() => this.recordReviewedItem(itemId, accountId, categoryId, sharedSplit, sharedRepayment, rememberMerchant));
    if(this.inboxBacklog)void this.reconcileMissedSms(true).catch(()=>{});
  }

  private async recordReviewedItem(itemId: string, accountId: ID, categoryId?: ID, sharedSplit?: TransactionSplit, sharedRepayment?: RepaymentSelection, rememberMerchant = false): Promise<void> {
    const item = this.reviewQueue.find((i) => i.id === itemId);
    if (!item || item.status !== "pending") return;

    if (await this.checkExistingLedgerDuplicate(item.parsedTransaction)) {
      if (sharedRepayment) {
        const ref = item.parsedTransaction.referenceNumber; const existing = ref ? await this.uow.transactions.getByExternalId(`${item.parsedTransaction.bank ?? "kotak"}_notif_${ref}`) : null;
        if (!existing?.sharedRepayment || existing.sharedRepayment.groupId !== sharedRepayment.groupId || existing.sharedRepayment.memberId !== sharedRepayment.memberId) throw new Error("This incoming payment is already recorded. Edit it in Atlas Finance to match its repayment.");
      }
      if (sharedSplit) {
        const reference = item.parsedTransaction.referenceNumber;
        const existing = reference ? await this.uow.transactions.getByExternalId(`${item.parsedTransaction.bank ?? "kotak"}_notif_${reference}`) : null;
        if (!existing?.sharedSplit || JSON.stringify(existing.sharedSplit) !== JSON.stringify(sharedSplit)) throw new Error("This payment is already recorded. Open it in Atlas Finance to add or change its split; no duplicate payment was created.");
      }
      item.status = "approved";
      await this.acknowledgeFingerprint(item);
      this.announceUpdate();
      return;
    }
    const approvedCategory = categoryId || item.suggestedCategoryId;
    if (!approvedCategory && !sharedRepayment) throw new Error("Select a category before approval.");
    const recorded = await this.transactionService.recordTransaction({
      accountId,
      paymentKind: item.parsedTransaction.paymentKind,
      currency: "INR",
      sharedSplit,
      sharedRepayment,
      amountPaise: item.parsedTransaction.amountPaise,
      direction: item.parsedTransaction.direction,
      description: item.parsedTransaction.merchantOrBeneficiary,
      merchant: item.parsedTransaction.merchantOrBeneficiary,
      categoryId: approvedCategory,
      source: "notification",
      externalId: this.eventExternalId(item.parsedTransaction),
      occurredAt: item.parsedTransaction.occurredAt,
      status: "posted",
      reviewRequired: false,
      notes: `[Auto-tracked from ${item.parsedTransaction.sourceType.toUpperCase()} - User Approved]`+(item.parsedTransaction.dateOnly?" (SMS date; time unknown)":""),
    });

    if (rememberMerchant && approvedCategory && !sharedRepayment && item.parsedTransaction.paymentKind === "purchase") {
      try { await this.categorizationService.learnUserCorrection(recorded, approvedCategory); }
      catch { /* A saved ledger entry must never be retried because rule learning failed. */ }
    }
    item.status = "approved";
    this.processedFingerprints.add(item.parsedTransaction.normalizedFingerprint);
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    await plugin?.recordTransactionProcessed({ timestamp: new Date().toISOString() });
    await this.acknowledgeFingerprint(item);
    this.announceUpdate();
  }

  /**
   * Dismisses a review queue item without recording in ledger
   */
  async dismissReviewItem(itemId: string): Promise<void> {
    await this.serialize(() => this.dismissItem(itemId));
    if(this.inboxBacklog)void this.reconcileMissedSms(true).catch(()=>{});
  }

  private async dismissItem(itemId: string): Promise<void> {
    const item = this.reviewQueue.find((i) => i.id === itemId);
    if (item?.status === "pending") {
      item.status = "dismissed";
      this.processedFingerprints.add(item.parsedTransaction.normalizedFingerprint);
      await this.acknowledgeFingerprint(item);
      this.announceUpdate();
    }
  }

  private async acknowledgeFingerprint(item: NotificationReviewItem): Promise<void> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    if (!plugin) return;
    const pending = await plugin.getPendingNotifications();
    const ids = pending.notifications.filter((event) => {
      const result = parseBankAlert(event);
      return result.transaction?.normalizedFingerprint === item.parsedTransaction.normalizedFingerprint;
    }).map((event) => event.id);
    await plugin.acknowledgeNotifications({ ids: ids.length ? ids : [item.rawEventId] });
  }

  private announceUpdate(): void {
    if (typeof window !== "undefined") window.dispatchEvent(new Event("finance-notifications-updated"));
  }

  /**
   * Clears tracking metadata and resets queue
   */
  async clearTrackingData(): Promise<void> {
    const plugin = this.nativePluginOverride ?? getNativePlugin();
    if (plugin) {
      await plugin.clearTrackingData();
    }
    this.processedFingerprints.clear();
    this.reviewQueue = [];
    this.unparsedSms.clear();
  }
}
