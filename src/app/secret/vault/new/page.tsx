"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {ImagePlus,ArrowRight,MapPin} from "lucide-react";
import {useTripVault} from "@/lib/vault/useTripVault";
export default function NewTrip(){
 const router=useRouter(),{createTrip}=useTripVault();
 const [place,setPlace]=useState(""),[cover,setCover]=useState(""),[busy,setBusy]=useState(false),[reading,setReading]=useState(false),[problem,setProblem]=useState("");
 async function pick(file?:File){
  if(!file)return;
  setProblem("");setReading(true);
  try{
   if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)||file.size>8*1024*1024)throw Error("Choose a JPG, PNG, WebP or AVIF smaller than 8 MB.");
   const image=await createImageBitmap(file);try{const ratio=Math.min(1,1000/Math.max(image.width,image.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));const ctx=canvas.getContext("2d");if(!ctx)throw Error("Image preview unavailable.");ctx.drawImage(image,0,0,canvas.width,canvas.height);setCover(canvas.toDataURL("image/jpeg",.82));}finally{image.close();}
  }catch(e){setProblem(e instanceof Error?e.message:"Could not open the photo.");}finally{setReading(false);}
 }
 async function save(e:React.FormEvent){e.preventDefault();if(busy||reading||!place.trim())return;setBusy(true);setProblem("");try{const trip=await createTrip({title:place.trim(),destination:place.trim(),startDate:"",status:"DRAFT",travelStyle:"LEISURE",currency:"INR",budgetTotal:0,coverImage:cover||undefined});router.push(`/secret/vault/${trip.id}`);}catch{setProblem("Could not save this destination.");}finally{setBusy(false);}}
 return <section className="at-create"><h1>Save a <mark>place.</mark></h1><form className="at-glass at-form" onSubmit={save}>
 <label className="at-cover-picker">{cover?<img src={cover} alt="Selected cover"/>:<><ImagePlus size={35}/><span>Add a cover photo</span><small>Optional · kept on your device</small></>}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-label="Choose cover photo" onChange={e=>void pick(e.target.files?.[0])} disabled={busy||reading}/></label>
 {cover&&<button type="button" className="at-link" onClick={()=>setCover("")}>Remove cover</button>}
 <label>Destination<div className="at-field"><MapPin size={19}/><input required maxLength={150} value={place} onChange={e=>setPlace(e.target.value)} placeholder="e.g. Tirthan Valley"/></div></label>
 <p>Save it now. Add dates when you’re ready.</p><button className="at-primary" disabled={busy||reading||!place.trim()}>{busy?"Saving…":reading?"Opening photo…":"Save for later"}<ArrowRight size={20}/></button>{problem&&<p role="alert">{problem}</p>}
 </form></section>;
}
