"use client";
import {usePublicLoading} from "@/components/layout/PublicPageReady";
import HeroLogo from "@/components/home/HeroLogo";
import Link from "next/link";
import { navigationTypography as typography } from "@/lib/public-fonts";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, Search } from "lucide-react";
import { Modal } from "./primitives";
import "./world.css";
import "./observatory.css";
const links = [
  ["/explore", "Discover"],
  ["/trips", "Journeys"],
  ["/adventures", "Adventures"],
  ["/photography", "Frames & films"],
  ["/map", "The world"],
  ["/timeline", "Timeline"],
  ["/about", "About"],
];
export default function PublicHeader() {
  const publicLoading=usePublicLoading();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <header inert={publicLoading} aria-busy={publicLoading} className={`${typography.variable} world-nav is-visible public-header reference-world-nav`}>
        <button aria-label="Search the atlas" className="reference-nav-round" onClick={() => window.dispatchEvent(new Event("open-search"))}><Search size={17} /></button>
        <nav className="reference-nav-center" aria-label="Public navigation">
          <div className="reference-nav-pill">
            {[["/trips", "The journeys"], ["/places", "The places"], ["/photography", "Frames & films"]].map(([href, label]) => <Link prefetch={publicLoading?false:null} key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}
          </div>
          <Link prefetch={publicLoading?false:null} className="reference-nav-brand atlas-logo-brand" href="/" aria-label="Atlas home"><HeroLogo /></Link>
          <div className="reference-nav-pill">
            {[["/map", "The world"], ["/timeline", "My timeline"], ["/about", "The story"]].map(([href, label]) => <Link prefetch={publicLoading?false:null} key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}
          </div>
        </nav>
        <button aria-label="Open public navigation" className="reference-nav-round" onClick={() => setOpen(true)}><Menu size={17} /></button>
      </header>
      {open && (
        <Modal
          title="Explore the atlas"
          className="world-chapter-dialog public-navigation-dialog"
          onClose={() => setOpen(false)}
        >
          <nav className="public-menu">
            {[
              ...links,
              ["/food", "Food & places"],
              ["/cinema", "Cinema"],
              ["/experiences", "Experiences"],
            ].map(([href, label]) => (
              <Link prefetch={publicLoading?false:null} onClick={() => setOpen(false)} href={href} key={href}>
                {label}
                <ArrowUpRight size={23} />
              </Link>
            ))}
          </nav>
        </Modal>
      )}
    </>
  );
}
