import React,{lazy,Suspense,useEffect,useState,useCallback} from "react";
import {App} from "@capacitor/app";
import {Capacitor,registerPlugin} from "@capacitor/core";
import {StatusBar,Style} from "@capacitor/status-bar";
import {createRoot} from "react-dom/client";
import {navigate,usePathname} from "./navigation";
import {beginFinanceAutomaticCloudSync} from "../src/lib/cloud-vault/financeSync";
import SecretAppGuard from "../src/components/secret/SecretAppGuard";
import FinanceWelcome from "../src/components/finance/FinanceWelcome";
import {financeAccount,financeLoginPending} from "../src/lib/account/finance-client";
import {FINANCE_SIGN_IN_REQUEST,requiresFinanceWelcome} from "../src/lib/account/finance-onboarding";
import {getCloudLink,connectAccountBackup} from "../src/lib/cloud-vault/client";
import "../src/app/globals.css";
import "../src/app/secret/finance/finance.css";
import "../src/components/finance/finance-appearance.css";
import "../src/app/secret/finance/finance-refinements.css";
import {isFinanceTheme,THEME_STORAGE_KEY,type FinanceTheme} from "../src/components/finance/FinanceThemePicker";
const smsInbox=registerPlugin<{reconcileSmsInbox():Promise<{more:boolean;queueFull:boolean}>}>("KotakNotificationTracker");
const Dashboard=lazy(()=>import("../src/app/secret/finance/page"));
const Review=lazy(()=>import("../src/app/secret/finance/review/page"));
const Shared=lazy(()=>import("../src/app/secret/finance/shared/page"));
const Cloud=lazy(()=>import("../src/components/finance/FinanceRecovery"));
function FinanceApp(){
 const path=usePathname();
 const [theme,setTheme]=useState<FinanceTheme>(()=>{try{const saved=localStorage.getItem(THEME_STORAGE_KEY);return isFinanceTheme(saved)?saved:"ocean";}catch{return "ocean";}});
 useEffect(()=>{const update=(event:Event)=>{const value=(event as CustomEvent<unknown>).detail;if(isFinanceTheme(value))setTheme(value);};window.addEventListener("atlas-finance-theme-changed",update);return()=>window.removeEventListener("atlas-finance-theme-changed",update);},[]);
 const [welcome,setWelcome]=useState(()=>requiresFinanceWelcome(Capacitor.isNativePlatform(),financeAccount(),financeLoginPending()));
 useEffect(()=>{
  if(!Capacitor.isNativePlatform())return;
  const update=()=>{if(!financeAccount())setWelcome(true);};
  const requested=()=>setWelcome(true);
  window.addEventListener("atlas-finance-account",update);
  window.addEventListener(FINANCE_SIGN_IN_REQUEST,requested);
  return()=>{window.removeEventListener("atlas-finance-account",update);window.removeEventListener(FINANCE_SIGN_IN_REQUEST,requested);};
 },[]);
 useEffect(()=>{document.documentElement.dataset.financeAppearance=theme;return()=>{delete document.documentElement.dataset.financeAppearance;};},[theme]);
 useEffect(()=>{if(Capacitor.isNativePlatform())void StatusBar.setStyle({style:theme==="midnight"?Style.Dark:Style.Light}).catch(()=>{});},[welcome,path,theme]);
 const finishWelcome=useCallback(()=>{navigate("/secret/finance",true);setWelcome(false);},[]);
 // Connect the account without interrupting the dashboard. Existing remote copies
 // keep uploads disabled until an explicit restore; retry after reconnect.
 useEffect(()=>{if(welcome||!Capacitor.isNativePlatform())return;let busy=false;const connect=async()=>{if(busy||!financeAccount()||getCloudLink()||!navigator.onLine)return;busy=true;try{await connectAccountBackup(true);}catch{/* Cloud Storage exposes retry; local ledger remains available. */}finally{busy=false;}};void connect();window.addEventListener("online",connect);return()=>window.removeEventListener("online",connect);},[welcome]);
 useEffect(()=>{if(welcome)return;return beginFinanceAutomaticCloudSync();},[welcome]);
 // The dashboard reconciles and drains the ledger itself. Other Finance screens
 // also recover missed inbox rows into the durable native queue on resume.
 useEffect(()=>{
  if(welcome||path==="/secret/finance"||!Capacitor.isNativePlatform())return;
  let disposed=false,running=false;
  const check=async()=>{if(disposed||running)return;running=true;try{
    for(let i=0;i<4&&!disposed;i++){const result=await smsInbox.reconcileSmsInbox();if(!result.more||result.queueFull)break;}
  }catch{/* Durable inbox checkpoint retries on the next dashboard/resume. */}finally{running=false;}};
  void check();
  const resume=App.addListener("appStateChange",({isActive})=>{if(isActive)void check();});
  return()=>{disposed=true;void resume.then(listener=>listener.remove());};
 },[path,welcome]);
 useEffect(()=>{
  if(!Capacitor.isNativePlatform())return;
  const listener=App.addListener("backButton",()=>{
    if(!window.dispatchEvent(new Event("atlas:back",{cancelable:true})))return;
    if(document.activeElement instanceof HTMLElement&&document.activeElement.matches("input,textarea,[contenteditable=true]")){document.activeElement.blur();return;}
    const dialog=Array.from(document.querySelectorAll<HTMLElement>("[aria-modal=true], .finance-workspace-overlay, .message-inbox")).filter(el=>el.getClientRects().length).at(-1);
    if(dialog){const close=dialog.querySelector<HTMLButtonElement>(".finance-panel-close, .inbox-close, .review-back, button[aria-label^='Close'], button[aria-label='Back']");if(close&&!close.disabled)close.click();return;}
    if(welcome){void App.exitApp();return;}
    if(location.pathname!=="/secret/finance"){navigate("/secret/finance",true);return;}
    void App.exitApp();
  });
  return()=>{void listener.then(l=>l.remove()).catch(()=>{});};
 },[welcome]);
 useEffect(()=>{if(!["/secret/finance","/secret/finance/review","/secret/finance/shared","/secret/finance/cloud"].includes(path))navigate("/secret/finance",true);},[path]);
 const Page=path==="/secret/finance/review"?Review:path==="/secret/finance/shared"?Shared:path==="/secret/finance/cloud"?Cloud:Dashboard;
 if(welcome)return <SecretAppGuard><div className="finance-appearance" data-finance-theme={theme}><FinanceWelcome onComplete={finishWelcome}/></div></SecretAppGuard>;
 return <SecretAppGuard><div className="atlas-private-shell finance-refined-shell min-h-screen bg-surface text-foreground font-body relative overflow-x-hidden" data-finance-theme={theme}><div className="relative pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)] px-3.5 sm:px-6 md:px-8"><Suspense fallback={<p role="status">Opening Atlas Finance…</p>}><Page/></Suspense></div></div></SecretAppGuard>;
}
export function mountFinance(){createRoot(document.getElementById("root")!).render(<FinanceApp/>);}
