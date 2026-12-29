"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Download, Layers3 } from "lucide-react";
import { api, BASE_URL, getToken } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { inputStyle } from "./study-content";

type Level = { level: string; total: number; known: number; documents: string[] };
type Summary = { available: boolean; level: string; levels: Level[] };
type Item = { id: number; text: string; meaning: string; category: string; page: number; kind: string; known: boolean };
type Page = { items: Item[]; total: number; categories?: string[] };
export type EntryKind = "word" | "sentence";
type View = "overview" | "review" | "books" | "browse";
const PAGE_SIZE = 12;
const docLabels = ["Reference book", "Workbook", "Mastery test", "Answer key"];

export function Library({ initialView, initialKind }: { initialView: View; initialKind?: EntryKind }) {
  const [kind, setKind] = useState<EntryKind | "">(initialKind ?? "");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [view, setView] = useState<View>(initialView);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [start, setStart] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const cardHeading = useRef<HTMLHeadingElement>(null);
  const level = summary?.levels.find(row => row.level === summary.level);
  const levelName = level?.level;
  const item = page?.items[0];

  useEffect(() => {
    let cancelled = false;
    api<Summary>("/academic/library")
      .then(data => { if (!cancelled) setSummary(data); })
      .catch(error => { if (!cancelled) setError(error.message); });
    return () => { cancelled = true; };
  }, [retry]);

  useEffect(() => {
    if (!levelName || !(view === "review" || view === "browse")) return;
    let cancelled = false;
    setPage(null);
    api<Page>(`/academic/library/items/${levelName}`, {
      query: { start, limit: view === "review" ? 1 : PAGE_SIZE, due: view === "review",
        kind: view === "browse" ? kind : "", category: view === "browse" ? category : "",
        q: view === "browse" ? query : "" },
    }).then(data => {
      if (cancelled) return;
      if (!data.items.length && start) setStart(0);
      else setPage(data);
    }).catch(error => { if (!cancelled) setError(error.message); });
    return () => { cancelled = true; };
  }, [levelName, start, view, retry, kind, category, query]);

  useEffect(() => {
    if (view === "review" && item) cardHeading.current?.focus();
  }, [view, item?.id]);

  function changeView(next: View) {
    setStart(0);
    setRevealed(false);
    setError("");
    setView(next);
  }

  async function perform(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await operation(); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  async function downloadPdf(document: string) {
    const response = await fetch(`${BASE_URL}/academic/library/pdf/${document}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!response.ok) throw new Error("Could not download this PDF. Try again.");
    const url = URL.createObjectURL(await response.blob());
    const link = window.document.createElement("a");
    link.href = url;
    link.download = document + ".pdf";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function mark(row: Item) {
    if (!level || !summary) return;
    void perform(async () => {
      await api(`/academic/library/items/${level.level}/${row.id}`, { method: "PUT", body: { known: !row.known } });
      setSummary({
        ...summary,
        levels: summary.levels.map(entry => entry.level === level.level
          ? { ...entry, known: entry.known + (row.known ? -1 : 1) } : entry),
      });
      setRevealed(false);
      if (view === "review") {
        setPage(null);
        if (start && page && start >= page.total - 1) setStart(0);
        else setRetry(value => value + 1);
      } else {
        setPage(previous => previous && { ...previous, items: previous.items.map(entry => entry.id === row.id
          ? { ...entry, known: !entry.known } : entry) });
      }
    });
  }

  const title = { overview: "Study resources", review: "Vocabulary review", books: "Level PDFs", browse: "All entries" }[view];
  return <section className="space-y-4" aria-labelledby="library-title">
    {view !== "overview" && <button className="-ml-2 flex min-h-11 items-center gap-2 px-2 text-sm text-muted-foreground"
      type="button" disabled={busy} onClick={() => changeView("overview")}><ArrowLeft size={16} aria-hidden="true" /> All resources</button>}
    <div className="flex items-center justify-between gap-3">
      <h2 id="library-title" className="text-xl font-semibold">{title}</h2>
      {level && <label className="shrink-0">
        <span className="sr-only">Study level</span>
        <select className={inputStyle} value={level.level} disabled={busy} onChange={event => {
          const next = event.target.value;
          void perform(async () => {
            await api("/academic/library/level", { method: "PUT", body: { level: next } });
            setStart(0);
            setCategory("");
            setRevealed(false);
            setSummary(previous => previous && { ...previous, level: next });
          });
        }}>
          {summary?.levels.map(option => <option key={option.level}>{option.level}</option>)}
        </select>
      </label>}
    </div>
    {!summary && !error && <p role="status" className="text-sm text-muted-foreground">Loading resources…</p>}
    {summary && !summary.available && <p className="text-sm text-muted-foreground">The study library is unavailable.</p>}
    {level && view === "overview" && <div className="space-y-3">
      <div className="rounded-2xl border bg-card p-5">
        <span className="text-sm text-muted-foreground">{level.level} vocabulary</span>
        <p className="mt-1 text-lg font-semibold tabular-nums">{level.known.toLocaleString("en")} learned</p>
        <progress className="mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:bg-accent"
          value={level.known} max={level.total} aria-label={`${level.known} of ${level.total} entries learned`} />
        <Button className="mt-4 w-full justify-between" variant="accent" onClick={() => changeView("review")}>
          Start review <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
      <div className="divide-y rounded-xl border bg-card">
        <button className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm font-medium hover:bg-secondary"
          type="button" onClick={() => changeView("books")}><BookOpen size={17} aria-hidden="true" /> Level PDFs</button>
        <button className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm font-medium hover:bg-secondary"
          type="button" onClick={() => changeView("browse")}><Layers3 size={17} aria-hidden="true" /> Browse all entries</button>
      </div>
    </div>}
    {level && view === "books" && <ul className="divide-y rounded-xl border bg-card">
      {level.documents.map((document, index) => <li key={document}>
        <button type="button" disabled={busy} className="flex min-h-14 w-full items-center justify-between px-4 text-sm font-medium hover:bg-secondary disabled:opacity-60"
          onClick={() => void perform(() => downloadPdf(document))}>
          {docLabels[index]} <Download size={16} aria-hidden="true" />
        </button>
      </li>)}
    </ul>}
    {level && (view === "review" || view === "browse") && !page && !error && (
      <p role="status" className="text-sm text-muted-foreground">Loading entries…</p>
    )}
    {page?.total === 0 && <p className="rounded-xl border p-4 text-sm">There are no entries left in this view.</p>}
    {view === "review" && level && item && <div className="space-y-4">
      <div className="min-h-44 rounded-2xl border bg-card p-5">
        <p className="text-xs text-muted-foreground">{level.level} · {item.category}</p>
        <h3 ref={cardHeading} tabIndex={-1} className="mt-3 break-words text-2xl font-semibold tracking-tight focus:outline-none">{item.text}</h3>
        {revealed && <p dir="rtl" lang="fa" className="mt-4 break-words border-t pt-4 text-lg">{item.meaning}</p>}
      </div>
      {revealed ? <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={busy || !page || page.total < 2} onClick={() => {
          setRevealed(false);
          setStart((start + 1) % (page?.total || 1));
        }}>Still learning</Button>
        <Button variant="accent" disabled={busy} onClick={() => mark(item)}>Mark known</Button>
      </div> : <Button className="w-full" variant="accent" onClick={() => setRevealed(true)}>Show meaning</Button>}
    </div>}
    {view === "browse" && level && <form className="grid grid-cols-2 gap-2" onSubmit={event => {
      event.preventDefault();
      setStart(0);
      setQuery(search.trim());
    }}>
      <label className="text-xs text-muted-foreground">Entry type
        <select className={inputStyle} value={kind} onChange={event => {
          setKind(event.target.value as EntryKind | "");
          setCategory("");
          setStart(0);
        }}><option value="">All entries</option><option value="word">Words</option><option value="sentence">Sentences</option></select>
      </label>
      <label className="min-w-0 text-xs text-muted-foreground">Category
        <select className={inputStyle} value={category} onChange={event => { setCategory(event.target.value); setStart(0); }}>
          <option value="">All categories</option>
          {(page?.categories ?? (category ? [category] : [])).map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <div className="col-span-2 flex gap-2">
        <input type="search" aria-label="Search CEFR entries" placeholder="Word or Persian meaning" maxLength={120}
          className={inputStyle + " min-w-0"} value={search} onChange={event => setSearch(event.target.value)} />
        <Button type="submit" variant="outline">Search</Button>
      </div>
    </form>}
    {view === "browse" && level && page && page.total > 0 && <div className="space-y-3">
      <ul className="divide-y rounded-xl border bg-card">
        {page.items.map(row => <li key={row.id} className="px-4">
          <details className="open:pb-4">
            <summary className="cursor-pointer break-words py-3 text-sm font-medium">{row.text}</summary>
            <p dir="rtl" lang="fa" className="my-2 break-words">{row.meaning}</p>
            <p className="mb-2 text-xs text-muted-foreground">{level.level} · {row.category} · Reference book p. {row.page}</p>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => mark(row)}>{row.known ? "Review again" : "Mark known"}</Button>
          </details>
        </li>)}
      </ul>
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" disabled={!start || busy} onClick={() => setStart(Math.max(0, start - PAGE_SIZE))}>Previous</Button>
        <span className="text-xs tabular-nums text-muted-foreground">{start + 1}–{Math.min(start + PAGE_SIZE, page.total)}</span>
        <Button variant="outline" disabled={start + PAGE_SIZE >= page.total || busy} onClick={() => setStart(start + PAGE_SIZE)}>Next</Button>
      </div>
    </div>}
    {error && <div role="alert" className="rounded-lg border px-4 py-3 text-sm">
      <p>{error}</p>
      {(!summary || (!page && (view === "review" || view === "browse"))) && (
        <Button className="mt-2" variant="outline" onClick={() => { setError(""); setRetry(value => value + 1); }}>Retry</Button>
      )}
    </div>}
  </section>;
}
