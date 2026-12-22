/**
 * Local character-trigram nearest-neighbor classifier.
 * Reference examples are public merchant brand names and generic business descriptors,
 * not real transactions. Scores are similarity, not calibrated probabilities.
 * Classifier suggestions must never authorize automatic ledger entries.
 */
const examples: Record<string, string[]> = {
  cat_food_dining: ["swiggy", "zomato", "dominos", "pizza hut", "kfc", "mcdonalds", "starbucks", "haldirams", "bikanervala", "restaurant", "biryani house", "coffee cafe", "sweet shop", "food court"],
  cat_groceries: ["dmart", "reliance fresh", "more supermarket", "bigbasket", "blinkit", "zepto", "grocery store", "supermarket", "vegetable market", "kirana store", "milk dairy"],
  cat_transport: ["uber", "ola cabs", "rapido", "indian oil", "bharat petroleum", "hindustan petroleum", "delhi metro", "auto rickshaw", "fuel station", "petrol pump", "parking"],
  cat_travel: ["irctc", "makemytrip", "cleartrip", "indigo airlines", "air india", "redbus", "abhibus", "hotel booking", "flight tickets"],
  cat_shopping: ["amazon", "flipkart", "myntra", "ajio", "meesho", "decathlon", "croma", "reliance digital", "clothing store", "electronics shop", "footwear store"],
  cat_utilities: ["airtel", "jio recharge", "vodafone idea", "bsnl", "electricity bill", "water bill", "gas cylinder", "broadband recharge", "tata power", "indraprastha gas"],
  cat_health_medical: ["apollo pharmacy", "medplus", "tata 1mg", "netmeds", "practo", "fortis hospital", "medical store", "diagnostic laboratory", "dental clinic", "hospital"],
  cat_entertainment: ["netflix", "spotify", "youtube premium", "prime video", "jiohotstar", "bookmyshow", "pvr cinemas", "inox cinema", "movie tickets", "gaming subscription"],
};
function grams(s: string) {
  const compact = " " + s.replace(/[^a-z0-9]/g, "") + " ";
  return new Set(Array.from({length:Math.max(0,compact.length-2)},(_,i)=>compact.slice(i,i+3)));
}
const prototypes = Object.entries(examples).flatMap(([categoryId, names]) =>
  names.map(name=>({categoryId, name, grams:grams(name)})));
export interface MerchantPrediction {categoryId:string; similarity:number; example:string;}
export function classifyMerchant(normalized:string):MerchantPrediction|null {
  if (normalized.length < 5 || normalized.length > 100 || /\d{3,}/.test(normalized)) return null;
  const features=grams(normalized);
  if(features.size<4)return null;
  const best = new Map<string,MerchantPrediction>();
  for(const p of prototypes){
    let overlap=0; for(const f of features)if(p.grams.has(f))overlap++;
    const similarity=2*overlap/(features.size+p.grams.size);
    if(similarity>(best.get(p.categoryId)?.similarity??0))best.set(p.categoryId,{categoryId:p.categoryId,similarity,example:p.name});
  }
  const ranked=[...best.values()].sort((a,b)=>b.similarity-a.similarity);
  if(!ranked[0] || ranked[0].similarity<0.64 || ranked[0].similarity-(ranked[1]?.similarity??0)<0.15)return null;
  return ranked[0];
}
