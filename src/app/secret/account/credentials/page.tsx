'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {CREDENTIAL_PROVIDERS,type CredentialProvider} from '@/lib/account/credential-fields';
import '@/components/control-room/control-room.css';
type Entry={provider:string;updatedAt:string};
async function request(action:string,provider?:CredentialProvider,fields?:Record<string,string>){
 const response=await fetch('/api/account/credentials',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Atlas-Account':'1'},body:JSON.stringify({action,provider,fields})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Vault unavailable.');
 return data;
}
export default function CredentialsPage(){
 const [entries,setEntries]=useState<Entry[]>([]),[provider,setProvider]=useState<CredentialProvider>('gemini');
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [restored,setRestored]=useState<Record<string,string>|null>(null);
 const form=useRef<HTMLFormElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const clearRestore=()=>{setRestored(null);if(timer.current){clearTimeout(timer.current);timer.current=null;}};
 async function refresh(){const data=await request('list');setEntries(data.credentials);setReady(true);}
 useEffect(()=>{let active=true;request('list').then(data=>{if(active){setEntries(data.credentials);setReady(true);}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;if(timer.current)clearTimeout(timer.current);};},[]);
 async function run(task:()=>Promise<void>){if(busy)return;setBusy(true);setError('');setNotice('');clearRestore();try{await task();}catch(e){setError(e instanceof Error?e.message:'Vault unavailable.');}finally{setBusy(false);}}
 const selected=CREDENTIAL_PROVIDERS[provider],saved=entries.some(e=>e.provider===provider);
 return <main className="oc-room" style={{maxWidth:760,margin:'0 auto',padding:'32px 20px 100px'}}>
  <Link href="/secret/account">← Backup &amp; Restore</Link>
  <h1 style={{fontSize:'clamp(28px,6vw,42px)',margin:'28px 0 12px'}}>Credential Vault</h1>
  <p>Keep your service keys encrypted in your Atlas account. Only restore a key when you need it.</p>
  {!ready?<section className="oc-panel"><p role="status">{error||'Checking your account…'}</p><Link className="oc-primary" href="/secret/account">Open account / sign in</Link></section>:<>
   <section className="oc-panel"><h2>Service credentials</h2>
    <div className="oc-actions" style={{flexWrap:'wrap'}}>{(Object.keys(CREDENTIAL_PROVIDERS) as CredentialProvider[]).map(id=><button type="button" key={id} className={provider===id?'oc-primary':'oc-secondary'} disabled={busy} onClick={()=>{clearRestore();form.current?.reset();setNotice('');setError('');setProvider(id);}}>{CREDENTIAL_PROVIDERS[id].label} · {entries.some(e=>e.provider===id)?'Saved':'Not saved'}</button>)}</div>
   </section>
   <section className="oc-panel"><h2>{selected.label}</h2>
    <form key={provider} ref={form} autoComplete="off" onSubmit={event=>{event.preventDefault();const values=Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>;void run(async()=>{await request('save',provider,values);form.current?.reset();await refresh();setNotice('Credential encrypted and saved.');});}}>
     {Object.entries(selected.fields).map(([key,label])=><label key={key} style={{display:'block',margin:'12px 0'}}>{label}<input name={key} type="password" required maxLength={2000} autoComplete="new-password" spellCheck={false} disabled={busy} style={{display:'block',width:'100%',padding:12,marginTop:6,borderRadius:8,border:'1px solid #6b7280',background:'transparent',color:'inherit'}}/></label>)}
     <button className="oc-primary" disabled={busy} type="submit">{saved?'Replace saved credential':'Encrypt and save'}</button>
    </form>
    {saved&&<div className="oc-actions" style={{marginTop:16}}><button className="oc-secondary" disabled={busy} onClick={()=>void run(async()=>{const data=await request('restore',provider);setRestored(data.fields);timer.current=setTimeout(()=>setRestored(null),60000);})}>Restore credential</button><button disabled={busy} onClick={()=>{if(window.confirm('Remove this saved credential? It will not revoke the provider key.'))void run(async()=>{await request('remove',provider);await refresh();setNotice('Removed saved credential.');});}}>Remove</button></div>}
    {restored&&<section className="oc-panel"><p>Restored for 60 seconds on this device. Copy only to the intended service settings.</p>{Object.entries(restored).map(([key,value])=><div key={key} style={{margin:'8px 0'}}><span>{key}</span> <button onClick={()=>void navigator.clipboard.writeText(value).then(()=>setNotice('Copied. Clear your clipboard after use.')).catch(()=>setError('Clipboard unavailable.'))}>Copy</button></div>)}<button onClick={clearRestore}>Hide restored values</button></section>}
    {busy&&<p role="status">Working…</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
   </section>
   <p>Keys are never included in Finance backups or APK files. Restore them here after signing in; native service settings are separate.</p>
  </>}
 </main>;
}
