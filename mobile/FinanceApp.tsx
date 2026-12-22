import React,{lazy,Suspense,useEffect} from "react";
import {App} from "@capacitor/app";
import {Capacitor,registerPlugin} from "@capacitor/core";
import {createRoot} from "react-dom/client";
import {navigate,usePathname} from "./navigation";
import {beginFinanceAutomaticCloudSync} from "../src/lib/cloud-vault/financeSync";
import SecretAppGuard from "../src/components/secret/SecretAppGuard";
import "../src/app/globals.css";
const smsInbox=registerPlugin<{reconcileSmsInbox():Promise<{more:boolean;queueFull:boolean}>}>("KotakNotificationTracker");
const Dashboard=lazy(()=>import("../src/app/secret/finance/page"));
const Review=lazy(()=>import("../src/app/secret/finance/review/page"));
const Shared=lazy(()=>import("../src/app/secret/finance/shared/page"));
const Cloud=lazy(()=>import("../src/components/finance/FinanceRecovery"));
function FinanceApp(){
 const path=usePathname();
 useEffect(()=>beginFinanceAutomaticCloudSync(),[]);
 // The dashboard reconciles and drains the ledger itself. Other Finance screens
 // also recover missed inbox rows into the durable native queue on resume.
 useEffect(()=>{
  if(path==="/secret/finance"||!Capacitor.isNativePlatform())return;
  let disposed=false,running=false;
  const check=async()=>{if(disposed||running)return;running=true;try{
    for(let i=0;i<4&&!disposed;i++){const result=await smsInbox.reconcileSmsInbox();if(!result.more||result.queueFull)break;}
  }catch{/* Durable inbox checkpoint retries on the next dashboard/resume. */}finally{running=false;}};
  void check();
  const resume=App.addListener("appStateChange",({isActive})=>{if(isActive)void check();});
  return()=>{disposed=true;void resume.then(listener=>listener.remove());};
 },[path]);
 useEffect(()=>{if(!["/secret/finance","/secret/finance/review","/secret/finance/shared","/secret/finance/cloud"].includes(path))navigate("/secret/finance",true);},[path]);
 const Page=path==="/secret/finance/review"?Review:path==="/secret/finance/shared"?Shared:path==="/secret/finance/cloud"?Cloud:Dashboard;
 return <SecretAppGuard><div className="atlas-private-shell min-h-screen bg-surface text-foreground font-body relative overflow-x-hidden"><div className="relative pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)] px-3.5 sm:px-6 md:px-8"><Suspense fallback={<p role="status">Opening Atlas Finance…</p>}><Page/></Suspense></div></div></SecretAppGuard>;
}
export function mountFinance(){createRoot(document.getElementById("root")!).render(<FinanceApp/>);}
