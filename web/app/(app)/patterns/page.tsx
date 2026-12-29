"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CEFR_LEVELS } from "@/components/cefr-sources";

import { Suspense, useState } from "react";
import { Search, Plus, Copy } from "lucide-react";
import { api } from "@/lib/api";
import { useApiData } from "@/hooks/useApiData";
import type { Paginated, Pattern } from "@/types";
import { cn, priorityColor } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { WorkStatus, useWorkNotice } from "@/components/ui/work-status";

const CATEGORIES = [
  "Writing Task 1 trend description",
  "Writing Task 1 comparison",
  "Writing Task 2 opinion",
  "Writing Task 2 cause/effect",
  "Writing Task 2 advantage/disadvantage",
  "Speaking fluency phrases",
  "Speaking personal experience phrases",
  "Reading academic structures",
  "Listening functional phrases",
];

export default function PatternsPage() {
  return <Suspense fallback={<p>Loading entries…</p>}><CefrFilteredPage /></Suspense>;
}

function CefrFilteredPage() {
  const level = useSearchParams().get("cefr") ?? "";
  const initialLevel = CEFR_LEVELS.includes(level) ? level : "";
  return <EntryList key={initialLevel} initialLevel={initialLevel} />;
}

function EntryList({ initialLevel }: { initialLevel: string }) {
  const [cefr, setCefr] = useState(initialLevel);
  const { notice, run } = useWorkNotice();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const query = { page, cefr, limit: 20, search, category };
  const { data, loading } = useApiData<Paginated<Pattern>>("/patterns", query);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  async function addToStudy(p: Pattern) {
    await run("Adding this pattern to study", async () => {
      await api("/study/cards", { method: "POST", body: { type: "sentence_pattern", refId: p.id } });
    }, "Added to study");
  }
  async function copy(text: string) {
    await run("Copying the template", async () => {
      await navigator.clipboard.writeText(text);
    }, "Template copied");
  }

  return (
    <div className="page-stack">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2.5">
        <label className="sr-only" htmlFor="personal-cefr-level">Imported CEFR level</label>
        <Select id="personal-cefr-level" className="w-auto" value={cefr}
          onChange={event => { setCefr(event.target.value); setPage(1); }}>
          <option value="">All my sources</option>
          {CEFR_LEVELS.map(level => <option key={level}>{level}</option>)}
        </Select>
        <Link className="inline-flex min-h-11 flex-1 items-center text-sm font-medium underline"
          href="/academic?section=resources&view=browse&kind=sentence">Browse CEFR sentences</Link>
      </div>
      {notice && <WorkStatus phase={notice.phase} title={notice.title} detail={notice.detail} />}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4">
          <div className="relative min-w-0">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search patterns…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </CardContent>
      </Card>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!loading && !data?.items.length && <p className="text-sm text-muted-foreground">No sentence patterns yet.</p>}

      <div className="space-y-3">
        {data?.items.map((p) => (
          <Card key={p.id}>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <Badge variant="accent" className="max-w-full truncate">{p.category}</Badge>
                <span className={cn("inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-md text-xs font-bold", priorityColor(p.priorityScore))}>{p.priorityScore}</span>
              </div>
              <p className="mt-3 break-words font-medium leading-relaxed">{p.template}</p>
              {p.sentence && p.sentence !== p.template && (
                <p className="mt-2 break-words rounded-lg bg-secondary/50 p-2 text-sm italic text-muted-foreground">e.g. {p.sentence}</p>
              )}
              {p.persianMeaning && <p className="farsi mt-2 text-sm" dir="rtl" lang="fa">{p.persianMeaning}</p>}
              {!!p.cefrRefs?.length && <p className="mt-2 text-xs text-muted-foreground">
                {p.cefrRefs.map(ref => `${ref.level} · ${ref.category} · p. ${ref.page}`).join(" / ")}
              </p>}
              {p.notes && <p className="mt-2 break-words text-sm text-muted-foreground">{p.notes}</p>}
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Button size="sm" variant="outline" className="w-full sm:flex-1" onClick={() => addToStudy(p)}><Plus className="h-3.5 w-3.5" /> Study</Button>
                <Button size="sm" variant="ghost" className="w-full sm:flex-1" onClick={() => copy(p.template)}><Copy className="h-3.5 w-3.5" /> Copy</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {!loading && (data?.total ?? 0) > 0 && (
        <Pagination page={page} totalPages={totalPages} total={data?.total ?? 0} label="patterns" onPageChange={setPage} />
      )}
    </div>
  );
}
