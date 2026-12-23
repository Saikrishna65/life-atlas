import {Capacitor,registerPlugin} from "@capacitor/core";
import {financeAccount,isFinanceNative} from "../../account/finance-client";
import {isControlRestoreActive} from "../../control-room/maintenance";
import {financeInsight,type FinanceInsight} from "./assistantInsights";
import type {AssistantTone} from "./assistantReactions";
import type {IUnitOfWork,LedgerChange} from "../storage/interfaces";
export interface InsightSettings {enabled:boolean;tone:AssistantTone;details:boolean;granted:boolean}
export const financeInsightsNative=registerPlugin<{
 settings():Promise<InsightSettings>;
 configure(input:Omit<InsightSettings,"granted">):Promise<InsightSettings>;
 requestNotifications():Promise<InsightSettings>;
 post(input:FinanceInsight&{id:string}):Promise<{shown:boolean}>;
}>("FinanceInsights");
export const hasFinanceInsights=()=>isFinanceNative()&&Capacitor.isPluginAvailable("FinanceInsights");
export async function notifyNewFinanceTransactions(uow:IUnitOfWork,change:LedgerChange) {
 if(typeof window==="undefined"||!hasFinanceInsights()||isControlRestoreActive())return;
 const owner=financeAccount();if(!owner)return;
 const rows=change.transactions.filter(t=>t.after?.status==="posted"&&(!t.before||t.before.status==="pending"));
 if(!rows.length)return;
 const settings=await financeInsightsNative.settings();if(!settings.enabled||!settings.granted)return;
 const {transactions,categories}=await uow.readDashboardRecords();
 for(const row of rows){
  if(financeAccount()!==owner||isControlRestoreActive())return;
  const latest=transactions.find(t=>t.id===row.after!.id);
  if(!latest)continue;
  const insight=financeInsight(latest,transactions,categories,settings.tone);
  if(insight)await financeInsightsNative.post({id:latest.id,...insight});
 }
}
