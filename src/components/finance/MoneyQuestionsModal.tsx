"use client";
import {useState} from "react";
import {Modal} from "./FinanceDialog";
import {answerMoneyQuestion,type MoneyAnswer} from "@/lib/finance/application/moneyQuestions";
import type {Transaction,FinanceCategory} from "@/lib/finance/domain/models";
export default function MoneyQuestionsModal({onClose,transactions,categories}:{onClose:()=>void;transactions:Transaction[];categories:FinanceCategory[]}){
 const [question,setQuestion]=useState("");const [result,setResult]=useState<MoneyAnswer>();const ask=(q:string)=>{setQuestion(q);setResult(answerMoneyQuestion(q,transactions,categories));};
 return <Modal isOpen onClose={onClose} title="Ask My Money"><div className="space-y-4"><p>Ask a supported question about your recorded transactions. Calculations stay on this device.</p><div className="flex flex-wrap gap-2">{["How much did I spend this month?","Top merchants this month","Where did I overspend this week?","How much did I save last month?","Compare this month with last month"].map(q=><button key={q} className="af-text-button" onClick={()=>ask(q)}>{q}</button>)}</div><form onSubmit={e=>{e.preventDefault();if(question.trim())ask(question);}}><label className="block">Your question<input value={question} maxLength={160} onChange={e=>setQuestion(e.target.value)} placeholder="How much did I spend on groceries?"/></label><button disabled={!question.trim()} className="af-primary" type="submit">Ask</button></form>{result&&<section className="af-section" aria-live="polite"><p>{result.period} · {result.matchedTransactions} recorded transactions</p><p className="whitespace-pre-line">{result.answer}</p></section>}</div></Modal>;
}
