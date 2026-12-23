import {AtlasNative,type VoiceDelivery} from "./native";
export type VoicePreference={voiceId:string;delivery:VoiceDelivery|"adaptive"};
const key="atlas-offline-voice-v1";
export const defaultVoice:VoicePreference={voiceId:"",delivery:"adaptive"};
export function validateVoicePreference(value:unknown):VoicePreference{
 if(!value||typeof value!=="object")return {...defaultVoice};
 const v=value as Partial<VoicePreference>;
 return {voiceId:typeof v.voiceId==="string"&&v.voiceId.length<=160?v.voiceId:"",delivery:["adaptive","neutral","warm","calm","playful","excited"].includes(v.delivery||"")?v.delivery!:"adaptive"};
}
export function loadFreeVoice():VoicePreference{
 try{return validateVoicePreference(JSON.parse(localStorage.getItem(key)||"null"));}catch{return {...defaultVoice};}
}
export function saveFreeVoice(pref:VoicePreference){
 try{localStorage.setItem(key,JSON.stringify(validateVoicePreference(pref)));}catch{/* preference remains usable for current preview */}
}
export function chooseDelivery(text:string):VoiceDelivery{
 if(/\b(sorry|don't worry|take your time|it's okay|i understand|i'm here)\b/i.test(text))return "calm";
 if(/\b(congratulations|well done|amazing|you did it|proud of you|hell yeah)\b/i.test(text))return "excited";
 if(/\b(bro|seriously|damn|what the fuck|nice try)\b/i.test(text))return "playful";
 return "warm";
}
/** Render chat formatting naturally without reading markdown syntax or exposing link URLs. */
export function speechText(text:string):string{
 return text.replace(/```[\s\S]*?```/g," Code is on screen. ")
  .replace(/\[([^\]\n]+)\]\(https?:\/\/[^)\s]+\)/g,"$1")
  .replace(/https?:\/\/[^\s]+/g,"link on screen")
  .replace(/^\s{0,3}(?:#{1,6}\s+|[-*+]\s+|>\s?)/gm,"")
  .replace(/(\*\*|__|`|~~)/g,"")
  .replace(/₹\s*([0-9][0-9,]*(?:\.[0-9]+)?)/g,"$1 rupees")
  .replace(/\n{2,}/g,". ").replace(/\n/g," ").replace(/\.\s*\./g,".").replace(/\s+/g," ").trim().slice(0,4000);
}
/** Voice synthesis is local only: no API key, network or paid fallback. */
export function speakFree(text:string,requestId?:string,options=loadFreeVoice(),override?:VoiceDelivery){
 return AtlasNative.speak({text:speechText(text),requestId,voiceId:options.voiceId,delivery:override||(options.delivery==="adaptive"?chooseDelivery(text):options.delivery)});
}
