"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowUp, Sparkles, ShieldCheck, MessageCircle, RotateCcw} from "lucide-react";
import {Modal} from "./FinanceDialog";
import FinanceInsightSettings from "./FinanceInsightSettings";
import {financeAccount,financeAccountHeaders,isFinanceNative} from "@/lib/account/finance-client";
import {computeCashFlow} from "@/lib/finance/domain/ledger";
import {answerMoneyQuestion,type MoneyAnswer} from "@/lib/finance/application/moneyQuestions";
import type {Transaction,FinanceCategory} from "@/lib/finance/domain/models";
type Exchange={id:number;question:string;result:MoneyAnswer};
const suggestions=["How much did I spend this month?","Top merchants this month","Where did I overspend this week?","How much did I save last month?","Compare this month with last month"];
export default function MoneyQuestionsModal({onClose,transactions,categories}:{onClose:()=>void;transactions:Transaction[];categories:FinanceCategory[]}){
 const [commentary,setCommentary]=useState(""),[cloudBusy,setCloudBusy]=useState(false);
 const [question,setQuestion]=useState("");const [messages,setMessages]=useState<Exchange[]>([]);const last=useRef<HTMLDivElement>(null);const nextId=useRef(0);
 const ask=(input:string)=>{const q=input.trim();if(!q)return;const result=answerMoneyQuestion(q,transactions,categories);setMessages(prev=>[...prev,{id:++nextId.current,question:q,result}].slice(-30));setQuestion("");};
 const askPrivate=async()=>{
  const current=messages.at(-1);if(!current||cloudBusy)return;
  if(isFinanceNative()&&!financeAccount()){setCommentary("Sign in to Finance before using private AI.");return;}
  if(!window.confirm("Send the current question and this month's total income and expenses to CompactifAI for commentary? No transaction list or SMS is sent. API charges may apply."))return;
  const start=new Date();start.setDate(1);start.setHours(0,0,0,0);
  const flow=computeCashFlow(transactions.filter(t=>t.currency==="INR"&&t.status==="posted"&&!t.reviewRequired&&Date.parse(t.occurredAt)>=+start&&Date.parse(t.occurredAt)<=Date.now()),new Set(categories.filter(c=>c.type==="transfer").map(c=>c.id)));
  setCloudBusy(true);setCommentary("");
  try{
   const response=await fetch("/api/account/ai",{method:"POST",headers:{"Content-Type":"application/json","X-Atlas-Account":"1",...financeAccountHeaders()},body:JSON.stringify({task:"finance",consent:"compactifai-v1",text:current.question,totals:{income:flow.totalIncomePaise,expense:flow.totalExpensesPaise}}),signal:AbortSignal.timeout(25000)});
   if(!response.ok)throw Error();const data=await response.json();setCommentary(data.provider==="carina"?data.answer:"Private AI unavailable.");
  }catch{setCommentary("Private AI unavailable. Local calculations are unchanged.");}finally{setCloudBusy(false);}
 };
 useEffect(()=>{if(messages.length)last.current?.scrollIntoView({block:"nearest",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});},[messages]);
 return <Modal isOpen onClose={onClose} title="Ask My Money" subtitle="Private, on-device spending insights">
  <div className="finance-chat">
   {!messages.length?<div className="finance-chat-intro"><span><Sparkles size={26}/></span><h3>What would you like to know?</h3><p>Ask about spending, income, merchants or your recorded cash flow.</p></div>:<div className="finance-chat-top"><span><ShieldCheck size={15}/> Calculated on your device</span><button onClick={()=>setMessages([])} aria-label="Clear conversation"><RotateCcw size={16}/> Clear</button></div>}
   <div className="finance-chat-history" role="log" aria-label="Money questions conversation" aria-live="polite">
   {messages.map(m=><div className="finance-chat-exchange" key={m.id}><div className="finance-chat-user">{m.question}</div><div className="finance-chat-answer"><Sparkles size={17}/><div><p>{m.result.answer}</p><small>{m.result.period} · {m.result.matchedTransactions} recorded transactions</small></div></div></div>)}
   <div ref={last}/>
   </div>
   <div className="finance-chat-prompts" aria-label="Suggested questions">{suggestions.map(q=><button key={q} type="button" onClick={()=>ask(q)}><MessageCircle size={14}/>{q}</button>)}</div>
   <form className="finance-chat-composer" onSubmit={e=>{e.preventDefault();ask(question);}}><label className="sr-only" htmlFor="finance-chat-question">Your question</label><input id="finance-chat-question" value={question} maxLength={160} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about your spending…"/><button type="submit" disabled={!question.trim()} aria-label="Send question"><ArrowUp size={21}/></button></form>
   {messages.length>0&&<button type="button" disabled={cloudBusy} onClick={()=>void askPrivate()}>{cloudBusy?"Getting commentary…":"Ask Carina for private commentary"}</button>}
   {commentary&&<div className="finance-chat-answer" role="status"><div><p>{commentary}</p><small>Optional AI commentary · local ledger remains authoritative</small></div></div>}
   <FinanceInsightSettings/><p className="finance-chat-foot"><ShieldCheck size={14}/> Calculations stay offline. Cloud commentary is optional; no raw SMS is sent.</p>
  </div>
 </Modal>;
}
