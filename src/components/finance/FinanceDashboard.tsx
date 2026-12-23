"use client";
import dynamic from "next/dynamic";
import { FinanceReadCache } from "@/lib/finance/application/readCache";
import { FinanceRefreshQueue } from "@/lib/finance/application/refreshQueue";
import { loadDashboardSnapshot } from "@/lib/finance/application/dashboardSnapshot";
import TripFinancePanel from "./trips/TripFinancePanel";
import PeriodInsightCard from "./PeriodInsightCard";

import { currentFinanceWeek, localFinanceDateKey } from "@/lib/finance/calendar";
import MerchantImage from "@/components/finance/MerchantImage";
import FinanceThemePicker, { FinanceTheme, THEME_STORAGE_KEY, isFinanceTheme } from "@/components/finance/FinanceThemePicker";
import AnimatedMoney from "@/components/finance/AnimatedMoney";
import { usePendingFinanceCount } from "@/lib/finance/usePendingFinanceCount";
import { syncFinanceWidget } from "@/lib/finance/financeWidgetSync";
import FinanceSelect from "@/components/finance/FinanceSelect";

import "@/app/secret/finance/finance.css";
import "@/app/secret/finance/finance-refinements.css";
import { App } from "@capacitor/app";
import React, { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ShieldCheck,
  Wallet,
  Plus,
  Search,
  ArrowRightLeft,
  ArrowDownRight,
  ArrowUpRight,
  Landmark,
  CreditCard,
  Tag,
  Target,
  PiggyBank,
  History,
  AlertTriangle,
  ChevronRight,
  Edit3,
  FileUp,
  Sparkles,
  Repeat,
  Cloud,
  BellRing,
  LayoutDashboard,
  Eye,
  EyeOff,
  MessageSquare,
} from "lucide-react";
import {
  IndexedDBUnitOfWork,
  AccountService,
  TransactionService,
  BalanceService,
  BudgetService,
  SavingsGoalService,
  CategorizationService,
  RecurringService,
  ImportService,
  SyncOutboxService,
  UnconfiguredCloudSyncAdapter,
  NotificationTrackingService,
  FinanceAccount,
  Transaction,
  FinanceCategory,
  formatPaise,
  addPaise,
  subtractPaise,

  CashFlowTimelinePoint,
  CategoryBudgetStatus,
  GoalProgressView,
  SavingsPocket,
  isIndexedDBAvailable,
} from "@/lib/finance";

import type { PocketModalMode } from "@/components/finance/SavingsPocketModal";
const AccountModal = dynamic(() => import("@/components/finance/AccountModal"));
const TransactionModal = dynamic(() => import("@/components/finance/TransactionModal"));
const TransferModal = dynamic(() => import("@/components/finance/TransferModal"));
const TransactionDetailModal = dynamic(() => import("@/components/finance/TransactionDetailModal"));
const BudgetModal = dynamic(() => import("@/components/finance/BudgetModal"));
const SavingsGoalModal = dynamic(() => import("@/components/finance/SavingsGoalModal"));
const SavingsPocketModal = dynamic(() => import("@/components/finance/SavingsPocketModal"));
const PocketHistoryModal = dynamic(() => import("@/components/finance/PocketHistoryModal"));
const CategorizationReviewModal = dynamic(() => import("@/components/finance/CategorizationReviewModal"));
const RecurringPaymentsModal = dynamic(() => import("@/components/finance/RecurringPaymentsModal"));
const LoanPlannerModal = dynamic(() => import("@/components/finance/LoanPlannerModal"));
const MoneyQuestionsModal = dynamic(() => import("@/components/finance/MoneyQuestionsModal"));
const StatementImportModal = dynamic(() => import("@/components/finance/StatementImportModal"));
const BankIntegrationModal = dynamic(() => import("@/components/finance/BankIntegrationModal"));
const SyncSettingsModal = dynamic(() => import("@/components/finance/SyncSettingsModal"));
const KotakTrackingModal = dynamic(() => import("@/components/finance/KotakTrackingModal"));
import CashFlowChart from "@/components/finance/CashFlowChart";
import CategorySpendingChart from "@/components/finance/CategorySpendingChart";

type DashboardTab = "OVERVIEW" | "TRANSACTIONS" | "BUDGETS" | "GOALS" | "ACCOUNTS";
type PeriodPreset = "THIS_WEEK" | "LAST_6_MONTHS" | "THIS_MONTH" | "LAST_MONTH" | "LAST_3_MONTHS" | "THIS_YEAR" | "ALL_TIME";

const financeLocation = (listener: () => void) => {window.addEventListener("popstate",listener);return ()=>window.removeEventListener("popstate",listener);};

