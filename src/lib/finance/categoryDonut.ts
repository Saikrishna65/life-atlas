import type {CategoryComparison} from "./categoryComparison";

/** A donut can only show non-negative sectors. Negative refund offsets stay separate. */
export function categoryDonut(rows: Pick<CategoryComparison,"id"|"name"|"currentPaise">[], maxSlices=6) {
  const positive=rows.filter(row=>row.currentPaise>0).sort((a,b)=>b.currentPaise-a.currentPaise||a.id.localeCompare(b.id));
  const total=positive.reduce((sum,row)=>sum+row.currentPaise,0);
  const offsets=rows.filter(row=>row.currentPaise<0).reduce((sum,row)=>sum+row.currentPaise,0);
  const limit=Math.max(2,Math.floor(maxSlices));
  const primary=positive.length>limit?positive.slice(0,limit-1):positive;
  const tail=positive.slice(primary.length);
  const slices: {id:string|null;name:string;currentPaise:number;share:number}[]=primary.map(row=>({...row,share:row.currentPaise/total*100}));
  if(tail.length){const amount=tail.reduce((sum,row)=>sum+row.currentPaise,0);slices.push({id:null,name:"Other categories",currentPaise:amount,share:amount/total*100});}
  return {total,offsets,net:total+offsets,slices};
}
