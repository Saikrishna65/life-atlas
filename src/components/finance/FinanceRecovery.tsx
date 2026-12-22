"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import { ArrowLeft, Cloud, CloudDownload, CloudUpload, Fingerprint, ShieldCheck, CheckCircle2, LogOut, RefreshCw, UserRound, AlertCircle } from "lucide-react";
import {getCloudLink,uploadSections,restoreSections,cloudStatus,setAutomaticUploads,connectAccountBackup,disconnectCloud,cloudProgress} from "@/lib/cloud-vault/client";
import {financeAccount,signOutFinance,financeAccountHeaders} from "@/lib/account/finance-client";
import {requestFinanceSignIn} from "@/lib/account/finance-onboarding";
import {authorize,getAuthenticationPolicy,saveAuthenticationPolicy,type AuthenticationPolicy} from "@/lib/security/authentication";
import type {CloudAccount} from "@/lib/cloud-vault/protocol";
import "./finance-cloud.css";

export default function FinanceRecovery(){
 const [online,setOnline]=useState(()=>navigator.onLine!==false);
 const [syncError,setSyncError]=useState("");
 const [email,setEmail]=useState(financeAccount);
 const [connected,setConnected]=useState(()=>!!getCloudLink()?.accountManaged);
 const [legacy,setLegacy]=useState(()=>!!getCloudLink()&&!getCloudLink()?.accountManaged);
 const [automatic,setAutomatic]=useState(()=>!!getCloudLink()?.automatic);
 const [policy,setPolicy]=useState<AuthenticationPolicy>();
 const [info,setInfo]=useState<CloudAccount|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [progress,setProgress]=useState("");
 const refresh=useCallback(()=>{setEmail(financeAccount());setConnected(!!getCloudLink()?.accountManaged);setLegacy(!!getCloudLink()&&!getCloudLink()?.accountManaged);setAutomatic(!!getCloudLink()?.automatic);},[]);
 useEffect(()=>{void getAuthenticationPolicy().then(setPolicy).catch(()=>{});},[]);
 useEffect(()=>{
   let alive=true;
   const update=()=>{if(alive)refresh();};
   let refreshId=0, wasBusy=cloudProgress.busy;
   const progressUpdate=()=>{
     if(!alive)return;
     setProgress(cloudProgress.busy?cloudProgress.message:"");
     setSyncError(cloudProgress.error);
     if(wasBusy&&!cloudProgress.busy&&financeAccount()&&getCloudLink()?.accountManaged){
       const id=++refreshId, owner=financeAccount();
       void cloudStatus().then(account=>{if(alive&&id===refreshId&&owner===financeAccount()&&getCloudLink()?.accountManaged&&account)setInfo(account);});
     }
     wasBusy=cloudProgress.busy;
   };
   progressUpdate();
   window.addEventListener("atlas-finance-account",update);window.addEventListener("atlas-cloud-link",update);window.addEventListener("atlas-cloud-progress",progressUpdate);
   const load=async()=>{if(!financeAccount()||navigator.onLine===false)return;try{
     const response=await fetch('/api/account/status',{headers:financeAccountHeaders()});
     if(!response.ok)throw Error('Could not check your account.');
     const status=await response.json();
     if(!status.account){if(alive)setMessage("Your session expired. Sign in again to use cloud backup.");return;}
     if(getCloudLink()&&!getCloudLink()?.accountManaged)return;
     const account=await connectAccountBackup(true);if(alive){setInfo(account);update();}
   }catch(e){if(alive)setMessage(e instanceof Error?e.message:"Could not connect cloud backup.");}};
   void load();
   const resume=()=>{setOnline(navigator.onLine!==false);if(!document.hidden)void load();};
   document.addEventListener("visibilitychange",resume);window.addEventListener("focus",resume);window.addEventListener("online",resume);window.addEventListener("offline",resume);
   return()=>{alive=false;document.removeEventListener("visibilitychange",resume);window.removeEventListener("focus",resume);window.removeEventListener("online",resume);window.removeEventListener("offline",resume);window.removeEventListener("atlas-finance-account",update);window.removeEventListener("atlas-cloud-link",update);window.removeEventListener("atlas-cloud-progress",progressUpdate);};
 },[refresh]);
 const run=async(task:()=>Promise<void>)=>{setBusy(true);setMessage("");try{await task();}catch(e){setMessage(e instanceof Error?e.message:"The operation could not finish.");}finally{setBusy(false);refresh();}};
 const saved=info?.sections.finance;
 const working=busy||cloudProgress.busy;
 const waitingForRestore=connected&&!getCloudLink()?.ready;
 const lastBackup=saved?new Date(saved.savedAt).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}):null;
 const status=waitingForRestore?"Backup ready to restore":progress?"Syncing":syncError?"Backup needs attention":!online?"Offline":saved?"Backup saved":connected?(info?"Ready to back up":"Checking backup…"):email?"Not connected":"Sign in required";
 return <main className="finance-cloud-page">
  <header className="fc-header">
   <Link href="/secret/finance" className="fc-back" aria-label="Back to Finance"><ArrowLeft size={21}/></Link>
   <h1>Cloud storage</h1>
   <span className="fc-header-icon" aria-hidden="true"><Cloud size={22}/></span>
  </header>
  <section className="fc-account" aria-label="Finance account">
   <div className="fc-avatar" aria-hidden="true">{email?email[0].toUpperCase():<UserRound size={24}/>}</div>
   <div className="fc-account-info"><strong>{email?"Google account":"Your Finance account"}</strong><span>{email||"Sign in to connect backup"}</span></div>
   {email?<CheckCircle2 className="fc-account-check" size={21} aria-label="Account connected"/>:null}
  </section>
  <section className="fc-vault" aria-label="Backup status">
   <div className="fc-vault-top"><div className="fc-vault-icon"><Cloud size={28} strokeWidth={1.6}/><ShieldCheck size={14}/></div><span className="fc-status" data-state={syncError?"error":!online?"offline":saved?"saved":"default"}><i/>{status}</span></div>
   <div className="fc-vault-title"><h2>{waitingForRestore?"Restore your data":"Your data vault"}</h2><p>{waitingForRestore?"A cloud copy is ready. Restore it before starting automatic backup.":"Encrypted cloud backup for your Finance records."}</p></div>
   {saved?<div className="fc-vault-meta"><div><span>Last backup</span><strong>{lastBackup}</strong></div><div><span>Saved records</span><strong>{saved.records.toLocaleString("en-IN")}</strong></div></div>:<p className="fc-vault-empty">{connected?(info?"No Finance backup yet.":"Checking for an existing backup…"):"Connect your Google account to access your backups."}</p>}
   {email&&connected&&<div className="fc-actions">
    <button className={waitingForRestore?"fc-action fc-secondary":"fc-action fc-primary"} disabled={working||!online||!getCloudLink()?.ready} onClick={()=>void run(async()=>{await authorize("backups");await uploadSections(["finance"]);setInfo(await cloudStatus());setMessage("Finance backup saved.");})}><CloudUpload size={20}/><span>Back up now</span></button>
    <button className={waitingForRestore?"fc-action fc-primary":"fc-action fc-secondary"} disabled={working||!online||(!saved&&!!info)} onClick={()=>void run(async()=>{
      const account=await cloudStatus();if(!account)throw Error("Could not check your backup. Connect to the internet and sign in again if needed.");
      if(!account.sections.finance)throw Error("No Finance backup found for this account.");
      if(!confirm("Restore your cloud backup? This replaces local Finance records."))return;
      const restored=await restoreSections(["finance"]);setInfo(restored);setAutomaticUploads(true);setMessage("Finance restored. Automatic backup is enabled.");
    })}><CloudDownload size={20}/><span>Restore data</span></button>
   </div>}
   {!email&&<button className="fc-action fc-primary" onClick={requestFinanceSignIn}>Sign in to Finance</button>}
   {email&&!connected&&!legacy&&<button className="fc-action fc-primary" disabled={working||!online} onClick={()=>void run(async()=>{setInfo(await connectAccountBackup(true));})}>Connect backup</button>}
   {(busy||progress)&&<div className="fc-progress" role="status"><RefreshCw size={17}/><span>{progress||"Working…"}</span></div>}
   {syncError&&<div className="fc-alert fc-error" role="alert"><AlertCircle size={18}/><span>{syncError}</span></div>}
  </section>
  {legacy&&<div className="fc-alert"><AlertCircle size={19}/><div><strong>Older backup connection</strong><p>Disconnect the old connection before using your Google account. Local and cloud records are not deleted.</p><button className="fc-action fc-secondary" disabled={working} onClick={()=>void run(async()=>{if(!confirm("Disconnect the old backup? This does not delete local or cloud data."))return;disconnectCloud();if(financeAccount())setInfo(await connectAccountBackup(true));})}>Disconnect old backup</button></div></div>}
  {email&&connected&&<section className="fc-panel">
   <h2>Sync preferences</h2>
   <label className="fc-setting"><span className="fc-setting-icon"><RefreshCw size={19}/></span><span><strong>Automatic backup</strong><small>Save changes when you're online.</small></span><input className="fc-switch" type="checkbox" checked={automatic} disabled={working} onChange={e=>{setAutomaticUploads(e.target.checked);setAutomatic(e.target.checked);}}/></label>
  </section>}
  {policy&&<section className="fc-panel">
   <h2>Privacy & security</h2>
   <label className="fc-setting"><span className="fc-setting-icon"><Fingerprint size={21}/></span><span><strong>App lock</strong><small>Fingerprint or device PIN to open Finance.</small></span><input className="fc-switch" type="checkbox" checked={policy.app} disabled={working} onChange={e=>{const enabled=e.target.checked;void run(async()=>setPolicy(await saveAuthenticationPolicy({...policy,app:enabled})));}}/></label>
   <label className="fc-setting"><span className="fc-setting-icon"><ShieldCheck size={21}/></span><span><strong>Protect backups</strong><small>Verify your identity before backup and restore.</small></span><input className="fc-switch" type="checkbox" checked={policy.backups} disabled={working} onChange={e=>{const enabled=e.target.checked;void run(async()=>setPolicy(await saveAuthenticationPolicy({...policy,backups:enabled})));}}/></label>
  </section>}
  {message&&<p className="fc-alert" role="status">{message}</p>}
  {email&&<div className="fc-account-actions">
   <button disabled={working} onClick={requestFinanceSignIn}><RefreshCw size={17}/>Manage sign-in</button>
   <button disabled={working} onClick={()=>void run(async()=>{await signOutFinance();disconnectCloud();setInfo(null);setSyncError("");setMessage("Signed out. Your local Finance records remain on this phone.");})}><LogOut size={17}/>Sign out</button>
  </div>}
  {email&&<Link href="/secret/finance" className="fc-continue">Continue to Finance <ArrowLeft size={18}/></Link>}
 </main>;
}
