"use client";
import type {ReactNode,CSSProperties} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {ArrowLeft,Mountain,Music,Sparkles,Settings,House,Map,Ticket,Wallet,CheckSquare,Images} from "lucide-react";
import "./trip-vault.css";
import "./atlas-trips.css";
import {LiveExpeditionProvider} from "@/lib/vault/useLiveExpedition";
export const tripTabs=[{key:"plan",label:"Plan",Icon:Map},{key:"bookings",label:"Bookings",Icon:Ticket},{key:"money",label:"Money",Icon:Wallet},{key:"checklist",label:"Checklist",Icon:CheckSquare},{key:"memories",label:"Memories",Icon:Images}];
export default function TripVaultFrame({children}:{children:ReactNode}){
 const path=usePathname(),match=path.match(/^\/secret\/vault\/([^/]+)(?:\/([^/]+))?/),id=match&&match[1]!=="new"?decodeURIComponent(match[1]):null,part=match?.[2]||"",home=path==="/secret"||path==="/secret/"||path==="/secret/vault"||path==="/secret/vault/";
 const modern=!part;
 if(!home&&!path.startsWith("/secret/vault"))return children;
 return <div className={`trip-voyage tv-discover ${modern?"at-immersive":"at-legacy"}`} data-trip-vault>
  {modern&&<div className="at-backdrop" aria-hidden="true" style={{"--at-backdrop-photo": "url(/images/world/mountains.webp)"} as CSSProperties}/>}
  <header className="at-appbar tv-appbar">
   {home?<Link className="at-brand" href="/secret/vault"><Mountain size={28}/><span>Atlas</span></Link>:<Link className="at-circle" aria-label="Back to trips" href={id&&part?`/secret/vault/${id}`:"/secret/vault"}><ArrowLeft size={21}/></Link>}
   <Link className="at-circle" aria-label={id&&part?"Trip overview":"Settings"} href={id&&part?`/secret/vault/${id}`:"/secret/control-room"}>{id&&part?<House size={20}/>:<Settings size={20}/>}</Link>
  </header>
  <main className={modern?"at-screen":"tv-screen tv-legacy"}>{id?<LiveExpeditionProvider key={id} tripId={id}>{children}</LiveExpeditionProvider>:children}</main>
  {home&&<nav className="at-nav" aria-label="Atlas navigation"><Link aria-current="page" href="/secret/vault"><Mountain size={20}/> Trips</Link><Link href="/secret/music"><Music size={20}/> Music</Link><Link href="/secret/atlas"><Sparkles size={20}/> Atlas AI</Link></nav>}
 </div>;
}
