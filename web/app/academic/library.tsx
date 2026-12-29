"use client";

import { useEffect, useState } from "react";
import { api, BASE_URL, getToken } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Level = { level: string; total: number; known: number; documents: string[] };
type Summary = { available: boolean; canPublish: boolean; level: string; levels: Level[] };
type Item = { id: number; text: string; meaning: string; category: string; page: number; kind: string; known: boolean };
type Page = { items: Item[]; total: number };
const PAGE_SIZE = 15;
const roles = ["reference", "workbook", "test", "answers"];
const docLabels = ["Reference book", "Workbook", "Mastery test", "Answer key"];
const options = ["A1", "A2", "B1", "B2", "C1", "C2"];

function documentKey(name: string) {
  const match = /^([ABC][12])-([1-4])-.*\.pdf$/i.exec(name);
  return match && `${match[1].toUpperCase()}-${roles[Number(match[2]) - 1]}`;
}

export function Library() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [start, setStart] = useState(0);
  const [mode, setMode] = useState<"review" | "browse">("review");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [manifest, setManifest] = useState<File | null>(null);

  async function refreshSummary() {
    setSummary(await api<Summary>("/academic/library"));
  }

  useEffect(() => { refreshSummary().catch(e => setStatus(e.message)); }, []);

  useEffect(() => {
    if (!summary?.available) return;
    let current = true;
    setPage(null);
    api<Page>("/academic/library/items/" + summary.level, { query: { start, limit: PAGE_SIZE, due: mode === "review" } })
      .then(next => { if (current) setPage(next); }).catch(e => { if (current) setStatus(e.message); });
    return () => { current = false; };
  }, [summary, start, mode]);

  async function perform(operation: () => Promise<void>) {
    setBusy(true);
    setStatus("");
    try { await operation(); }
    catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }

  async function openPdf(document: string) {
    const res = await fetch(`${BASE_URL}/academic/library/pdf/${document}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!res.ok) throw new Error("This PDF could not be downloaded.");
    const url = URL.createObjectURL(await res.blob());
    const link = window.document.createElement("a");
    link.href = url;
    link.download = document + ".pdf";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function publish() {
    if (!manifest || files.length !== 24) throw new Error("Select the catalog JSON and 24 original PDFs.");
    const documents = files.map(file => ({ file, key: documentKey(file.name) }));
    if (documents.some(row => !row.key) || new Set(documents.map(row => row.key)).size !== 24) {
      throw new Error("Use the original A1–C2 filenames, including the document number.");
    }
    const data: unknown = JSON.parse(await manifest.text());
    for (const [index, row] of documents.entries()) {
      setStatus(`Uploading PDF ${index + 1} of 24…`);
      const formData = new FormData();
      formData.append("file", row.file);
      await api("/academic/library/publish/pdf/" + row.key, { method: "PUT", formData });
    }
    await api("/academic/library/publish", { method: "PUT", body: data });
    await refreshSummary();
    setStatus("The shared library is active.");
  }

  const level = summary?.levels.find(row => row.level === summary.level);
  return <Card><CardContent className="space-y-4 p-5">
    <h2 className="text-xl font-semibold">CEFR study library</h2>
    {summary && !summary.available && <p className="text-sm">The CEFR library is awaiting publication.</p>}
    {summary?.canPublish && !summary.available && <form className="space-y-2" onSubmit={event => {
      event.preventDefault(); void perform(publish);
    }}>
      <label className="block">Catalog JSON <input type="file" accept=".json" required onChange={e => setManifest(e.target.files?.[0] ?? null)} /></label>
      <label className="block">24 source PDFs <input type="file" accept=".pdf" required multiple onChange={e => setFiles(Array.from(e.target.files ?? []))} /></label>
      <Button disabled={busy} type="submit">Publish for signed-in learners</Button>
    </form>}
    {level && <div className="space-y-4">
      <label>Study level <select className="rounded border bg-background p-1" disabled={busy}
        value={level.level} onChange={event => {
          const value = event.target.value;
          void perform(async () => {
            await api("/academic/library/level", {method:"PUT", body:{level:value}});
            setStart(0);
            await refreshSummary();
          });
        }}>
        {options.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <p className="text-sm">{level.known} of {level.total} entries marked known · {level.level}</p>
      <progress className="w-full" aria-label={`${level.level} progress`} value={level.known} max={level.total} />
      <div className="flex flex-wrap gap-2">
        {level.documents.map((document, i) => <Button key={document} disabled={busy} variant="outline"
          onClick={() => void perform(() => openPdf(document))}>{docLabels[i]}</Button>)}
      </div>
      <p className="text-sm">On practice days, review the next set and use the workbook for your priority skill. On mock days, take the mastery test and use the answer key to check it.</p>
      <div className="flex gap-2">
        <Button variant={mode === "review" ? "default" : "outline"} onClick={() => { setMode("review"); setStart(0); }}>Next review</Button>
        <Button variant={mode === "browse" ? "default" : "outline"} onClick={() => { setMode("browse"); setStart(0); }}>All entries</Button>
      </div>
      {page?.total === 0 && <p>There are no remaining entries in this view.</p>}
      {page && <ul className="space-y-2">
        {page.items.map(item => <li key={item.id} className="rounded-md border p-3">
          <details>
            <summary className="cursor-pointer font-medium">{item.text}</summary>
            <p dir="rtl" lang="fa" className="my-2">{item.meaning}</p>
            <p className="text-sm text-muted-foreground">{level.level} · {item.category} · Reference book p. {item.page}</p>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void perform(async () => {
              await api(`/academic/library/items/${level.level}/${item.id}`, {method:"PUT", body:{known:!item.known}});
              setStart(0);
              await refreshSummary();
            })}>{item.known ? "Review again" : "Mark known"}</Button>
          </details>
        </li>)}
      </ul>}
      {page && <div className="flex gap-2">
        <Button disabled={!start} variant="outline" onClick={() => setStart(Math.max(0, start - PAGE_SIZE))}>Previous</Button>
        <Button disabled={start + PAGE_SIZE >= page.total} variant="outline" onClick={() => setStart(start + PAGE_SIZE)}>Next</Button>
      </div>}
    </div>}
    {status && <p role="status">{status}</p>}
  </CardContent></Card>;
}
