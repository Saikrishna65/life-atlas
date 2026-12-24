'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {ArrowLeft, Cloud, CloudUpload, CloudDownload, ShieldCheck, UserRound, CheckCircle2, ChevronRight, LogOut} from 'lucide-react';
import {initializeAtlasAccount,atlasAccountHeaders,signInAtlas,signOutAtlas} from '@/lib/account/native-client';
import {Capacitor} from '@capacitor/core';
import type {CloudAccount} from '@/lib/cloud-vault/protocol';
import {CLOUD_SECTIONS} from '@/lib/cloud-vault/protocol';
import '@/components/control-room/control-room.css';

function signIn() {
  // OAuth requires a full browser navigation, not a Next.js RSC request.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.assign('/api/account/sign-in');
}
export default function AccountPage() {
  const [status,setStatus]=useState<{configured:boolean;account:{email:string}|null}|null>(null);
  const [backup,setBackup]=useState<CloudAccount|null>(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [automatic,setAutomatic]=useState(false),[ready,setReady]=useState(false),[confirmRestore,setConfirmRestore]=useState(false);
  const [native,setNative]=useState(false);
  useEffect(()=>{let live=true;
    Promise.resolve().then(()=>{if(live){setNative(Capacitor.isNativePlatform());if(new URLSearchParams(location.search).get('signin')==='failed')setError('Sign-in did not complete. Use your configured Atlas Google account.');}});
    initializeAtlasAccount().then(()=>fetch('/api/account/status',{cache:'no-store',headers:atlasAccountHeaders()})).then(async r=>{if(!r.ok)throw new Error();return r.json();}).then(data=>{if(live)setStatus(data);}).catch(()=>{if(live)setError('Account service is unavailable. Your local data is still available.');});
    return()=>{live=false;};
  },[]);
  async function run(action:()=>Promise<void>) {
    if(busy)return;setBusy(true);setError('');setMessage('');
    try{await action();}catch(e){setError(e instanceof Error?e.message:'Please try again.');}finally{setBusy(false);}
  }
  async function refresh() {
    const client=await import('@/lib/cloud-vault/client');
    setBackup(await client.connectAccountBackup());
    setAutomatic(!!client.getCloudLink()?.automatic);setReady(!!client.getCloudLink()?.ready);
  }
  const saved=CLOUD_SECTIONS.filter(s=>backup?.sections[s]);
  return <main className="atlas-account-redesign">
    <header><Link className="aa-icon" href="/secret/control-room" aria-label="Back to Settings"><ArrowLeft size={21}/></Link><h1>Atlas account</h1><span className="aa-icon"><ShieldCheck size={21}/></span></header>
    <section className="aa-hero"><div className="aa-emblem"><Cloud size={39}/><span><ShieldCheck size={22}/></span></div><h2>{status?.account?"Your Atlas, protected.":"Take Atlas with you."}</h2><p>{status?.account?"Back up your app records and restore them on a new device.":"Sign in once to keep your app records recoverable."}</p></section>
    <section className="aa-panel">
      {!status?<p role="status">{error?'Unable to check your account.':'Checking your account…'}</p>:
      !status.configured?<><h2>One-time setup remaining</h2><p>Google sign-in needs to be configured on the Atlas server before account recovery can be used. Existing local data and backups are unchanged.</p></>:
      !status.account?<><h2>Connect your account</h2><p>Use Google to sign in. No separate recovery code.</p><button className="oc-primary" disabled={busy} onClick={()=>native?void run(async()=>{await signInAtlas();const r=await fetch('/api/account/status',{headers:atlasAccountHeaders()});if(!r.ok)throw Error('Could not verify account.');setStatus(await r.json());}):signIn()}>Continue with Google</button></>:
      <><div className="aa-profile"><span className="aa-avatar"><UserRound size={23}/></span><div><h2>Google account</h2><p>{status.account.email}</p></div><CheckCircle2 size={20}/></div>{!native&&<Link href="/secret/account/credentials" className="oc-secondary">Manage encrypted service keys</Link>}
        {!backup?<button className="oc-primary" disabled={busy} onClick={()=>void run(refresh)}><Cloud size={19}/> Connect backup</button>:<>
          <p>{saved.length?`Saved sections: ${saved.join(', ')}.`:'No app-data backup saved yet.'}</p>
          <p>Includes saved app records. Original phone media is managed separately.</p>
          {!ready&&<p>There is a backup on this account. Restore it before enabling uploads on this device.</p>}
          <div className="oc-actions">
            <button className="oc-primary" disabled={busy||!ready} onClick={()=>void run(async()=>{const c=await import('@/lib/cloud-vault/client');await c.uploadSections();await refresh();setMessage('App data saved and verified. Media backup is separate.');})}><CloudUpload size={19}/> Back up now</button>
            <button className="oc-secondary" disabled={busy||!saved.length} onClick={()=>setConfirmRestore(true)}><CloudDownload size={19}/> Restore data</button>
          </div>
          <label className="oc-rule"><span>Back up app-data changes automatically while Atlas is open</span><input type="checkbox" checked={automatic} disabled={busy||!ready} onChange={e=>{const value=e.target.checked;void run(async()=>{const c=await import('@/lib/cloud-vault/client');c.setAutomaticUploads(value);setAutomatic(value);});}}/></label>
          {confirmRestore&&<section className="oc-panel" aria-label="Confirm restore"><h3>Restore saved app data?</h3><p>This replaces local records in {saved.join(', ')}. Local phone photos are not deleted. Existing native R2 backups are unchanged.</p><div className="oc-actions"><button className="oc-primary" disabled={busy} onClick={()=>void run(async()=>{const c=await import('@/lib/cloud-vault/client');await c.restoreSections(saved);await refresh();setConfirmRestore(false);setMessage('Saved app data restored.');})}>Restore saved data</button><button disabled={busy} onClick={()=>setConfirmRestore(false)}>Cancel</button></div></section>}
        </>}
        <button className="oc-text" disabled={busy} onClick={()=>void run(async()=>{const c=await import('@/lib/cloud-vault/client');const connected=c.getCloudLink()?.accountManaged;if(native)await signOutAtlas();else{const r=await fetch('/api/account/sign-out',{method:'POST',headers:{'X-Atlas-Account':'1'}});if(!r.ok)throw new Error('Sign-out did not finish.');}if(connected)c.disconnectCloud();setStatus({...status,account:null});setBackup(null);setConfirmRestore(false);})}><LogOut size={17}/> Sign out</button>
      </>}
      {busy&&<p role="status">Working… Keep Atlas open until this finishes.</p>}
      {message&&<p role="status">{message}</p>}
      {error&&<p role="alert">{error}</p>}
    </section>
    <Link className="aa-link" href="/secret/control-room?tab=storage"><span className="aa-icon"><Cloud size={21}/></span><span><strong>Cloud storage</strong><small>Trip photos, uploads and media recovery</small></span><ChevronRight size={20}/></Link>
    <p className="aa-note"><ShieldCheck size={16}/> Existing backups are preserved. Media recovery is separate from account backup.</p>
  </main>;
}
