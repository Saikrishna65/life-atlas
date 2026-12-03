"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { R2, storageError } from "@/lib/r2/native";
import type { CollectionPage, SmartCollection } from "@/lib/gallery/collections";
import GalleryAlbumPicker from "./GalleryAlbumPicker";
import GalleryCollectionCover from "./GalleryCollectionCover";
import "./smart-collections.css";

/** Albums are hand curated. Photo analysis is no longer part of this workspace. */
export default function GallerySmartCollections({
  revision,
  onOpen,
  onChanged,
}: {
  revision: number;
  onOpen: (collection: SmartCollection) => void;
  onChanged: () => void;
}) {
  const [albums, setAlbums] = useState<SmartCollection[]>([]);
  const [cursor, setCursor] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newAlbum, setNewAlbum] = useState(false);
  const request = useRef(0);
  const sentinel = useRef<HTMLDivElement>(null);
  const load = useCallback(async (next = "", append = false) => {
    const token = ++request.current;
    setLoading(true);
    setError("");
    try {
      const page: CollectionPage = await R2.getGalleryCollections({kind: "albums", cursor: next});
      if (token !== request.current) return;
      setAlbums((old) => append ? [...old, ...page.collections] : page.collections);
      setCursor(page.complete ? "" : page.cursor);
    } catch (cause) {
      if (token === request.current) setError(storageError(cause));
    } finally {
      if (token === request.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    return () => { request.current++; };
  }, [load, revision]);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !cursor || loading) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void load(cursor, true);
    }, {rootMargin: "160px"});
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, loading, load]);
  const edit = async (action: Parameters<typeof R2.editGalleryAlbum>[0]) => {
    setBusy(true);
    setError("");
    try {
      await R2.editGalleryAlbum(action);
      onChanged();
      await load();
    } catch (cause) {
      setError(storageError(cause));
    } finally {
      setBusy(false);
    }
  };
  return <section className="gsmart" aria-label="My albums">
    <div className="gsmart-intro"><h2>My albums</h2><p>Albums you create. Your originals stay in their folders.</p></div>
    <div className="gsmart-tools">
      <button disabled={loading || busy} onClick={() => void load()}><RefreshCw size={16}/> Refresh</button>
      <button onClick={() => setNewAlbum(true)}>Create album</button>
      <button disabled={busy} onClick={() => void edit({action: "restore-hidden"})}>Restore hidden albums</button>
    </div>
    {error && <p role="alert" className="gsmart-error">{error}</p>}
    {loading && !albums.length && <p role="status">Opening albums…</p>}
    {!loading && !albums.length && <div className="gsmart-empty"><h3>Make it yours.</h3><p>Create an album, then add photos or videos from your phone.</p></div>}
    <div className="gsmart-grid">{albums.map((album) => <article key={album.id}>
      <button className="gsmart-card" aria-label={`Open ${album.title}`} onClick={() => onOpen(album)}>
        <GalleryCollectionCover mediaId={album.coverId}/>
        <span className="gsmart-card-caption"><strong>{album.title}</strong><small>{album.count} {album.count === 1 ? "item" : "items"}</small><span>{album.subtitle}</span></span>
      </button>
      <div className="gsmart-album-controls">
        <button disabled={busy} onClick={() => void edit({action: "hide", id: album.id})}>Hide</button>
        <button disabled={busy} onClick={() => {
          const name = window.prompt("Album name", album.title);
          if (name?.trim()) void edit({action: "rename", id: album.id, name});
        }}>Rename</button>
        <button disabled={busy} aria-label={`Move ${album.title} earlier`} onClick={() => void edit({action: "move", id: album.id, direction: -1})}>↑</button>
        <button disabled={busy} aria-label={`Move ${album.title} later`} onClick={() => void edit({action: "move", id: album.id, direction: 1})}>↓</button>
        <button disabled={busy} onClick={() => {
          if (window.confirm("Delete this album? Your photos and videos remain.")) void edit({action: "delete", id: album.id});
        }}>Delete</button>
      </div>
    </article>)}</div>
    {cursor && <div ref={sentinel}><button disabled={loading} onClick={() => void load(cursor, true)}>Load more albums</button></div>}
    {newAlbum && <GalleryAlbumPicker ids={[]} onClose={() => setNewAlbum(false)} onSaved={() => {
      setNewAlbum(false);
      onChanged();
      void load();
    }}/>}
  </section>;
}
