"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {getCloudLink,uploadSections,restoreSections,cloudStatus,setAutomaticUploads,connectAccountBackup,disconnectCloud,cloudProgress} from "@/lib/cloud-vault/client";
import {beginFinanceSignIn,completeFinanceSignIn,financeAccount,financeLoginPending,signOutFinance,financeAccountHeaders} from "@/lib/account/finance-client";
import {authorize,getAuthenticationPolicy,saveAuthenticationPolicy,type AuthenticationPolicy} from "@/lib/security/authentication";
import type {CloudAccount} from "@/lib/cloud-vault/protocol";
import "@/app/secret/finance/finance.css";

export default function FinanceRecovery(){
 const [email,setEmail]=useState(financeAccount);
 const [pending,setPending]=useState(financeLoginPending);
 const [connected,setConnected]=useState(()=>!!getCloudLink()?.accountManaged);
 const [legacy,setLegacy]=useState(()=>!!getCloudLink()&&!getCloudLink()?.accountManaged);
 const [automatic,setAutomatic]=useState(()=>!!getCloudLink()?.automatic);
 const [policy,setPolicy]=useState<AuthenticationPolicy>();
 const [info,setInfo]=useState<CloudAccount|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [progress,setProgress]=useState("");
 const refresh=useCallback(()=>{setEmail(financeAccount());setPending(financeLoginPending());setConnected(!!getCloudLink()?.accountManaged);setLegacy(!!getCloudLink()&&!getCloudLink()?.accountManaged);setAutomatic(!!getCloudLink()?.automatic);},[]);
 useEffect(()=>{void getAuthenticationPolicy().then(setPolicy).catch(()=>{});},[]);
 useEffect(()=>{
   let alive=true;
   const update=()=>{if(alive)refresh();};
   const progressUpdate=()=>{if(alive)setProgress(cloudProgress.busy?cloudProgress.message:"");};
   window.addEventListener("atlas-finance-account",update);window.addEventListener("atlas-cloud-link",update);window.addEventListener("atlas-cloud-progress",progressUpdate);
   // On returning from the external browser (including a restarted process),
   // redeem the verifier once. No credential is carried in the app deep link.
   let working=false;
   const check=async()=>{
     if(working||!alive||document.visibilityState==="hidden"||navigator.onLine===false)return;
     working=true;
     try{
       if(financeLoginPending()&&await completeFinanceSignIn()){
         if(getCloudLink()&&!getCloudLink()?.accountManaged){update();return;}
         const account=await connectAccountBackup(true);if(alive){setInfo(account);setMessage(account.sections.finance?"Backup found. Tap Restore to recover it.":"Signed in. Automatic Finance backup is enabled.");}
       }
       update();
     }catch(e){if(alive)setMessage(e instanceof Error?e.message:"Sign-in could not finish.");}
     finally{working=false;}
   };
   const load=async()=>{if(!financeAccount()||navigator.onLine===false)return;try{
     const response=await fetch('/api/account/status',{headers:financeAccountHeaders()});
     if(!response.ok)throw Error('Could not check your account.');
     const status=await response.json();
     if(!status.account){if(alive)setMessage("Your session expired. Sign in again to use cloud backup.");return;}
     if(getCloudLink()&&!getCloudLink()?.accountManaged)return;
     const account=await connectAccountBackup(true);if(alive){setInfo(account);update();}
   }catch(e){if(alive)setMessage(e instanceof Error?e.message:"Could not connect cloud backup.");}};
   void load();void check();
   const timer=setInterval(()=>void check(),2500);
   const resume=()=>{void check();};
   document.addEventListener("visibilitychange",resume);window.addEventListener("focus",resume);window.addEventListener("online",resume);
   return()=>{alive=false;clearInterval(timer);document.removeEventListener("visibilitychange",resume);window.removeEventListener("focus",resume);window.removeEventListener("online",resume);window.removeEventListener("atlas-finance-account",update);window.removeEventListener("atlas-cloud-link",update);window.removeEventListener("atlas-cloud-progress",progressUpdate);};
 },[refresh]);
 const run=async(task:()=>Promise<void>)=>{setBusy(true);setMessage("");try{await task();}catch(e){setMessage(e instanceof Error?e.message:"The operation could not finish.");}finally{setBusy(false);refresh();}};
 const saved=info?.sections.finance;
 return <main className="finance-vault space-y-5">
  <Link href="/secret/finance" className="af-text-button">← Finance</Link><h1>Backup & restore</h1>
  <section className="af-section space-y-3">
   <h2>Your Finance account</h2>
   <p>Sign in with Google to back up your Finance data and restore it on a new phone. Your spending data stays on this device when offline.</p>
   {email&&<p>{email}</p>}
   {legacy&&<><p>An older backup connection is saved here. Disconnect it to use the new account backup. Local records are not deleted.</p><button className="af-text-button" disabled={busy||cloudProgress.busy} onClick={()=>void run(async()=>{if(!confirm("Disconnect the old backup? This does not delete local or cloud data."))return;disconnectCloud();if(financeAccount())setInfo(await connectAccountBackup(true));})}>Disconnect old backup</button></>}
   <button className={email?"af-text-button":"af-primary"} disabled={busy||cloudProgress.busy} onClick={()=>void run(async()=>{await beginFinanceSignIn();setMessage("Finish Google sign-in in your browser, then return here.");})}>{email?"Sign in again":"Continue with Google"}</button>
   {pending&&<p role="status">Waiting for Google sign-in. Return here after completing it.</p>}
   {email&&!connected&&!legacy&&<button className="af-text-button" disabled={busy} onClick={()=>void run(async()=>{setInfo(await connectAccountBackup(true));})}>Connect backup</button>}
   {email&&connected&&<>
    <p>{saved?`Last cloud backup: ${new Date(saved.savedAt).toLocaleString()}`:info?"No Finance backup yet.":"Cloud backup status will update when connected."}</p>
    <label><input type="checkbox" checked={automatic} disabled={busy} onChange={e=>{setAutomaticUploads(e.target.checked);setAutomatic(e.target.checked);}}/> Automatically back up Finance when online</label>
    {!getCloudLink()?.ready&&<p>Restore your existing backup before automatic uploads can begin.</p>}
    <button className="af-primary" disabled={busy||cloudProgress.busy} onClick={()=>void run(async()=>{
      const account=await cloudStatus();if(!account)throw Error("Could not check your backup. Connect to the internet and sign in again if needed.");
      if(!account.sections.finance)throw Error("No Finance backup found for this account.");
      if(!confirm("Restore your cloud backup? This replaces local Finance records."))return;
      const restored=await restoreSections(["finance"]);setInfo(restored);setAutomaticUploads(true);setMessage("Finance restored. Automatic backup is enabled.");
    })}>Restore</button>
    <button className="af-text-button" disabled={busy||cloudProgress.busy||!getCloudLink()?.ready} onClick={()=>void run(async()=>{await authorize("backups");await uploadSections(["finance"]);setInfo(await cloudStatus());setMessage("Finance backup saved.");})}>Back up now</button>
   </>}
   {email&&<button className="af-text-button" disabled={busy||cloudProgress.busy} onClick={()=>void run(async()=>{await signOutFinance();disconnectCloud();setInfo(null);setMessage("Signed out. Your local Finance records remain on this phone.");})}>Sign out</button>}
  </section>
  {policy&&<section className="af-section space-y-3"><h2>Privacy & app lock</h2><label><input type="checkbox" checked={policy.app} disabled={busy} onChange={e=>{const enabled=e.target.checked;void run(async()=>setPolicy(await saveAuthenticationPolicy({...policy,app:enabled})));}}/> Require fingerprint or device PIN to open Finance</label><label><input type="checkbox" checked={policy.backups} disabled={busy} onChange={e=>{const enabled=e.target.checked;void run(async()=>setPolicy(await saveAuthenticationPolicy({...policy,backups:enabled})));}}/> Require device verification before backups and restores</label></section>}
  {message&&<p role="status">{message}</p>}{(busy||progress)&&<p role="status">{progress||"Working…"}</p>}
 </main>;
}
