// Kotak's transaction dates are Indian local calendar dates. Only parse an
// explicit "on <date>" field, never an arbitrary number or reference.
const MONTHS=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
const IST=330*60_000;
export function smsOccurrence(text:string, fallback:string):{occurredAt:string;dateOnly:boolean}{
 const fallbackTime=Date.parse(fallback);
 const match=/\bon\s+(\d{1,2})[-/ ](\d{1,2}|[A-Za-z]{3})[-/ ](\d{4}|\d{2})(?!\d)(?:\s+(?:at\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\b)?/i.exec(text);
 if(!match||!Number.isFinite(fallbackTime))return {occurredAt:fallback,dateOnly:false};
 const day=Number(match[1]), month=/^\d+$/.test(match[2])?Number(match[2])-1:MONTHS.indexOf(match[2].toLowerCase());
 const year=Number(match[3])+(match[3].length===2?2000:0);
 if(year<2000||month<0||month>11||day<1||day>31)return {occurredAt:fallback,dateOnly:false};
 const date=Date.UTC(year,month,day), d=new Date(date);
 if(d.getUTCMonth()!==month||d.getUTCDate()!==day||date>Date.parse(new Date(fallbackTime+IST).toISOString().slice(0,10)+"T00:00:00Z"))return {occurredAt:fallback,dateOnly:false};
 if(match[4]){
  let hour=Number(match[4]);const minute=Number(match[5]),second=Number(match[6]||0),meridiem=match[7]?.toUpperCase();
  if(meridiem){if(hour<1||hour>12)return {occurredAt:fallback,dateOnly:false};hour=hour%12+(meridiem==="PM"?12:0);}
  if(hour>23||minute>59||second>59)return {occurredAt:fallback,dateOnly:false};
  return {occurredAt:new Date(date+(hour*3600+minute*60+second)*1000-IST).toISOString(),dateOnly:false};
 }
 // Preserve the actual sent-time if the date agrees; otherwise store noon IST
 // as a date-only anchor and label it as time unknown in the transaction notes.
 if(new Date(fallbackTime+IST).toISOString().slice(0,10)===d.toISOString().slice(0,10))return {occurredAt:fallback,dateOnly:false};
 return {occurredAt:new Date(date+12*3600000-IST).toISOString(),dateOnly:true};
}
export function beforeSmsCaptureStart(occurredAt:string,dateOnly:boolean,start:number){
 const eventTime=Date.parse(occurredAt);
 if(!Number.isFinite(eventTime)||!Number.isFinite(start)||start<=0)return false;
 return dateOnly?new Date(eventTime+IST).toISOString().slice(0,10)<new Date(start+IST).toISOString().slice(0,10):eventTime<start;
}
