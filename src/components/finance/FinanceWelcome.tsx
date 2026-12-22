"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Wallet, ShieldCheck, RefreshCw, Wifi, TrendingUp } from "lucide-react";
import { App } from "@capacitor/app";
import { beginFinanceSignIn, completeFinanceSignIn, financeLoginPending } from "@/lib/account/finance-client";
import "./finance-welcome.css";

export default function FinanceWelcome({ onComplete }: { onComplete: () => void }) {
  const [pending,setPending]=useState(financeLoginPending);
  const [starting,setStarting]=useState(false);
  const [online,setOnline]=useState(()=>navigator.onLine!==false);
  const [error,setError]=useState("");
  const callback=useRef(onComplete);
  useEffect(()=>{callback.current=onComplete;},[onComplete]);
  useEffect(()=>{
    let alive=true,checking=false;
    const check=async()=>{
      if(!alive||checking)return;
      setOnline(navigator.onLine!==false);
      const waiting=financeLoginPending();
      setPending(waiting);
      if(!waiting||navigator.onLine===false||document.hidden)return;
      checking=true;
      try{
        if(await completeFinanceSignIn()){
          if(alive){setPending(false);setError("");callback.current();}
        }
      }catch(e){if(alive)setError(e instanceof Error?e.message:"Could not complete sign-in. Try again.");}
      finally{checking=false;}
    };
    const timer=setInterval(()=>void check(),2200);
    const resume=()=>void check();
    const listener=App.addListener("appStateChange",({isActive})=>{if(isActive)resume();});
    for(const name of ["focus","online","offline","atlas-finance-account"])window.addEventListener(name,resume);
    document.addEventListener("visibilitychange",resume);
    void check();
    return()=>{
      alive=false;clearInterval(timer);
      for(const name of ["focus","online","offline","atlas-finance-account"])window.removeEventListener(name,resume);
      document.removeEventListener("visibilitychange",resume);
      void listener.then(subscription=>subscription.remove());
    };
  },[]);
  const start=async()=>{
    if(starting)return;
    if(navigator.onLine===false){setError("Connect to the internet to sign in for the first time.");return;}
    setStarting(true);setError("");
    try{await beginFinanceSignIn();setPending(financeLoginPending());}
    catch(e){setError(e instanceof Error?e.message:"Could not open Google sign-in.");}
    finally{setStarting(false);}
  };
  return <main className="finance-welcome">
    <header className="fw-brand"><span className="fw-logo"><Wallet size={23} strokeWidth={1.8}/></span><span>Atlas Finance</span></header>
    <div className="fw-art" aria-hidden="true">
      <div className="fw-orbit fw-orbit-one"/><div className="fw-orbit fw-orbit-two"/><div className="fw-orbit fw-orbit-three"/>
      <div className="fw-card-scene">
        <div className="fw-illustration-card fw-card-back">
          <div className="fw-card-top"><span>atlas.</span><Wifi size={21}/></div><div className="fw-card-chip"/>
          <div className="fw-card-number"><i/><i/><i/></div><div className="fw-card-foot"><span>••••</span><span>FINANCE</span></div>
        </div>
        <div className="fw-illustration-card fw-card-main">
          <div className="fw-card-top"><span>atlas.</span><Wifi size={21}/></div><div className="fw-card-chip"/>
          <div className="fw-card-number"><i/><i/><i/></div><div className="fw-card-foot"><span>PERSONAL</span><span className="fw-card-emblem"><i/><i/></span></div>
        </div>
        <div className="fw-mini-card"><TrendingUp size={23}/><div><i/><i/></div></div>
      </div>
    </div>
    <section className="fw-content">
      <h1>Your money.<br/>Your <em>rules.</em></h1>
      <p>See where your money goes. Take control of what comes next.</p>
      <button type="button" className="fw-google" onClick={()=>void start()} disabled={starting||!online}>
        <span className="fw-google-mark" aria-hidden="true">G</span><span>{starting?"Opening Google…":pending?"Open Google sign-in again":"Continue with Google"}</span><span className="fw-arrow"><ArrowRight size={24}/></span>
      </button>
      {pending&&<div className="fw-status" role="status"><RefreshCw size={16}/> Finish signing in in your browser, then return here.</div>}
      {!online&&<p className="fw-status" role="status">You're offline. Connect to the internet to sign in. After setup, Finance works offline.</p>}
      {error&&<p className="fw-error" role="alert">{error}</p>}
      <div className="fw-privacy"><ShieldCheck size={15}/><span>Private, offline-first. No recovery code needed.</span></div>
    </section>
  </main>;
}
