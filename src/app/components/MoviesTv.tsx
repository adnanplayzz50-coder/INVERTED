"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Film, Tv, ShieldCheck, Play, X, Clapperboard, Search } from "lucide-react";

type Kind = "movie" | "tv";
type FeedItem = { imdb_id?: string; tmdb_id?: string; quality?: string; title?: string };
type Selected = { id: string; kind: Kind; title: string };

export default function MoviesTv() {
  const [kind, setKind] = useState<Kind>("movie");
  const [items, setItems] = useState<FeedItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(100);
  const [catalogueProgress, setCatalogueProgress] = useState(0);
  const [catalogueTotalPages, setCatalogueTotalPages] = useState(0);
  const loadGeneration = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Selected | null>(null);
  const [season, setSeason] = useState("1");
  const [episode, setEpisode] = useState("1");
  const [streamUrl, setStreamUrl] = useState("");
  const [playerError, setPlayerError] = useState("");
  const [playerLoading, setPlayerLoading] = useState(false);

  async function loadEntireCatalogue(nextKind: Kind) {
    const generation = ++loadGeneration.current;
    setLoading(true);
    setError("");
    setItems([]);
    setCatalogueProgress(0);
    setCatalogueTotalPages(0);

    try {
      const fetchPage = async (pageNumber: number) => {
        const response = await fetch(`/api/vidsrc?type=${nextKind}&page=${pageNumber}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `Could not load catalogue page ${pageNumber}.`);
        return data as { results?: FeedItem[]; pages?: number };
      };

      const firstPage = await fetchPage(1);
      if (generation !== loadGeneration.current) return;
      const totalPages = Math.max(1, Number(firstPage.pages) || 1);
      const firstResults = Array.isArray(firstPage.results) ? firstPage.results : [];
      setItems(firstResults);
      setCatalogueProgress(1);
      setCatalogueTotalPages(totalPages);

      // Load every page in small batches to avoid flooding the feed provider.
      const batchSize = 8;
      for (let first = 2; first <= totalPages; first += batchSize) {
        const pageNumbers = Array.from(
          { length: Math.min(batchSize, totalPages - first + 1) },
          (_, index) => first + index
        );
        const batch = await Promise.all(pageNumbers.map(fetchPage));
        if (generation !== loadGeneration.current) return;
        const batchItems = batch.flatMap(pageData =>
          Array.isArray(pageData.results) ? pageData.results : []
        );
        setItems(current => {
          const seen = new Set(current.map(item => item.imdb_id || item.tmdb_id).filter(Boolean));
          return [...current, ...batchItems.filter(item => {
            const id = item.imdb_id || item.tmdb_id;
            if (!id || seen.has(id)) return false;
            seen.add(id);
            return true;
          })];
        });
        setCatalogueProgress(Math.min(totalPages, first + pageNumbers.length - 1));
      }
    } catch (err) {
      if (generation === loadGeneration.current) {
        setError(err instanceof Error ? err.message : "Could not load the complete catalogue.");
      }
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }

  useEffect(() => { void loadEntireCatalogue("movie"); }, []);

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const filteredItems = normalizedQuery
    ? items.filter(item => {
        const title = item.title || "";
        const ids = [item.imdb_id, item.tmdb_id].filter(Boolean).join(" ");
        return `${title} ${ids}`.toLocaleLowerCase().includes(normalizedQuery);
      })
    : items;
  const visibleItems = filteredItems.slice(0, visibleCount);

  function changeKind(next: Kind) {
    setKind(next);
    setSelected(null);
    setStreamUrl("");
    void loadEntireCatalogue(next);
  }

  async function play(kindToPlay: Kind, id: string, s?: string, e?: string) {
    setPlayerLoading(true);
    setPlayerError("");
    setStreamUrl("");
    try {
      const response = await fetch("/api/vidsrc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: kindToPlay, id, season: s, episode: e })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to prepare this player.");
      setStreamUrl(data.embedUrl);
    } catch (err) {
      setPlayerError(err instanceof Error ? err.message : "Unable to load this player.");
    } finally {
      setPlayerLoading(false);
    }
  }

  function choose(item: FeedItem) {
    const id = item.imdb_id || item.tmdb_id;
    if (!id) return;
    const title = item.title || (item.imdb_id ? `IMDb ${item.imdb_id}` : `TMDB ${item.tmdb_id}`);
    setPlayerError("");
    setStreamUrl("");
    setSelected({ id, kind, title });
    if (kind === "movie") void play("movie", id);
  }

  function submitEpisode(event: FormEvent) {
    event.preventDefault();
    if (!selected || selected.kind !== "tv") return;
    void play("tv", selected.id, season, episode);
  }

  return (
    <section className="fade-in">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-[10px] font-bold tracking-widest text-red-300"><Clapperboard size={13}/> CINEMA</div>
          <h1 className="text-3xl font-bold">Movies &amp; TV</h1>
          <p className="mt-2 text-sm text-zinc-500">Latest titles supplied directly by Vidsrc. No TMDB API key required.</p>
        </div>
        <div className="flex rounded-xl border border-white/10 bg-white/[.03] p-1">
          <button onClick={() => changeKind("movie")} className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm ${kind === "movie" ? "bg-red-500/15 text-red-300" : "text-zinc-400"}`}><Film size={16}/> Movies</button>
          <button onClick={() => changeKind("tv")} className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm ${kind === "tv" ? "bg-red-500/15 text-red-300" : "text-zinc-400"}`}><Tv size={16}/> Series</button>
        </div>
      </div>

      <div className="surface mb-5 flex items-center gap-3 p-4 text-sm text-zinc-400">
        <ShieldCheck size={18} className="shrink-0 text-emerald-400"/>
        <span>Vidsrc full catalogue · All available {kind === "movie" ? "movies" : "series"} · Popup and top-navigation restrictions are enabled in the player.</span>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
      <div className="surface mb-4 flex items-center gap-3 px-4 py-3 focus-within:border-red-500/40">
        <Search size={18} className="shrink-0 text-zinc-500"/>
        <input
          type="search"
          value={searchQuery}
          onChange={event => setSearchQuery(event.target.value)}
          placeholder={`Search ${kind === "movie" ? "movies" : "series"} by title or ID…`}
          aria-label={`Search ${kind === "movie" ? "movies" : "series"}`}
          className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-zinc-600"
        />
        {searchQuery && <button type="button" onClick={() => setSearchQuery("")} className="text-xs text-zinc-500 hover:text-white">Clear</button>}
      </div>
      {loading ? <div className="surface p-10 text-center text-sm text-zinc-400">Loading full {kind === "movie" ? "movie" : "series"} catalogue… {catalogueProgress}{catalogueTotalPages ? ` / ${catalogueTotalPages} pages` : " · discovering total pages"}</div> :
        filteredItems.length ? <>
          <p className="mb-3 text-xs text-zinc-500">{normalizedQuery ? `${filteredItems.length} matching title${filteredItems.length === 1 ? "" : "s"} across the full catalogue` : `${items.length} titles in the full catalogue`}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map((item, index) => {
              const id = item.imdb_id || item.tmdb_id || `unknown-${index}`;
              const title = item.title || (item.imdb_id ? `IMDb ${item.imdb_id}` : item.tmdb_id ? `TMDB ${item.tmdb_id}` : "Untitled");
              return <button key={id + "-" + index} onClick={() => choose(item)} disabled={!item.imdb_id && !item.tmdb_id} className="surface flex min-w-0 items-center gap-3 p-4 text-left transition hover:border-red-500/40 disabled:opacity-40">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-300">{kind === "movie" ? <Film size={20}/> : <Tv size={20}/>}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{title}</span><span className="mt-1 block text-xs text-zinc-500">{item.imdb_id || item.tmdb_id || "No supported ID"}</span></span>
                <span className="shrink-0 rounded-md bg-white/5 px-2 py-1 text-[10px] text-zinc-400">{item.quality || "Vidsrc"}</span>
                <Play size={15} className="shrink-0 text-red-300"/>
              </button>;
            })}
          </div>
          {visibleItems.length < filteredItems.length && <button onClick={() => setVisibleCount(count => count + 100)} className="btn-primary mx-auto mt-6 block">Show more results ({filteredItems.length - visibleItems.length} remaining)</button>}
        </> : <div className="surface p-10 text-center text-sm text-zinc-500">{normalizedQuery ? `No matches across the ${items.length} catalogue titles.` : "Vidsrc did not return any titles for this feed."}</div>
      }

      {selected && <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-3 backdrop-blur-sm sm:p-8" onClick={() => {setSelected(null);setStreamUrl("");}}>
        <div className="mx-auto my-5 max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-[#101219]" onClick={event => event.stopPropagation()}>
          <div className="flex items-center gap-3 border-b border-white/10 p-4"><div className="min-w-0 flex-1"><p className="text-xs font-bold tracking-widest text-red-300">{selected.kind === "movie" ? "MOVIE PLAYER" : "SERIES PLAYER"}</p><h2 className="truncate text-lg font-bold">{selected.title}</h2></div><button onClick={() => {setSelected(null);setStreamUrl("");}} className="rounded-full bg-white/10 p-2"><X size={18}/></button></div>
          {selected.kind === "tv" && <form onSubmit={submitEpisode} className="flex flex-wrap items-end gap-3 p-4">
            <label className="text-xs text-zinc-400">Season<input type="number" min="1" max="100" required value={season} onChange={event => setSeason(event.target.value)} className="field mt-1 block w-24"/></label>
            <label className="text-xs text-zinc-400">Episode<input type="number" min="1" max="1000" required value={episode} onChange={event => setEpisode(event.target.value)} className="field mt-1 block w-24"/></label>
            <button disabled={playerLoading} className="btn-primary inline-flex items-center gap-2 disabled:opacity-50"><Play size={14}/>{playerLoading ? "Preparing…" : "Play episode"}</button>
          </form>}
          {playerError && <p role="alert" className="mx-4 mb-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{playerError}</p>}
          {playerLoading && <div className="p-10 text-center text-sm text-zinc-400">Preparing player…</div>}
          {streamUrl && <div className="overflow-hidden border-t border-white/10"><div className="flex items-center gap-2 bg-black/30 p-3 text-xs text-emerald-300"><ShieldCheck size={14}/> Popup and top-navigation restrictions active</div><iframe title="Vidsrc protected player" src={streamUrl} sandbox="allow-scripts allow-same-origin allow-forms allow-presentation" referrerPolicy="no-referrer" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="aspect-video w-full bg-black"/></div>}
          <p className="p-4 text-[11px] leading-5 text-zinc-600">The browser sandbox blocks pop-up windows and top-level navigation. It cannot remove ads displayed inside the embedded player or guarantee that every stream will load. INVERTED does not host video files.</p>
        </div>
      </div>}
    </section>
  );
}