export default function FinanceDashboardPage() {
  const [theme, setTheme] = useState<FinanceTheme>(() => {
    try { const saved = localStorage.getItem(THEME_STORAGE_KEY); return isFinanceTheme(saved) ? saved : "ocean"; } catch { return "ocean"; }
  });
  useEffect(() => {
    document.documentElement.dataset.financeTheme = theme;
    window.dispatchEvent(new CustomEvent("atlas-finance-theme-changed",{detail:theme}));
    try { localStorage.setItem(THEME_STORAGE_KEY, theme); } catch { /* Theme still works when storage is unavailable. */ }
    return () => { delete document.documentElement.dataset.financeTheme; };
  }, [theme]);
  const [hideBalances,setHideBalances]=useState(()=>{try{return localStorage.getItem("atlas-finance-hide-balances")==="true";}catch{return false;}});
  const [haptics,setHaptics]=useState(()=>{try{return localStorage.getItem("atlas-finance-haptic-taps")==="true";}catch{return false;}});
  const toggleBalances=()=>{const next=!hideBalances;setHideBalances(next);try{localStorage.setItem("atlas-finance-hide-balances",String(next));}catch{}};
  const setHapticTaps=(value:boolean)=>{setHaptics(value);try{localStorage.setItem("atlas-finance-haptic-taps",String(value));}catch{}};
  const tapFeedback=()=>{if(haptics&&process.env.NEXT_PUBLIC_FINANCE_ONLY==="true"&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){try{navigator.vibrate?.(10);}catch{}}};
  const balanceText=(value:number,currency="INR")=>hideBalances?"••••":formatPaise(value,{currency});
  const realPendingCount = usePendingFinanceCount();
  const searchLocation=useSyncExternalStore(financeLocation,()=>window.location.search,()=>"");
  const routeOptions=new URLSearchParams(searchLocation);
  const requestedTab=routeOptions.get("section")?.toUpperCase();
  const [chosenTab,setActiveTab]=useState<DashboardTab|null>(null);
  const activeTab:DashboardTab=chosenTab || (["OVERVIEW","TRANSACTIONS","BUDGETS","GOALS","ACCOUNTS"].includes(requestedTab||"")?requestedTab as DashboardTab:"OVERVIEW");
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("THIS_WEEK");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError,setLoadError] = useState("");
  const [spendablePaise,setSpendablePaise] = useState(0);
  const [pendingIncomingPaise,setPendingIncomingPaise] = useState(0);
  const [hasLoaded,setHasLoaded] = useState(false);
  const [activityWindow,setActivityWindow] = useState({signature:"",limit:60});
  const [txnDirectionFilter,setTxnDirectionFilter] = useState("ALL");

  // Core Data
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categoryHistory, setCategoryHistory] = useState<Transaction[]>([]);
  const [categoryDrilldown, setCategoryDrilldown] = useState<{start:string;end:string;label:string}|null>(null);
  const [categories, setCategories] = useState<FinanceCategory[]>([]);
  const [budgets, setBudgets] = useState<CategoryBudgetStatus[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<GoalProgressView[]>([]);

  // Overview Metrics
  const [netWorthPaise, setNetWorthPaise] = useState(0);
  const [totalAssetsPaise, setTotalAssetsPaise] = useState(0);
  const [totalLiabilitiesPaise, setTotalLiabilitiesPaise] = useState(0);
  const [periodIncomePaise, setPeriodIncomePaise] = useState(0);
  const [periodExpensePaise, setPeriodExpensePaise] = useState(0);
  const [periodNetCashFlowPaise, setPeriodNetCashFlowPaise] = useState(0);
  const [timelinePoints, setTimelinePoints] = useState<CashFlowTimelinePoint[]>([]);

  // Modals state
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinanceAccount | null>(null);

  const [entryDirection,setEntryDirection] = useState<"inflow"|"outflow">("outflow");
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [selectedTxnForDetail, setSelectedTxnForDetail] = useState<Transaction | null>(null);

  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [editingBudgetId, setEditingBudgetId] = useState<string | undefined>();

  const [isSavingsGoalModalOpen, setIsSavingsGoalModalOpen] = useState(false);
  const [editingGoal] = useState<GoalProgressView | null>(null);
  const [savingsGoalMode] = useState<"create_or_edit" | "contribute">("create_or_edit");

  // Savings Pockets State
  const [isPocketModalOpen, setIsPocketModalOpen] = useState(false);
  const [editingPocket, setEditingPocket] = useState<SavingsPocket | null>(null);
  const [pocketModalMode, setPocketModalMode] = useState<PocketModalMode>("create");
  const [historyPocket, setHistoryPocket] = useState<SavingsPocket | null>(null);

  // Phase 3 Modal & Engine State
  const [isCategorizationModalOpen, setIsCategorizationModalOpen] = useState(false);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isMoneyQuestionsOpen,setIsMoneyQuestionsOpen]=useState(false);
  const [isLoanPlannerOpen,setIsLoanPlannerOpen]=useState(false);
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [uncategorizedCount, setUncategorizedCount] = useState(0);
  const [detectedRecurringCount, setDetectedRecurringCount] = useState(0);

  // Phase 4 Modal & Forecast State
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [pendingOutboxCount, setPendingOutboxCount] = useState(0);

  // Kotak 811 Native Notification Tracking State
  const [chosenReviewOpen, setIsKotakModalOpen] = useState<boolean|undefined>(undefined);
  const isKotakModalOpen=chosenReviewOpen ?? routeOptions.get("review")==="1";
  const [kotakTrackingActive, setKotakTrackingActive] = useState(false);
  const [trackingSetupNeeded,setTrackingSetupNeeded]=useState(false);
  const [initialKotakTab,setInitialKotakTab]=useState<"REVIEW"|"AUTOMATIC">("REVIEW");
  const openKotak=(tab:"REVIEW"|"AUTOMATIC"="REVIEW")=>{setInitialKotakTab(tab);setIsKotakModalOpen(true);};
  const [dismissedCapture,setDismissedCapture]=useState(()=>{try{return localStorage.getItem("atlas-finance-capture-dismissed")==="true";}catch{return false;}});
  const dismissCapture=()=>{setDismissedCapture(true);try{localStorage.setItem("atlas-finance-capture-dismissed","true");}catch{}};

  // Transactions Filter State
  const [txnSearchQuery, setTxnSearchQuery] = useState("");
  const [txnAccountFilter, setTxnAccountFilter] = useState("ALL");
  const [txnCategoryFilter, setTxnCategoryFilter] = useState("ALL");
  const [txnStatusFilter, setTxnStatusFilter] = useState("ALL");
  const [txnSortOrder, setTxnSortOrder] = useState<"date_desc" | "date_asc" | "amount_desc" | "amount_asc">("date_desc");

  const pendingFinanceCount = realPendingCount;
  const widgetSnapshot = React.useRef<Parameters<typeof syncFinanceWidget>[0] | null>(null);
  useEffect(() => { if (widgetSnapshot.current) syncFinanceWidget({...widgetSnapshot.current,pendingCount:pendingFinanceCount}); }, [pendingFinanceCount]);

  // Instances
  const snapshotCache = React.useRef(new FinanceReadCache<Awaited<ReturnType<typeof loadDashboardSnapshot>>>());
  const uow = useMemo(() => new IndexedDBUnitOfWork(), []);
  const accountService = useMemo(() => new AccountService(uow), [uow]);
  const transactionService = useMemo(() => new TransactionService(uow), [uow]);
  const handledInsight=React.useRef("");
  useEffect(()=>{
    const id=new URLSearchParams(searchLocation).get("insight")||"";
    if(!id){handledInsight.current="";return;}
    if(!hasLoaded||!/^([A-Za-z0-9_-]{1,100})$/.test(id)||handledInsight.current===id)return;
    let active=true;
    void uow.transactions.getById(id).then(row=>{if(active&&row){handledInsight.current=id;setSelectedTxnForDetail(row);}}).catch(()=>{});
    return()=>{active=false;};
  },[searchLocation,hasLoaded,uow]);

  const budgetService = useMemo(() => new BudgetService(uow), [uow]);
  const savingsGoalService = useMemo(() => new SavingsGoalService(uow), [uow]);
  const categorizationService = useMemo(() => new CategorizationService(uow), [uow]);
  const recurringService = useMemo(() => new RecurringService(uow), [uow]);
  const importService = useMemo(() => new ImportService(uow, transactionService), [uow, transactionService]);
  const cloudSyncAdapter = useMemo(() => new UnconfiguredCloudSyncAdapter(), []);
  const syncOutboxService = useMemo(() => new SyncOutboxService(uow, cloudSyncAdapter), [uow, cloudSyncAdapter]);
  const notificationTrackingService = useMemo(
    () => new NotificationTrackingService(uow, transactionService, categorizationService),
    [uow, transactionService, categorizationService]
  );


  // Compute date boundaries based on period preset
  const calendarToday = localFinanceDateKey(new Date());
  const oldestTransaction = transactions.at(-1)?.occurredAt || `${calendarToday}T00:00:00`;
  const { startDate, endDate, periodLabel } = useMemo(() => {
    const now = new Date(`${calendarToday}T12:00:00`);
    let start: Date;
    let end: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    let label = "This Month";

    if (periodPreset === "THIS_WEEK") {
      const week = currentFinanceWeek(now);
      start = week.start;
      end = week.todayEnd;
      label = "Current week";
    } else if (periodPreset === "LAST_6_MONTHS") {
      start = new Date(now.getFullYear(),now.getMonth()-5,1);
      label = "Last 6 months";
    } else if (periodPreset === "THIS_MONTH") {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      label = start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    } else if (periodPreset === "LAST_MONTH") {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      label = start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    } else if (periodPreset === "LAST_3_MONTHS") {
      start = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0);
      label = "Last 3 Months";
    } else if (periodPreset === "THIS_YEAR") {
      start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      label = `${now.getFullYear()} Year to Date`;
    } else {
      // ALL_TIME
      start = new Date(oldestTransaction);
      start.setHours(0,0,0,0);
      label = "All Time";
    }

    return {
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      periodLabel: label,
    };
  }, [periodPreset, calendarToday, oldestTransaction]);

  const refreshRequest = React.useRef(0);
  const refreshQueue = React.useRef(new FinanceRefreshQueue());
  const invalidateLoads=useCallback(()=>{refreshRequest.current++;},[]);

  // Main Data Refresh Callback
  const latestLoader = React.useRef<((id: number) => Promise<void>) | null>(null);
  const loadData = async (requestId: number) => {
    const isCurrent = () => requestId === refreshRequest.current;
    if (!isCurrent()) return;
    setIsLoading(true);
    try {
      if (!isIndexedDBAvailable()) {
        if (isCurrent()) {setIsLoading(false);setLoadError("Device storage is unavailable. Open Atlas in a browser with local storage enabled.");}
        return;
      }

      const snapshot = await snapshotCache.current.get(() => loadDashboardSnapshot(uow));
      const read = snapshot.read;
      const reportBalances = new BalanceService(read);
      const reportBudgets = new BudgetService(read);
      const reportGoals = new SavingsGoalService(read);

      // Ensure system categories exist
      let allCats = snapshot.categories;
      if (allCats.length === 0) {
        await uow.categories.seedDefaults();
        allCats = await uow.categories.getAll();
        snapshot.categories.splice(0,snapshot.categories.length,...allCats);
      }
      if (isCurrent()) setCategories(allCats);

      // Fetch accounts and net worth
      const allAccounts = snapshot.accounts;
      if (isCurrent()) setAccounts(allAccounts);

      const nw = await reportBalances.getNetWorth();
      if (isCurrent()) {
        setNetWorthPaise(nw.netWorthPaise);
        widgetSnapshot.current = {
          balance: formatPaise(nw.netWorthPaise),
          account: allAccounts.length === 1 ? allAccounts[0].name : "Total Net Worth",
          subtext: allAccounts.length === 1 ? "1 active account" : `${allAccounts.length} active accounts`,
          pendingCount: pendingFinanceCount,
        };
        syncFinanceWidget(widgetSnapshot.current);
      }
      if (isCurrent()) setTotalAssetsPaise(nw.totalAssetsPaise);
      if (isCurrent()) setTotalLiabilitiesPaise(nw.totalLiabilitiesPaise);

      // Fetch period-dependent cash flow and reports
      const flow = await reportBalances.getCashFlow(startDate, endDate);
      if (isCurrent()) setPeriodIncomePaise(flow.totalIncomePaise);
      if (isCurrent()) setPeriodExpensePaise(flow.totalExpensesPaise);
      if (isCurrent()) setPeriodNetCashFlowPaise(flow.netCashFlowPaise);

      const timeline = await reportBalances.getCashFlowTimeline(startDate, endDate);
      if (isCurrent()) setTimelinePoints(timeline);

      const categoryHistoryStart = new Date(new Date().getFullYear()-1,0,1).toISOString();
      const history = await read.transactions.query({startDate:categoryHistoryStart,endDate:new Date().toISOString()});
      if (isCurrent()) setCategoryHistory(history);

      // Budgets
      const budgetReport = await reportBudgets.getCategoryBudgetStatuses(startDate, endDate);
      if (isCurrent()) setBudgets(budgetReport.statuses);

      // Savings Goals
      const goals = await reportGoals.getGoalsWithProgress();
      if (isCurrent()) setSavingsGoals(goals);

      // Transactions
      const allTxns = snapshot.transactions;
      if (isCurrent()) setTransactions(allTxns);

      // Uncategorized review count
      const uncategorized = await new CategorizationService(read).getUncategorizedTransactions();
      if (isCurrent()) setUncategorizedCount(uncategorized.length);

      // Detected subscriptions count
      const detectedRules = await new RecurringService(read).getRecurringRules("detected");
      if (isCurrent()) setDetectedRecurringCount(detectedRules.length);

      // Outbox status
      if (isCurrent()) setPendingOutboxCount(snapshot.pendingOutboxCount);

      if (isCurrent()) {setSpendablePaise(snapshot.spendablePaise);setPendingIncomingPaise(snapshot.pendingIncomingPaise);setHasLoaded(true);setLoadError("");}
    } catch {
      if (isCurrent()) setLoadError("Could not refresh your finances. Your saved records are unchanged. Try again.");
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  };
  useEffect(() => { latestLoader.current = loadData; });
  const refreshReports = useCallback(() => {
    const id=++refreshRequest.current;
    return refreshQueue.current.request(()=>latestLoader.current?.(id) || Promise.resolve());
  },[]);

  const refreshAll = useCallback(() => { snapshotCache.current.invalidate(); return refreshReports(); }, [refreshReports]);

  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === "visible") {
        notificationTrackingService.reconcileMissedSms().catch(console.warn);
      }
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    const nativeResume = App.addListener("appStateChange", ({ isActive }) => { if (isActive) resume(); });
    (async () => { await notificationTrackingService.initialize(); })().catch(console.warn);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", resume);
      void nativeResume.then((listener) => listener.remove());
      void notificationTrackingService.dispose();
    };
  }, [notificationTrackingService]);

  useEffect(() => {
    const refresh = () => { void refreshAll(); };
    const status = () => { void notificationTrackingService.getStatus().then(value => {setKotakTrackingActive(value.enabled && (value.smsGranted||value.permissionGranted));setTrackingSetupNeeded(value.isNativeAndroid&&!(value.enabled&&(value.smsAvailable?value.smsGranted:value.permissionGranted)));}).catch(() => {}); };
    const visible = () => { if (!document.hidden) { refresh(); status(); } };
    window.addEventListener("finance-notifications-updated", status);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", visible);
    status();
    window.addEventListener("finance-ledger-updated", refresh);
    window.addEventListener("finance-trips-updated", refresh);
    return () => {invalidateLoads();window.removeEventListener("finance-ledger-updated", refresh);window.removeEventListener("finance-notifications-updated", status);document.removeEventListener("visibilitychange", visible);window.removeEventListener("focus", visible);window.removeEventListener("finance-trips-updated", refresh);};
  }, [refreshAll, invalidateLoads, notificationTrackingService]);

  useEffect(() => {
    refreshReports();
  }, [refreshReports, startDate, endDate]);

  // Filtered transactions for the Transactions Tab
  const activitySignature=JSON.stringify([txnSearchQuery,txnAccountFilter,txnCategoryFilter,txnStatusFilter,txnDirectionFilter,txnSortOrder,categoryDrilldown]);
  const activityLimit=activityWindow.signature===activitySignature?activityWindow.limit:60;
  const filteredTransactions = useMemo(() => {
    let result = [...transactions];
    if(categoryDrilldown) result=result.filter(t=>t.currency==="INR"&&!t.transferGroupId&&!categories.some(c=>c.id===t.categoryId&&c.type==="transfer")&&Date.parse(t.occurredAt)>=Date.parse(categoryDrilldown.start)&&Date.parse(t.occurredAt)<=Date.parse(categoryDrilldown.end));

    if (txnSearchQuery.trim()) {
      const q = txnSearchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          (t.merchant && t.merchant.toLowerCase().includes(q)) ||
          (t.notes && t.notes.toLowerCase().includes(q))
      );
    }

    if (txnAccountFilter !== "ALL") {
      result = result.filter((t) => t.accountId === txnAccountFilter);
    }

    if (txnCategoryFilter !== "ALL") {
      result = result.filter((t) => (txnCategoryFilter === "__uncategorized" ? !categories.some(c=>c.id===t.categoryId&&c.type==="expense") : t.categoryId === txnCategoryFilter));
    }

    if (txnStatusFilter !== "ALL") {
      result = result.filter((t) => t.status === txnStatusFilter);
    }

    if (txnDirectionFilter !== "ALL") result=result.filter(t=>txnDirectionFilter==="inflow"?t.direction==="inflow"&&t.paymentKind!=="refund"&&t.paymentKind!=="reimbursement":t.direction==="outflow"||t.paymentKind==="refund"||t.paymentKind==="reimbursement");
    // Sort
    result.sort((a, b) => {
      if (txnSortOrder === "date_desc") return Date.parse(b.occurredAt) - Date.parse(a.occurredAt);
      if (txnSortOrder === "date_asc") return Date.parse(a.occurredAt) - Date.parse(b.occurredAt);
      if (txnSortOrder === "amount_desc") return b.amountPaise - a.amountPaise;
      if (txnSortOrder === "amount_asc") return a.amountPaise - b.amountPaise;
      return 0;
    });

    return result;
  }, [transactions, categoryDrilldown, categories, txnSearchQuery, txnAccountFilter, txnCategoryFilter, txnStatusFilter, txnDirectionFilter, txnSortOrder]);

  const accountPocketSummaries = useMemo(() => {
    const map = new Map<string, {
      recordedBalancePaise: number;
      allocatedPaise: number;
      availableBalancePaise: number;
      shortfallPaise: number;
      activePockets: GoalProgressView[];
    }>();

    const pending=new Map<string,number>();
    for(const t of transactions)if(t.status==="pending"&&t.direction==="outflow")pending.set(t.accountId,addPaise(pending.get(t.accountId)||0,t.amountPaise));
    for (const acc of accounts) {
      const active = savingsGoals.filter(
        (g) => g.linkedAccountId === acc.id && g.status !== "archived" && !g.isLegacyGoal
      );
      const allocated = active.reduce((sum, g) => sum + (g.allocatedPaise || 0), 0);
      const recorded = acc.currentBalancePaise;
      const available = subtractPaise(subtractPaise(recorded, allocated),acc.accountType==="credit"?0:pending.get(acc.id)||0);
      const shortfall = available < 0 ? -available : 0;

      map.set(acc.id, {
        recordedBalancePaise: recorded,
        allocatedPaise: allocated,
        availableBalancePaise: available,
        shortfallPaise: shortfall,
        activePockets: active,
      });
    }
    return map;
  }, [accounts, savingsGoals, transactions]);

  const tabs = [
    { id: "OVERVIEW", label: "Overview", icon: LayoutDashboard },
    { id: "TRANSACTIONS", label: "Activity", icon: ArrowRightLeft },
    { id: "BUDGETS", label: "Budgets", icon: Tag },
    { id: "GOALS", label: "Pockets", icon: PiggyBank },
    { id: "ACCOUNTS", label: "Accounts", icon: Wallet },
  ] as const;
  const newAccount = () => { setEditingAccount(null); setIsAccountModalOpen(true); };
  const newEntry = () => { if(!accounts.some(a=>a.status==="active")){newAccount();return;} setEntryDirection("outflow"); setEditingTransaction(null); setIsTransactionModalOpen(true); };
  const accountView = (all = false) => <div className={all ? "af-account-grid" : "af-account-strip"}>
    {(all ? accounts : accounts.filter(a => a.status === "active").slice(0, 4)).map((account, index) => {
      const summary = accountPocketSummaries.get(account.id);
      const isShortfall = !!summary && summary.shortfallPaise > 0;
      const isAllocated = !!summary && summary.allocatedPaise > 0;
      return (
        <article key={account.id} className={`af-account af-account-${index % 3}`}>
          <div className="af-account-top"><span className="af-account-icon">{account.accountType === "credit" ? <CreditCard size={20} /> : <Landmark size={20} />}</span><span>{account.metadata?.institutionName || "ATLAS"} · {account.accountType}{account.status === "archived" ? " · archived" : ""}</span>
            {all && <button aria-label={`Edit ${account.name}`} onClick={() => { setEditingAccount(account); setIsAccountModalOpen(true); }}><Edit3 size={16} /></button>}
          </div>
          <button className="af-account-open" onClick={() => { setTxnAccountFilter(account.id); setActiveTab("TRANSACTIONS"); }}>
            <strong>{account.name}</strong>
            <span className="af-account-number">{account.metadata?.accountNumberLast4 ? `•••• ${account.metadata.accountNumberLast4}` : account.metadata?.institutionName || "Personal account"}</span>
            <b>{balanceText(summary?.availableBalancePaise ?? account.currentBalancePaise,account.currency)}</b>
            <span className="af-balance-sublabel">{account.accountType==="credit"?"Posted card balance":isAllocated||transactions.some(t=>t.accountId===account.id&&t.status==="pending"&&t.direction==="outflow")?"Available after holds & pockets":"Recorded balance"}</span>
            <div className="af-account-breakdown">
              <div className="af-breakdown-row">
                <span>Recorded balance:</span>
                <strong>{balanceText(account.currentBalancePaise,account.currency)}</strong>
              </div>
              {isAllocated && (
                <div className="af-breakdown-row">
                  <span>Set aside in pockets:</span>
                  <strong>{balanceText(summary.allocatedPaise,account.currency)}</strong>
                </div>
              )}
              {isShortfall && (
                <div className="af-shortfall-alert">
                  <AlertTriangle size={13} />
                  <span>Shortfall: {balanceText(summary.shortfallPaise,account.currency)} (Allocations exceed balance)</span>
                </div>
              )}
            </div>
            <span className="glass-card-bottom"><CreditCard size={20}/></span>
          </button>
          {all && account.status !== "archived" && <button className="af-text-button" onClick={async () => { if (confirm(`Archive ${account.name}? Existing transactions will be kept.`)) { await accountService.archiveAccount(account.id); await refreshAll(); } }}>Archive account</button>}
        </article>
      );
    })}
    {!all && <button className="af-add-account" onClick={newAccount} title="Add a new bank, cash, or credit account"><Plus size={22} /><span>Add account</span></button>}
  </div>;
  const activityView = (items: Transaction[],groupByDate=false) => <div className="af-activity-list">{items.length ? items.map((transaction,index) => {
    const category = categories.find(c => c.id === transaction.categoryId);
    const account = accounts.find(a => a.id === transaction.accountId);
    const previous=items[index-1];
    const newDay=groupByDate&&(!previous||localFinanceDateKey(previous.occurredAt)!==localFinanceDateKey(transaction.occurredAt));
    return <React.Fragment key={transaction.id}>{newDay&&<h4 className="finance-activity-day">{new Date(transaction.occurredAt).toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"short",year:"numeric"})}</h4>}<button className="af-activity-row" onClick={() => setSelectedTxnForDetail(transaction)}>
      <MerchantImage merchant={transaction.merchant || transaction.description} category={category?.name} direction={transaction.direction}/>
      <span className="af-entry-description"><strong>{transaction.description}</strong><small>{transaction.tripAssignment?.tripId && transaction.tripAssignment.mode!=="excluded" ? `Travel & Leisure · ${transaction.tripAssignment.tripTitle}` : category?.name || "Uncategorized"}{transaction.paymentKind==="refund"?" · Refund":""} <span>· {account?.name || "Account"}</span></small></span>
      <span className={`af-entry-value ${transaction.direction === "inflow" ? "is-income" : ""} ${transaction.status === "reversed" ? "is-reversed" : ""}`}><strong>{transaction.direction === "inflow" ? "+" : "−"}{formatPaise(transaction.amountPaise,{currency:transaction.currency})}</strong><small>{new Date(transaction.occurredAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}{transaction.status !== "posted" ? ` · ${transaction.status}` : ""}</small></span>
    </button></React.Fragment>;
  }) : <div className="af-empty"><ArrowRightLeft size={28} /><h3>A fresh start.</h3><p>Your approved transactions will appear here.</p>{accounts.length > 0 && <button className="af-primary" onClick={newEntry}>Record a transaction</button>}</div>}</div>;

  return (
    <div className="atlas-finance af-shell" data-finance-theme={theme} aria-busy={isLoading}>
      <div className="af-workspace">
        <header className={`glass-masthead ${process.env.NEXT_PUBLIC_FINANCE_ONLY === "true" ? "glass-masthead-standalone" : ""}`}>
          {process.env.NEXT_PUBLIC_FINANCE_ONLY !== "true" && <Link href="/secret" className="glass-back" aria-label="Return to Atlas"><ArrowLeft size={20}/></Link>}
          <div className="finance-brand"><h1>Atlas Finance</h1></div>
          <FinanceThemePicker value={theme} onChange={setTheme} haptics={haptics} onHapticsChange={setHapticTaps}/>
          <button className="glass-bell" aria-label={`${pendingFinanceCount} transactions awaiting approval`} onClick={()=>openKotak()}><BellRing size={18}/>{pendingFinanceCount>0 && <b>{pendingFinanceCount}</b>}</button>
        </header>
        <div className="glass-demo-note"><span>Personal finance</span><Link href={process.env.NEXT_PUBLIC_FINANCE_ONLY === "true" ? "/secret/finance/cloud" : "/secret/control-room?tab=cloud"}>Cloud storage<ArrowUpRight size={13}/></Link></div>
        {accounts.some(a=>a.currency!=="INR")&&<p className="af-load-notice">Summary totals are INR only. Other currencies stay separate in your wallet and activity; no exchange rate is applied.</p>}
        <nav role="tablist" aria-label="Finance sections" className="af-navigation">{tabs.map(tab=><button key={tab.id} role="tab" aria-selected={activeTab===tab.id} onClick={()=>{if(activeTab!==tab.id)tapFeedback();setActiveTab(tab.id);window.scrollTo({top:0});}}><tab.icon size={19}/><span>{tab.label}</span></button>)}</nav>
        {loadError&&<div className="af-load-notice" role="alert">{loadError}<button onClick={()=>void refreshAll()}>Try again</button></div>}
        {!hasLoaded&&!loadError&&<div className="af-load-notice finance-loading-inline" role="status"><span className="finance-loading-pulse"/><span>Opening your saved finances…</span></div>}
        <main className={`af-canvas glass-view-${activeTab.toLowerCase()}`} key={activeTab}>
          {activeTab === "OVERVIEW" && <>
            <section className="glass-balance" aria-label="Account balances">
              <div className="finance-balance-label"><span>INR net worth · Assets minus debt</span><button className="finance-balance-hide" aria-label={hideBalances?"Show account balances":"Hide account balances"} aria-pressed={hideBalances} onClick={toggleBalances}>{hideBalances?<EyeOff size={18}/>:<Eye size={18}/>}</button></div><div className="glass-balance-number">{hideBalances?<span aria-label="Balance hidden">••••</span>:hasLoaded?<AnimatedMoney value={netWorthPaise}/>:<span>—</span>}</div>
              <p><span>Assets <b>{balanceText(totalAssetsPaise)}</b></span><i/><span>{totalLiabilitiesPaise<0?"Card credit":"Liabilities"} <b>{balanceText(Math.abs(totalLiabilitiesPaise))}</b></span></p>
              <div className="glass-actions"><button disabled={accounts.filter(a=>a.status==="active").length<2} onClick={()=>setIsTransferModalOpen(true)}><ArrowUpRight size={16}/>Transfer</button><button className="glass-add" aria-label="Add transaction" onClick={accounts.length ? newEntry : newAccount}><Plus size={20}/><span>Expense</span></button><button disabled={!accounts.some(a=>a.status==="active")} onClick={()=>{setEntryDirection("inflow");setEditingTransaction(null);setIsTransactionModalOpen(true);}}><ArrowDownRight size={16}/>Income</button><button onClick={()=>setIsImportModalOpen(true)}><ArrowDownRight size={16}/>Import</button></div>
            </section>
            <section className="af-spendable" aria-label="Available money"><div><span>Available to spend</span><strong>{hasLoaded?balanceText(spendablePaise):"—"}</strong><small>Posted bank, cash and savings balances minus pending payments and saved pocket allocations. Before upcoming bills.</small></div>{pendingIncomingPaise>0&&<p>{balanceText(pendingIncomingPaise)} pending incoming · not included yet</p>}</section>
            <div className="glass-dashboard-grid">
              <div className="glass-main-column">
                {process.env.NEXT_PUBLIC_FINANCE_ONLY==="true"&&trackingSetupNeeded&&!dismissedCapture&&<section className="finance-capture-card"><span className="finance-capture-icon"><MessageSquare size={22}/></span><div><h3>Connect your Kotak SMS</h3><p>Detect transaction alerts locally. OTPs, personal texts and other banks are excluded.</p><div className="finance-capture-actions"><button className="af-primary" onClick={()=>openKotak("AUTOMATIC")}>Set up capture</button><button className="af-text-button" onClick={dismissCapture}>Not now</button></div></div></section>}
                <div className="glass-flow"><button onClick={()=>{setTxnSearchQuery("");setTxnAccountFilter("ALL");setTxnCategoryFilter("ALL");setCategoryDrilldown({start:startDate,end:endDate,label:periodLabel});setTxnStatusFilter("posted");setTxnDirectionFilter("inflow");setActiveTab("TRANSACTIONS");}}><span><ArrowDownRight size={15}/> Income <ArrowUpRight size={15}/></span><strong><AnimatedMoney value={periodIncomePaise}/></strong><small>Excludes refunds and repayments</small></button><button onClick={()=>{setTxnSearchQuery("");setTxnAccountFilter("ALL");setTxnCategoryFilter("ALL");setCategoryDrilldown({start:startDate,end:endDate,label:periodLabel});setTxnStatusFilter("posted");setTxnDirectionFilter("outflow");setActiveTab("TRANSACTIONS");}}><span><ArrowUpRight size={15}/> Expenses <ArrowUpRight size={15}/></span><strong><AnimatedMoney value={periodExpensePaise}/></strong><small>Net of refunds and repayments</small></button></div>
                <p className="af-net-change">Net change {formatPaise(periodNetCashFlowPaise)} · {periodLabel}</p>
                <button className="glass-insight" aria-label="Your approval inbox" onClick={()=>openKotak()}><span><Sparkles size={15}/> Message insights <ArrowRightLeft size={15}/></span><strong>{pendingFinanceCount ? `${pendingFinanceCount} payments ready to review` : "Your inbox is up to date"}</strong><small>Confirm the categories. Stay in control.</small></button>
                <section className="glass-wallet-preview"><div className="af-section-heading"><h3>Your wallet</h3><button className="af-text-button" onClick={()=>setActiveTab("ACCOUNTS")}>Open wallet <ChevronRight size={15}/></button></div>{accountView()}</section>
                <section className="glass-recent"><div className="af-section-heading"><h3>Recent transactions</h3><button className="af-text-button" onClick={()=>setActiveTab("TRANSACTIONS")}>See all</button></div>{activityView(transactions.slice(0,5))}</section>
              </div>
              <div className="glass-insights-column"><PeriodInsightCard transactions={categoryHistory} categories={categories} hidden={hideBalances} onAsk={()=>setIsMoneyQuestionsOpen(true)}/><div className="glass-period"><span>Insights</span></div><CashFlowChart period={periodPreset} onPeriodChange={value=>setPeriodPreset(value as PeriodPreset)} startDate={periodPreset === "ALL_TIME" && timelinePoints.length ? timelinePoints[0].dateKey : startDate} endDate={endDate} periodLabel={periodLabel} timeline={timelinePoints} totalIncomePaise={periodIncomePaise} totalExpensesPaise={periodExpensePaise}/><CategorySpendingChart transactions={categoryHistory} categories={categories} onViewCategory={(id,start,end,label)=>{setTxnCategoryFilter(id);setTxnAccountFilter("ALL");setTxnStatusFilter("posted");setTxnDirectionFilter("ALL");setTxnSearchQuery("");setCategoryDrilldown({start,end,label});setActiveTab("TRANSACTIONS");window.scrollTo({top:0});}}/></div>
            </div>
          </>}
          {activeTab !== "OVERVIEW" && <header className="glass-section-title"><p>YOUR FINANCIAL SPACE</p><h2>{activeTab==="ACCOUNTS" ? "Wallet" : activeTab==="TRANSACTIONS" ? "Transactions" : activeTab==="BUDGETS" ? "Spending plan" : "Savings Pockets"}</h2><span>{activeTab === "TRANSACTIONS" && categoryDrilldown ? categoryDrilldown.label : periodLabel}</span></header>}
          {activeTab === "TRANSACTIONS" && <section className="af-section af-paper">{categoryDrilldown && <div className="category-drilldown"><span>{categoryDrilldown.label}</span><button onClick={()=>{setCategoryDrilldown(null);setTxnCategoryFilter("ALL");setTxnStatusFilter("ALL");setTxnDirectionFilter("ALL");}}>Clear period</button></div>}<div className="af-filters"><label className="af-search"><Search size={18} /><input aria-label="Search transactions" placeholder="Find a transaction…" value={txnSearchQuery} onChange={e => setTxnSearchQuery(e.target.value)} /></label><FinanceSelect aria-label="Filter account" value={txnAccountFilter} onChange={e => setTxnAccountFilter(e.target.value)}><option value="ALL">All Accounts</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</FinanceSelect><FinanceSelect aria-label="Filter category" value={txnCategoryFilter} onChange={e => {setTxnCategoryFilter(e.target.value);setCategoryDrilldown(null);}}><option value="ALL">All categories</option><option value="__uncategorized">Uncategorized</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</FinanceSelect><FinanceSelect aria-label="Filter status" value={txnStatusFilter} onChange={e => setTxnStatusFilter(e.target.value)}><option value="ALL">Any status</option><option value="posted">Posted</option><option value="pending">Pending</option><option value="reversed">Reversed</option></FinanceSelect></div><div className="af-list-heading"><span>{filteredTransactions.length} transactions</span><button className="af-text-button" onClick={()=>{setActivityWindow({signature:"",limit:60});setTxnSearchQuery("");setTxnAccountFilter("ALL");setTxnCategoryFilter("ALL");setTxnStatusFilter("ALL");setTxnDirectionFilter("ALL");setCategoryDrilldown(null);}}>Clear filters</button><FinanceSelect aria-label="Sort transactions" value={txnSortOrder} onChange={e => setTxnSortOrder(e.target.value as typeof txnSortOrder)}><option value="date_desc">Newest first</option><option value="date_asc">Oldest first</option><option value="amount_desc">Highest amount</option><option value="amount_asc">Lowest amount</option></FinanceSelect></div>{activityView(filteredTransactions.slice(0,activityLimit),txnSortOrder.startsWith("date_"))}{filteredTransactions.length>activityLimit&&<button className="af-primary" onClick={()=>setActivityWindow({signature:activitySignature,limit:activityLimit+60})}>Show next 60 transactions</button>}</section>}
          {activeTab === "BUDGETS" && <section className="af-section"><div className="af-section-heading"><h3>Your spending plan</h3><button className="af-primary" onClick={() => { setEditingBudgetId(undefined); setIsBudgetModalOpen(true); }}><Plus size={17} />Create budget</button></div>{budgets.length ? <div className="af-plan-grid">{budgets.map(b => <article className="af-plan" key={b.categoryId}><div className="af-section-heading"><span className={`finance-budget-ring ${b.isOverBudget?"is-over":""}`} style={{"--progress":`${Math.max(0,Math.min(100,b.percentageUsed))}%`} as React.CSSProperties}><span>{Math.max(0,Math.round(b.percentageUsed))}%</span></span><button className="af-icon-button" aria-label={`Edit ${b.categoryName} budget`} onClick={() => { setEditingBudgetId(b.categoryId); setIsBudgetModalOpen(true); }}><Edit3 size={17} /></button></div><h3>{b.categoryName}</h3><strong>{formatPaise(b.spentPaise)} <small>of {formatPaise(b.allocatedPaise)}</small></strong><div className={`af-progress ${b.isOverBudget ? "is-over" : ""}`} role="progressbar" aria-label={b.categoryName} aria-valuenow={Math.max(0,Math.min(100,b.percentageUsed))} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(100,Math.max(0,b.percentageUsed))}%` }} /></div><p>{b.isOverBudget ? `${formatPaise(Math.abs(b.remainingPaise))} over your plan` : `${formatPaise(b.remainingPaise)} left to spend`}</p></article>)}</div> : <div className="af-empty af-empty-large"><Tag size={36} /><h3>Spend with a plan.</h3><p>Create category limits to see what’s available before you spend.</p><button className="af-primary" onClick={() => setIsBudgetModalOpen(true)}>Create your first budget</button></div>}</section>}
          {activeTab === "GOALS" && (
            <section className="af-section">
              <div className="af-section-heading">
                <div>
                  <h3>Savings Pockets</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Money stays in your account. Atlas tracks what you’ve set aside.
                  </p>
                </div>
                <button
                  className="af-primary"
                  onClick={() => {
                    setEditingPocket(null);
                    setPocketModalMode("create");
                    setIsPocketModalOpen(true);
                  }}
                >
                  <Plus size={17} />New pocket
                </button>
              </div>

              {/* Account summary strip */}
              {accounts.filter(a => a.status === "active" && (a.accountType === "bank" || a.accountType === "cash" || a.accountType === "savings")).length > 0 && (
                <div className="af-pocket-account-strip">
                  {accounts
                    .filter(a => a.status === "active" && (a.accountType === "bank" || a.accountType === "cash" || a.accountType === "savings"))
                    .map(acc => {
                      const s = accountPocketSummaries.get(acc.id);
                      const isShortfall = !!s && s.shortfallPaise > 0;
                      return (
                        <div key={acc.id} className={`af-pocket-acc-card ${isShortfall ? "has-shortfall" : ""}`}>
                          <div className="af-pocket-acc-name">
                            <Landmark size={14} />
                            <span>{acc.name}</span>
                          </div>
                          <div className="af-pocket-acc-nums">
                            <span>Recorded: <b>{formatPaise(acc.currentBalancePaise)}</b></span>
                            <span>Set aside: <b className="text-emerald-500">{formatPaise(s?.allocatedPaise || 0)}</b></span>
                            <span className={isShortfall ? "text-rose-500 font-semibold" : ""}>
                              {isShortfall ? `Shortfall: -${formatPaise(s.shortfallPaise)}` : `Available: ${formatPaise(s?.availableBalancePaise ?? acc.currentBalancePaise)}`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Active Pockets Grid */}
              {savingsGoals.filter(g => !g.isLegacyGoal && g.status !== "archived").length > 0 ? (
                <div className="af-plan-grid">
                  {savingsGoals
                    .filter(g => !g.isLegacyGoal && g.status !== "archived")
                    .map(pocket => {
                      const linkedAccount = accounts.find(a => a.id === pocket.linkedAccountId);
                      return (
                        <article className="af-plan af-goal" key={pocket.id} style={{ borderTop: `3px solid ${pocket.color || "#10B981"}` }}>
                          <div className="af-section-heading">
                            <span className="af-goal-symbol" style={{ color: pocket.color || "#10B981" }}>
                              <PiggyBank size={25} />
                            </span>
                            <span className="af-tag">{linkedAccount?.name || "Account linked"}</span>
                          </div>

                          <h3>{pocket.name}</h3>
                          <strong>{formatPaise(pocket.allocatedPaise || 0)}</strong>
                          {pocket.targetAmountPaise ? (
                            <>
                              <p>of {formatPaise(pocket.targetAmountPaise)} ({pocket.percentComplete}% target)</p>
                              <div className="af-progress" role="progressbar" aria-label={pocket.name} aria-valuenow={Math.min(100,Math.max(0,pocket.percentComplete))} aria-valuemin={0} aria-valuemax={100}>
                                <i style={{ width: `${Math.max(0,Math.min(100, pocket.percentComplete))}%`, background: pocket.color || undefined }} />
                              </div>
                            </>
                          ) : (
                            <p className="text-muted-foreground text-xs">Flexible pocket (no target)</p>
                          )}
                          {pocket.targetDate && (
                            <small className="text-muted-foreground block text-[11px] mt-2">
                              Target date: {new Date(pocket.targetDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                            </small>
                          )}
                          <div className="af-goal-actions">
                            <button
                              className="af-primary"
                              onClick={() => {
                                setEditingPocket(pocket);
                                setPocketModalMode("allocate");
                                setIsPocketModalOpen(true);
                              }}
                            >
                              Set aside
                            </button>
                            <button
                              className="af-secondary-btn"
                              onClick={() => {
                                setEditingPocket(pocket);
                                setPocketModalMode("release");
                                setIsPocketModalOpen(true);
                              }}
                            >
                              Release
                            </button>
                            <button
                              className="af-icon-button"
                              aria-label={`Move allocation from ${pocket.name}`}
                              title="Move allocation"
                              onClick={() => {
                                setEditingPocket(pocket);
                                setPocketModalMode("move");
                                setIsPocketModalOpen(true);
                              }}
                            >
                              <ArrowRightLeft size={16} />
                            </button>
                            <button
                              className="af-icon-button"
                              aria-label={`View history for ${pocket.name}`}
                              title="History"
                              onClick={() => setHistoryPocket(pocket)}
                            >
                              <History size={16} />
                            </button>
                            <button
                              className="af-icon-button"
                              aria-label={`Edit ${pocket.name}`}
                              title="Edit pocket"
                              onClick={() => {
                                setEditingPocket(pocket);
                                setPocketModalMode("edit");
                                setIsPocketModalOpen(true);
                              }}
                            >
                              <Edit3 size={16} />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                </div>
              ) : savingsGoals.filter(g => g.isLegacyGoal).length === 0 ? (
                <div className="af-empty af-empty-large">
                  <PiggyBank size={36} />
                  <h3>Put money aside for what matters.</h3>
                  <p>Set aside small amounts (₹50, ₹100, ₹500) from your bank or cash accounts without locking funds or changing your net worth.</p>
                  <p className="text-xs text-muted-foreground mt-1">“Money stays in your account. Atlas tracks what you’ve set aside.”</p>
                  <button
                    className="af-primary"
                    onClick={() => {
                      setEditingPocket(null);
                      setPocketModalMode("create");
                      setIsPocketModalOpen(true);
                    }}
                  >
                    Create your first pocket
                  </button>
                </div>
              ) : null}

              {/* Legacy Goals Section */}
              {savingsGoals.filter(g => g.isLegacyGoal).length > 0 && (
                <div className="af-legacy-goals-section">
                  <div className="af-section-heading">
                    <div>
                      <h3>Legacy Tracked Goals</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Existing Savings Goals contain manually entered progress that does not represent reserved account funds. Choose an account whenever you want to allocate funds.
                      </p>
                    </div>
                  </div>
                  <div className="af-plan-grid">
                    {savingsGoals
                      .filter(g => g.isLegacyGoal)
                      .map(g => (
                        <article className="af-plan af-goal af-legacy-goal" key={g.id}>
                          <div className="af-section-heading">
                            <span className="af-goal-symbol"><Target size={24} /></span>
                            <span className="af-tag af-tag-legacy">Legacy Tracked</span>
                          </div>
                          <span className="glass-goal-label">MANUAL GOAL</span>
                          <h3>{g.name}</h3>
                          <strong>{formatPaise(g.legacyTrackedPaise || g.currentAmountPaise || 0)}</strong>
                          {g.targetAmountPaise ? (
                            <p>of {formatPaise(g.targetAmountPaise)} ({g.percentComplete}%)</p>
                          ) : null}
                          <div className="af-legacy-badge">
                            <span>Not reserved from any account</span>
                          </div>
                          <div className="af-goal-actions">
                            <button
                              className="af-primary"
                              onClick={() => {
                                setEditingPocket(g);
                                setPocketModalMode("migrate_legacy");
                                setIsPocketModalOpen(true);
                              }}
                            >
                              Choose account &amp; allocate
                            </button>
                            <button
                              className="af-icon-button"
                              aria-label={`Edit ${g.name}`}
                              title="Edit goal"
                              onClick={() => {
                                setEditingPocket(g);
                                setPocketModalMode("edit");
                                setIsPocketModalOpen(true);
                              }}
                            >
                              <Edit3 size={16} />
                            </button>
                          </div>
                        </article>
                      ))}
                  </div>
                </div>
              )}
            </section>
          )}
          {activeTab === "ACCOUNTS" && <section className="af-section"><div className="af-section-heading"><h3>One place for every balance</h3><button className="finance-balance-hide" aria-label={hideBalances?"Show account balances":"Hide account balances"} aria-pressed={hideBalances} onClick={toggleBalances}>{hideBalances?<EyeOff size={18}/>:<Eye size={18}/>}</button><button className="af-primary" onClick={newAccount}><Plus size={17} />Add account</button></div>{accounts.length ? accountView(true) : <div className="af-empty af-empty-large"><Wallet size={36} /><h3>Let’s bring your money together.</h3><p>Add an account to start tracking balances and payments.</p><button className="af-primary" onClick={newAccount}>Add account</button></div>}</section>}
          {activeTab === "OVERVIEW" && <section className="af-section"><div className="af-section-heading"><div><h3>Monthly review</h3><p>Spending changes, regular bills and payments worth checking.</p></div><Link className="af-primary" href="/secret/finance/review">Review my month <ChevronRight size={17}/></Link></div></section>}
          {activeTab === "OVERVIEW" && <section className="af-section"><div className="af-section-heading"><div><h3>Shared expenses</h3><p>Split a bill, keep clear balances and record repayments.</p></div><Link className="af-primary" href="/secret/finance/shared">Open groups <ChevronRight size={17}/></Link></div></section>}
          <TripFinancePanel uow={uow} transactionService={transactionService} accounts={accounts} categories={categories} onChange={refreshAll} showCards={activeTab==="OVERVIEW"}/>
          <details className="af-utility-section"><summary>More ways to manage your money <Plus size={17}/></summary><div className="af-section-heading"><h3>Make Finance work for you</h3><span className="af-eyebrow">YOUR TOOLKIT</span></div><div className="af-utility-grid">{[
            {label:"Bank messages",description:kotakTrackingActive ? "Capture is on · review your inbox" : "Capture, categorise, approve",icon:BellRing,action:()=>setIsKotakModalOpen(true),count:pendingFinanceCount},
            {label:"Trip spending",description:"Trips, advance bookings and travel budgets",icon:Wallet,action:()=>window.dispatchEvent(new Event("open-finance-trips"))},
            {label:"Import a statement",description:"Bring your past payments along",icon:FileUp,action:()=>setIsImportModalOpen(true)},
            {label:"Bills & subscriptions",description:`${detectedRecurringCount || "Review"} recurring payments`,icon:Repeat,action:()=>setIsRecurringModalOpen(true)},
            {label:"Loans & EMI",description:"Estimate instalments and save repayment schedules",icon:CreditCard,action:()=>setIsLoanPlannerOpen(true)},
            {label:"Ask My Money",description:"Private offline spending insights",icon:Sparkles,action:()=>setIsMoneyQuestionsOpen(true)},
            {label:"Category rules",description:`${uncategorizedCount} transactions to organise`,icon:Sparkles,action:()=>setIsCategorizationModalOpen(true)},
            {label:"Storage & sync",description:pendingOutboxCount ? `${pendingOutboxCount} changes saved locally` : "Your data, your device",icon:Cloud,action:()=>setIsSyncModalOpen(true)},
            {label:"Bank connections",description:"Connection options and imports",icon:Landmark,action:()=>setIsBankModalOpen(true)},
          ].map(tool => <button key={tool.label} onClick={tool.action}><tool.icon size={20} /><span><strong>{tool.label}</strong><small>{tool.description}</small></span>{tool.count ? <b>{tool.count}</b> : <ChevronRight size={16} />}</button>)}</div></details>
        </main>
        <footer className="af-footer"><ShieldCheck size={12}/><span>On your device. In your hands.</span></footer>
      </div>
      {/* 5. Modals for User Flows */}
      {isAccountModalOpen && (<AccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        onSuccess={refreshAll}
        accountService={accountService}
        editingAccount={editingAccount}
      />)}

      {isTransactionModalOpen && (<TransactionModal
        defaultDirection={entryDirection}
        isOpen={isTransactionModalOpen}
        onClose={() => setIsTransactionModalOpen(false)}
        onSuccess={refreshReports}
        transactionService={transactionService}
        accounts={accounts.filter((a) => a.status === "active")}
        categories={categories}
        pockets={savingsGoals}
        editingTransaction={editingTransaction}
      />)}

      {isTransferModalOpen && (<TransferModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        onSuccess={refreshReports}
        transactionService={transactionService}
        accounts={accounts.filter((a) => a.status === "active")}
      />)}

      {!!selectedTxnForDetail && (<TransactionDetailModal
        isOpen={!!selectedTxnForDetail}
        onClose={() => setSelectedTxnForDetail(null)}
        onSuccess={refreshReports}
        onEdit={(txn) => {
          setSelectedTxnForDetail(null);
          setEditingTransaction(txn);
          setIsTransactionModalOpen(true);
        }}
        transaction={selectedTxnForDetail}
        accounts={accounts}
        categories={categories}
        pockets={savingsGoals}
        transactionService={transactionService}
      />)}

      {isBudgetModalOpen && (<BudgetModal
        isOpen={isBudgetModalOpen}
        onClose={() => setIsBudgetModalOpen(false)}
        onSuccess={refreshAll}
        budgetService={budgetService}
        categories={categories}
        editingCategoryId={editingBudgetId}
      />)}

      {isPocketModalOpen && (<SavingsPocketModal
        isOpen={isPocketModalOpen}
        onClose={() => {
          setIsPocketModalOpen(false);
          setEditingPocket(null);
        }}
        onSuccess={refreshAll}
        savingsGoalService={savingsGoalService}
        accounts={accounts}
        allPockets={savingsGoals}
        editingPocket={editingPocket}
        mode={pocketModalMode}
      />)}

      {!!historyPocket && (<PocketHistoryModal
        isOpen={!!historyPocket}
        onClose={() => setHistoryPocket(null)}
        pocket={historyPocket}
      />)}

      {isSavingsGoalModalOpen && (<SavingsGoalModal
        isOpen={isSavingsGoalModalOpen}
        onClose={() => setIsSavingsGoalModalOpen(false)}
        onSuccess={refreshAll}
        savingsGoalService={savingsGoalService}
        editingGoal={editingGoal}
        mode={savingsGoalMode}
      />)}

      {isCategorizationModalOpen && (<CategorizationReviewModal
        isOpen={isCategorizationModalOpen}
        onClose={() => setIsCategorizationModalOpen(false)}
        categorizationService={categorizationService}
        categories={categories}
        onTransactionsUpdated={refreshAll}
      />)}

      {isRecurringModalOpen && (<RecurringPaymentsModal
        isOpen={isRecurringModalOpen}
        onClose={() => setIsRecurringModalOpen(false)}
        recurringService={recurringService}
        accounts={accounts}
        categories={categories}
      />)}

      {isLoanPlannerOpen && <LoanPlannerModal onClose={()=>setIsLoanPlannerOpen(false)} accounts={accounts} accountService={accountService} onChange={refreshAll}/>}
      {isMoneyQuestionsOpen && <MoneyQuestionsModal onClose={()=>setIsMoneyQuestionsOpen(false)} transactions={transactions} categories={categories}/> }
      {isImportModalOpen && (<StatementImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        accounts={accounts}
        importService={importService}
        onImportComplete={refreshAll}
      />)}

      {isBankModalOpen && (<BankIntegrationModal
        isOpen={isBankModalOpen}
        onClose={() => setIsBankModalOpen(false)}
        onOpenImportModal={() => setIsImportModalOpen(true)}
      />)}


      {isSyncModalOpen && (<SyncSettingsModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        uow={uow}
        syncOutboxService={syncOutboxService}
      />)}

      {isKotakModalOpen && (<KotakTrackingModal
        initialTab={initialKotakTab}
        isOpen={isKotakModalOpen}
        onClose={() => {setInitialKotakTab("REVIEW");setIsKotakModalOpen(false);}}
        trackingService={notificationTrackingService}
        accounts={accounts}
        categories={categories}
        onTransactionsUpdated={() => { void notificationTrackingService.getStatus().then(status => {setKotakTrackingActive(status.enabled && (status.smsGranted||status.permissionGranted));setTrackingSetupNeeded(status.isNativeAndroid&&!(status.enabled&&(status.smsAvailable?status.smsGranted:status.permissionGranted)));}).catch(() => {}); }}
        onOpenStatementImport={() => setIsImportModalOpen(true)}
      />)}
    </div>
  );
}
