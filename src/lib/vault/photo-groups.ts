import type { SelectedMedia } from "../r2/types";
export interface PhotoMetadata { date?:string; latitude?:number; longitude?:number }
export interface TaggedPhoto extends SelectedMedia { metadata?:PhotoMetadata }
export interface SuggestedPhotoGroup { name:string; files:SelectedMedia[]; reason:string }
function validDate(value?:string){return value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:"";}
function gps(m?:PhotoMetadata):[number,number]|null{
 const a=m?.latitude,b=m?.longitude;
 return typeof a==="number"&&typeof b==="number"&&Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180?[a,b]:null;
}
function distance(a:[number,number],b:[number,number]){
 const rad=Math.PI/180,dLat=(b[0]-a[0])*rad,dLon=(b[1]-a[1])*rad;
 const h=Math.sin(dLat/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLon/2)**2;
 return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
/** Nearby photos on the same recorded day; no geocoding, invented place names or metadata persistence. */
export function suggestPhotoGroups(input:TaggedPhoto[]):SuggestedPhotoGroup[]{
 const groups:Array<SuggestedPhotoGroup&{date:string;anchor:[number,number]|null}>=[];
 const seen=new Set<string>();
 for(const photo of input.slice(0,20)){
  if(seen.has(photo.id)||!photo.persistent||!photo.mimeType.startsWith("image/"))continue;
  seen.add(photo.id);
  const date=validDate(photo.metadata?.date)||"",point=gps(photo.metadata);
  let group=groups.find(g=>g.date===date&&(point&&g.anchor?distance(point,g.anchor)<=1:!point&&!g.anchor));
  if(!group){
   const base=date||"Undated photos";
   group={name:base+(groups.some(g=>g.date===date)?" · "+(groups.filter(g=>g.date===date).length+1):""),files:[],reason:point?"Nearby GPS coordinates"+(date?" on the same photo date":""):date?"Same photo date; location unavailable":"Date and location unavailable",date,anchor:point};
   groups.push(group);
  }
  const {metadata:_,...file}=photo;group.files.push(file);
 }
 return groups.map(({name,files,reason})=>({name,files,reason}));
}
