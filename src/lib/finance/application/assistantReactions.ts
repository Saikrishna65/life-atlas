// Bundled, original copy. Never requires an AI call or transaction data outside the device.
export type AssistantTone = "professional" | "friendly" | "sarcastic" | "unfiltered";
export type SpendingKind = "budget-over" | "budget-near" | "frequent-purchase" | "large-purchase";
type PositiveKind = "salary" | "refund";
const reactions: Record<SpendingKind, Record<"sarcastic" | "unfiltered", readonly string[]>> = {
 "budget-over": {
  sarcastic: [
   "Your budget is fighting for its life.", "The budget called. It wants a word.",
   "Apparently the limit was a suggestion.", "Well, there goes the spending plan.",
   "Your wallet just filed a complaint.", "Congratulations on defeating your own budget.",
   "The spreadsheet is not impressed.", "Your budget deserves a day off.",
   "That spending limit was there for a reason.", "The budget has left the chat.",
   "Plot twist: the limit actually mattered.", "Time to give that category a timeout."
  ],
  unfiltered: [
   "Bro, what the fuck? The budget had one job.", "Damn, that budget took a beating.",
   "Fuck, the spending limit just got steamrolled.", "Shit, we crossed your own limit.",
   "Bro, the budget isn't a decorative fucking number.", "Damn it, give your wallet a break.",
   "What the fuck was the spending plan for?", "Shit, that category needs a timeout.",
   "Bro, that budget is absolutely fucked.", "Damn, the limit wasn't a dare.",
   "Fuck, let's stop the budget from bleeding further.", "Shit, your budget just rage-quit."
  ]
 },
 "budget-near": {
  sarcastic: [
   "Your budget is clearing its throat.", "Approaching the financial speed bump.",
   "That spending limit is looking awfully close.", "Your wallet requests a pit stop.",
   "The budget is sending a polite cease-and-desist.", "Easy there, spending champion.",
   "The finish line isn't a shopping target.", "Time to take your foot off the accelerator.",
   "Your budget is giving you the side-eye.", "We're getting a little too cozy with that limit.",
   "The budget would appreciate some breathing room.", "A friendly warning from your spreadsheet."
  ],
  unfiltered: [
   "Bro, slow the fuck down.", "Damn, that limit is getting close.",
   "Shit, the budget is running out of room.", "Don't turn a warning into a fucking emergency.",
   "Bro, give the spending a damn pause.", "That budget is sweating like hell.",
   "Fuck, we're getting close to the line.", "Easy, bro. The budget isn't infinite.",
   "Shit, let's leave some room for later.", "Damn, time to chill with the purchases.",
   "Bro, give the budget a little fucking breathing room.", "That limit is getting uncomfortably damn close."
  ]
 },
 "frequent-purchase": {
  sarcastic: [
   "Again, bro?", "Your wallet is developing a hobby.",
   "A recurring cameo from this category.", "Small purchases, impressive teamwork.",
   "Your wallet would like a coffee break.", "That category is getting quite a fan club.",
   "The little payments are forming an alliance.", "Is this category collecting loyalty points?",
   "Another episode of the same spending show.", "Your wallet is working overtime.",
   "Four purchases later, here we are.", "The sequel nobody's budget asked for."
  ],
  unfiltered: [
   "Again, bro? Damn.", "Small purchases add up, damn it.",
   "What the fuck, this category again?", "Bro, your wallet is working overtime.",
   "Shit, these little payments are putting in work.", "Damn, the spending sequel is already here.",
   "Bro, let that fucking category rest.", "Your wallet needs a damn vacation.",
   "Fuck, the small purchases are teaming up.", "Damn, give the checkout button a break.",
   "Shit, this category really likes repeat appearances.", "Bro, maybe skip the next damn impulse."
  ]
 },
 "large-purchase": {
  sarcastic: [
   "Your wallet felt that one.", "That purchase made quite an entrance.",
   "The budget just raised an eyebrow.", "Hope that came with a standing ovation.",
   "A substantial plot twist for your wallet.", "Your spreadsheet just paused for dramatic effect.",
   "That was no tiny little purchase.", "Big checkout energy, bro.",
   "The wallet requests a moment of silence.", "That receipt deserves its own spotlight.",
   "Tell me that was worth it, bro.", "Time for a quick spending reality check."
  ],
  unfiltered: [
   "Bro, that was a fucking big purchase.", "Damn, your wallet felt that one.",
   "Was that purchase worth the fucking dent?", "Shit, that receipt made an entrance.",
   "Bro, that's one hell of a checkout.", "Damn, I hope that was worth it.",
   "Fuck, that's a notable purchase.", "That was a big damn receipt, bro.",
   "Shit, give your wallet a moment.", "Bro, that spending had some fucking volume.",
   "Damn, let's not make that a habit.", "That checkout was loud as hell."
  ]
 }
};
const positives: Record<PositiveKind, readonly string[]> = {
 salary: ["Salary landed, bro.", "Payday unlocked.", "Hello, payday.", "Your payday has arrived.",
          "The wallet got some good news.", "Salary's in. Welcome back, money."],
 refund: ["Money came back!", "A little financial plot twist.", "Refund landed, bro.",
          "Money returning to base.", "Good news: refund received.", "The comeback is real."]
};
function pick(id:string, choices:readonly string[]) {
 let hash=2166136261;
 for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),16777619);
 return choices[(hash>>>0)%choices.length];
}
export function spendingReaction(id:string,kind:SpendingKind,tone:AssistantTone) {
 return tone==="sarcastic"||tone==="unfiltered"?pick(kind+":"+id,reactions[kind][tone]):null;
}
export function positiveReaction(id:string,kind:PositiveKind,tone:AssistantTone) {
 return tone==="professional"?null:pick(kind+":"+id,positives[kind]);
}
export const bundledReactionLines:readonly string[]=Object.freeze([...Object.values(reactions).flatMap(p=>[...p.sarcastic,...p.unfiltered]),...Object.values(positives).flat()]);
