"use client";
import {useEffect,useState} from "react";
import {Capacitor,registerPlugin} from "@capacitor/core";
import Link from "next/link";
import type {CompanionStatus} from "@/lib/companion-apps/catalogue";
const manager=registerPlugin<{getStatus():Promise<CompanionStatus>;check():Promise<CompanionStatus>;download(options:{consent:boolean}):Promise<CompanionStatus>;install(options:{consent:boolean}):Promise<CompanionStatus>;openApp():Promise<void>;cancel():Promise<void>}>("AtlasFinanceApps");
export default function FinanceCompanion(){
 const native=Capacitor.getPlatform()==="android"&&Capacitor.isPluginAvailable("AtlasFinanceApps");
 const [status,setStatus]=useState<CompanionStatus>();const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [checked,setChecked]=useState(false);
 useEffect(()=>{if(!native)return;let active=true;const refresh=()=>void manager.getStatus().then(s=>{if(active)setStatus(s);}).catch(()=>{});refresh();window.addEventListener("focus",refresh);const timer=setInterval(refresh,1000);return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);};},[native]);
 const run=async(op:()=>Promise<CompanionStatus|void>)=>{setBusy(true);setError("");try{const next=await op();if(next)setStatus(next);}catch(e){setError(e instanceof Error?e.message:"Could not manage Finance.");}finally{setBusy(false);}};
 const update=!!status?.release&&status.release.versionCode>status.installedCode;
 return <section className="apps-built-in"><h2>Atlas Finance</h2><p>Independent finance app. Keep the original Finance installation until your data has been restored and checked.</p>
 <div className="companion-actions"><Link href="/secret/finance">Open existing Finance</Link>{native&&<><button disabled={busy} onClick={()=>void run(async()=>{setChecked(true);return manager.check();})}>Check Finance release</button>{status?.installed&&<button disabled={busy} onClick={()=>void run(()=>manager.openApp())}>Open installed Finance</button>}{update&&!status?.ready&&<button disabled={busy} onClick={()=>void run(()=>manager.download({consent:true}))}>Download {status?.installed?"update":"Finance"}</button>}{update&&status?.ready&&<button disabled={busy} onClick={()=>void run(()=>manager.install({consent:true}))}>{status.canInstall?"Install verified APK":"Allow installation"}</button>}</>}</div>
 {status?.installed&&<p>Installed version: {status.installedVersion}</p>}{status?.release&&<p>Available version: {status.release.versionName}</p>}{status?.phase==="downloading"&&status.release&&<><progress value={status.downloadedBytes} max={status.release.bytes}/><button onClick={()=>void manager.cancel()}>Cancel download</button></>}{checked&&!status?.release&&!error&&!status?.error&&<p>No signed Finance release has been published yet.</p>}{!native&&<p>Install and update from a supported Atlas Android build.</p>}{(error||status?.error)&&<p role="alert">{error||status?.error}</p>}
 </section>;
}
