"use client";
import {usePublicLoading} from "@/components/layout/PublicPageReady";
import HeroLogo from "@/components/home/HeroLogo";
import Link from "next/link";
import { navigationTypography as typography } from "@/lib/public-fonts";
import { useEffect, useState,useMemo } from "react";
import { ArrowUpRight, Search, Menu } from "lucide-react";
import { useLenis } from "lenis/react";
import { Modal } from "./primitives";
import { navigateChapter, returnToDoor } from "./navigation";
export const chapters = [
  ["observatory", "The Observatory"],
  ["collected-moments", "Life, collected"],
  ["people", "People & moments"],
  ["adventures", "Adventures"],
  ["memories", "The Trip Archive"],
  ["beyond", "The Beyond"],
];
export default function WorldNavigation({showAdventures=false,showPeople=true,showRibbon=true}:{showAdventures?:boolean;showPeople?:boolean;showRibbon?:boolean}={}) {
  const chapterList=useMemo(()=>chapters.filter(([id])=>(id!=="adventures"||showAdventures)&&(id!=="people"||showPeople)&&(id!=="collected-moments"||showRibbon)),[showAdventures,showPeople,showRibbon]);
  const publicLoading=usePublicLoading();
  const [active, setActive] = useState("observatory");
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const lenis = useLenis();
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("atlas-navigation-open", { detail: open }));
    return () => { window.dispatchEvent(new CustomEvent("atlas-navigation-open", { detail: false })); };
  }, [open]);
  useEffect(() => {
    const root = document.getElementById("living-world");
    if (!root) return;
    // IntersectionObserver percentage margins resolve against width. Use actual
    // viewport heights so chapter visibility also works on ultrawide displays.
    let visibility: IntersectionObserver;
    let observer: IntersectionObserver;
    const connect = () => {
      visibility?.disconnect();
      observer?.disconnect();
      const height = window.innerHeight;
      visibility = new IntersectionObserver(
        ([entry]) => setVisible(entry.isIntersecting),
        { threshold: 0, rootMargin: `0px 0px ${100 - height}px 0px` },
      );
      visibility.observe(root);
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) setActive(entry.target.id);
        },
        { rootMargin: `-${height * 0.15}px 0px -${height * 0.55}px 0px` },
      );
      observeChapters();
    };
    const observeChapters = () =>
      chapterList.forEach(([id]) => {
        const e = document.getElementById(id);
        if (e) observer.observe(e);
      });
    connect();
    window.addEventListener("resize", connect);
    const mutation = new MutationObserver(observeChapters);
    mutation.observe(root, { childList: true, subtree: true });
    return () => {
      window.removeEventListener("resize", connect);
      visibility.disconnect();
      observer.disconnect();
      mutation.disconnect();
    };
  }, [chapterList]);
  const navigate = (id: string) => {
    setOpen(false);
    if (id !== "top") {
      void navigateChapter(id, lenis);
      return;
    }
    returnToDoor(lenis, 1.4);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      <a className="world-skip" href="#observatory">
        Skip to the journeys
      </a>
      <nav
        aria-label="World chapters" inert={publicLoading} aria-busy={publicLoading}
        data-scene={visible ? active : "hero"}
        className={`${typography.variable} world-nav reference-world-nav is-visible`}
      >
        <button className="reference-nav-round" aria-label="Search the atlas" onClick={() => window.dispatchEvent(new Event("open-search"))}>
          <Search size={17} />
        </button>
        <div className="reference-nav-center">
          <div className="reference-nav-pill">
            <Link prefetch={publicLoading?false:null} href="/trips">The journeys</Link>
            <Link prefetch={publicLoading?false:null} href="/places">The places</Link>
            <Link prefetch={publicLoading?false:null} href="/photography">Frames &amp; films</Link>
          </div>
          <button className="reference-nav-brand" aria-label="Atlas home" onClick={() => navigate("top")}>
            <HeroLogo />
          </button>
          <div className="reference-nav-pill">
            <button onClick={() => navigate("observatory")}>The world</button>
            <Link prefetch={publicLoading?false:null} href="/timeline">Our timeline</Link>
            <Link prefetch={publicLoading?false:null} href="/about">The story</Link>
          </div>
        </div>
        <button className="reference-nav-round" aria-label="The atlas" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="world-chapter-menu">
          <Menu size={17} />
        </button>
      </nav>
      {open && (
        <Modal
          title="Where shall we go?"
          className="world-chapter-dialog"
          onClose={() => setOpen(false)}
        >
          <div className="world-chapter-menu" id="world-chapter-menu">
            {chapterList.map(([id, label], i) => (
              <button key={id} onClick={() => navigate(id)}>
                <small>0{i + 2}</small>
                <span>{label}</span>
                <ArrowUpRight size={20} />
              </button>
            ))}
            {!showAdventures && <Link href="/adventures" onClick={() => setOpen(false)}>Adventures <ArrowUpRight size={18}/></Link>}
            <p>Take the long way. There’s no wrong turn.</p>
          </div>
        </Modal>
      )}
      <aside
        className={`world-progress ${visible ? "is-visible" : ""}`}
        aria-label="Current chapter"
        data-scene={active}
      >
        <span>
          {String(chapterList.findIndex(([id]) => id === active) + 2).padStart(
            2,
            "0",
          )}
        </span>
        <div>
          {chapterList.map(([id, label]) => (
            <button
              key={id}
              aria-label={`Go to ${label}`}
              aria-current={active === id ? "location" : undefined}
              onClick={() => navigate(id)}
            />
          ))}
        </div>
        <span>{String(chapterList.length + 1).padStart(2, "0")}</span>
      </aside>
    </>
  );
}
