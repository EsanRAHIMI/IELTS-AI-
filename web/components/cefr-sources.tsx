"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { useApiData } from "@/hooks/useApiData";
import { Button } from "@/components/ui/button";

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
type Summary = { available: boolean; level: string; levels: { level: string; total: number; sourceId?: string }[] };

export function CefrSources({ onImported }: { onImported: () => void }) {
  const { data, loading, error, reload } = useApiData<Summary>("/academic/library");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const level = selected || data?.level || "B2";
  const options = data?.levels ?? [];
  const isImported = options.some(row => row.level === level && row.sourceId);

  async function addLevels(levels: string[]) {
    setBusy(true);
    let completed = 0;
    try {
      for (const next of levels) {
        setStatus(`Adding ${next}…`);
        await api(`/academic/library/import/${next}`, { method: "POST" });
        completed++;
      }
      setStatus(levels.length === 1 ? `${levels[0]} added to your sources.` : "All selected levels added.");
    } catch (err) {
      setStatus(`${completed ? `${completed} levels added. ` : ""}${(err as Error).message}`);
    } finally {
      setBusy(false);
      onImported();
      void reload();
    }
  }

  return <section aria-labelledby="cefr-sources-title" className="rounded-xl border bg-card px-4 py-4 lg:col-span-2">
    <h2 id="cefr-sources-title" className="font-semibold">CEFR coursebooks · A1–C2</h2>
    <p className="mt-1 text-sm text-muted-foreground">Add a level’s words and sentences to your Study library.</p>
    {loading && !data && <p className="mt-3 text-sm" role="status">Loading coursebooks…</p>}
    {error && <p className="mt-3 text-sm" role="alert">{error}</p>}
    {data?.available && <div className="mt-3 flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="cefr-import-level">Coursebook level</label>
      <select id="cefr-import-level" disabled={busy} value={level} onChange={event => setSelected(event.target.value)}
        className="min-h-11 max-w-full rounded-lg border bg-background px-2 text-base">
        {options.map(option => <option key={option.level} value={option.level}>
          {option.level}{option.sourceId ? " · added" : ` · ${option.total.toLocaleString("en")} entries`}
        </option>)}
      </select>
      <Button type="button" disabled={busy || isImported} onClick={() => void addLevels([level])}>
        {isImported ? `${level} added` : `Add ${level} to My sources`}
      </Button>
      {options.some(row => !row.sourceId) && <Button type="button" variant="ghost" disabled={busy}
        onClick={() => void addLevels(options.filter(row => !row.sourceId).map(row => row.level))}>Add all levels</Button>}
    </div>}
    <div className="mt-2 flex flex-wrap gap-x-4 text-sm">
      <Link className="inline-flex min-h-11 items-center underline" href="/academic?section=resources">Browse coursebooks and review</Link>
      {isImported && <>
        <Link className="inline-flex min-h-11 items-center underline" href={`/vocabulary?cefr=${level}`}>View {level} words</Link>
        <Link className="inline-flex min-h-11 items-center underline" href={`/patterns?cefr=${level}`}>View {level} sentences</Link>
      </>}
    </div>
    {status && <p className="mt-1 text-sm" role="status">{status}</p>}
  </section>;
}
