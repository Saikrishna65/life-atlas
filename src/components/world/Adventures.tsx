"use client";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";
import { withAdventureCatalog, type AdventureTrip } from "@/lib/public-trips/adventures";
import { usePublicCatalog } from "./usePublicCatalog";
import { Modal } from "./primitives";
import "./adventures.css";

export function AdventureCollection({ trips }: { trips: AdventureTrip[] | null }) {
  const {catalog, error} = usePublicCatalog();
  const groups = withAdventureCatalog(trips ?? [], catalog);
  if (!groups.length && (!trips || error)) return <p className="world-empty">Adventures could not load. Please try again later.</p>;
  return <Adventures trips={groups}/>;
}

export default function Adventures({ trips, preview = false }: { trips: AdventureTrip[]; preview?: boolean }) {
  const [selection, setSelection] = useState<{ slug: string; id: string } | null>(null);
  const trip = trips.find(item => item.slug === selection?.slug);
  const current = trip?.moments.find(item => item.id === selection?.id);
  return <section id={preview ? "adventures" : undefined} className="atlas-adventures" aria-label="Adventures by trip">
    {preview && <header className="adventures-heading"><h2>Adventures</h2><Link href="/adventures">View all adventures <ArrowUpRight size={18}/></Link></header>}
    {trips.map((group, groupIndex) => <section key={group.slug} className="adventure-trip" aria-label={group.title}>
      <h3>{group.href ? <Link href={group.href}>{group.title}<ArrowUpRight size={16}/></Link> : group.title}</h3>
      <div className="adventure-grid">{group.moments.map((moment, index) => {
        const photo = moment.kind === "photo";
        const label = moment.place || group.title;
        const cover = moment.poster || (photo ? moment.url : undefined);
        return <button key={moment.id} className="adventure-moment"
          aria-label={`Open ${photo ? "photo" : "video"} ${index + 1} from ${label}`}
          onClick={() => setSelection({ slug: group.slug, id: moment.id })}>
          {cover && <Image src={cover} alt="" width={840} height={600} unoptimized loading={groupIndex === 0 && index === 0 ? "eager" : "lazy"}/>}
          {!cover && <video src={moment.url} muted playsInline preload="metadata" aria-hidden="true"/>}
          {!photo && <span className="adventure-play"><Play size={18} fill="currentColor"/></span>}
          {moment.place && <span className="adventure-location">{moment.place}</span>}
        </button>;
      })}</div>
    </section>)}
    {!trips.length && <p className="world-empty">My adventure photos and videos will appear here when I publish them.</p>}
    {current && trip && <Modal title={current.place || trip.title} onClose={() => setSelection(null)}>
      {current.kind === "video" ? <video className="adventure-view" src={current.url} poster={current.poster} controls playsInline autoPlay/> :
        <Image className="adventure-view" src={current.url} alt={`Adventure in ${current.place || trip.title}`} width={1600} height={1100} unoptimized/>}
      {trip.href && <Link className="adventure-trip-link" href={trip.href}>{trip.title} <ArrowUpRight size={16}/></Link>}
    </Modal>}
  </section>;
}
