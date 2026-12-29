"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { blankMinutes, inputStyle, names, skills, total, weeks } from "./study-content";
import type { Numbers, StudyEntry, StudyState } from "./study-content";

export function Progress({ state, email, busy, save, notice }: {
  state: StudyState;
  email: string;
  busy: boolean;
  notice: string;
  save: (entry: StudyEntry) => Promise<boolean>;
}) {
  const current = state.current ?? { minutes: blankMinutes, bands: null, notes: "" };
  const [editor, setEditor] = useState<"bands" | "notes">("bands");
  const [bands, setBands] = useState<Partial<Numbers>>(current.bands ?? {});
  const [notes, setNotes] = useState(current.notes);
  const [week, setWeek] = useState(state.today.week - 1);
  const [confirmation, setConfirmation] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState("");
  const latestBands = state.history.find(row => row.bands)?.bands;
  const overall = latestBands ? (Math.round(total(latestBands) / 2) / 2).toFixed(1) : null;
  const underTarget = latestBands ? skills.filter(skill => latestBands[skill] < 7).map(skill => names[skill]) : [];
  const detailsClass = "rounded-xl border bg-card px-4 open:pb-4";
  const summaryClass = "cursor-pointer py-3.5 text-sm font-medium";

  async function reset() {
    setResetting(true);
    setResetError("");
    try {
      await api("/academic/library/reset", { method: "POST", body: { email, confirmation } });
      window.location.reload();
    } catch (error) {
      setResetError((error as Error).message);
      setResetting(false);
    }
  }

  return <div className="space-y-3">
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="text-xl font-semibold">Your progress</h2>
      <p className="mt-1.5 text-sm text-muted-foreground">Target · 7.5 overall, 7.0 in each skill</p>
      <dl className="mt-4 grid grid-cols-2 divide-x border-t pt-4">
        <div><dt className="text-xs text-muted-foreground">Latest mock</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{overall ?? "—"}</dd></div>
        <div className="pl-4"><dt className="text-xs text-muted-foreground">Practice today</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{total(current.minutes)} min</dd></div>
      </dl>
      {underTarget.length > 0 && <p className="mt-3 text-sm text-muted-foreground">Below 7.0 · {underTarget.join(", ")}</p>}
    </section>

    <details className={detailsClass}>
      <summary className={summaryClass}>Log mock scores</summary>
      <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        setEditor("bands");
        if (skills.every(skill => bands[skill] !== undefined)) void save({ ...current, bands: bands as Numbers });
      }}>
        <div className="grid grid-cols-2 gap-3">
          {skills.map(skill => <label key={skill} className="space-y-1 text-sm">{names[skill]}
            <select className={inputStyle} required value={bands[skill] ?? ""} onChange={event => setBands({
              ...bands, [skill]: event.target.value === "" ? undefined : Number(event.target.value),
            })}>
              <option value="">Select band</option>
              {Array.from({length: 19}, (_, i) => <option key={i} value={i / 2}>{(i / 2).toFixed(1)}</option>)}
            </select>
          </label>)}
        </div>
        <Button className="w-full" disabled={busy || resetting}>Save mock scores</Button>
        {current.bands && <Button className="w-full" variant="ghost" type="button" disabled={busy || resetting}
          onClick={async () => { setEditor("bands"); if (await save({ ...current, bands: null })) setBands({}); }}>Clear today’s mock scores</Button>}
        {editor === "bands" && notice && <p role="status" className="text-sm">{notice}</p>}
      </form>
    </details>

    <details className={detailsClass}>
      <summary className={summaryClass}>Practice notes</summary>
      <form className="space-y-3" onSubmit={event => { event.preventDefault(); setEditor("notes"); void save({ ...current, notes }); }}>
        <label className="block space-y-1 text-sm">What will you revisit?
          <textarea className={inputStyle} maxLength={1500} rows={3} value={notes} onChange={event => setNotes(event.target.value)} />
        </label>
        <Button className="w-full" disabled={busy || resetting}>Save note</Button>
        {editor === "notes" && notice && <p role="status" className="text-sm">{notice}</p>}
      </form>
    </details>

    <details className={detailsClass}>
      <summary className={summaryClass}>Study history</summary>
      {state.history.length ? <ul className="divide-y border-t">
        {state.history.map(row => <li key={row.date} className="space-y-1 py-3 text-sm">
          <p className="font-medium"><time dateTime={row.date}>{row.date}</time> · {total(row.minutes)} min</p>
          {row.bands && <p className="text-muted-foreground">{skills.map(skill => `${names[skill]} ${row.bands?.[skill].toFixed(1)}`).join(" · ")}</p>}
          {row.notes && <p className="whitespace-pre-wrap break-words">{row.notes}</p>}
        </li>)}
      </ul> : <p className="text-sm text-muted-foreground">Your practice and mock scores will appear here.</p>}
    </details>

    <details className={detailsClass}>
      <summary className={summaryClass}>Eight-week plan</summary>
      <label className="block space-y-1 text-sm">Week
        <select className={inputStyle} value={week} onChange={event => setWeek(Number(event.target.value))}>
          {weeks.map(([title], index) => <option key={title} value={index}>{index + 1} · {title}</option>)}
        </select>
      </label>
      <p className="mt-3 text-[15px] leading-relaxed">{weeks[week][1]}</p>
      <p className="mt-2 text-sm text-muted-foreground">Days 1–5 practice · Day 6 timed mock · Day 7 review</p>
    </details>

    <details className="px-4">
      <summary className="cursor-pointer py-3.5 text-sm text-muted-foreground">Reset my study data</summary>
      <p className="mb-3 text-sm">Permanently delete the imported sources, cards, scores and history for {email}.</p>
      <label className="block space-y-1 text-sm">Type DELETE STUDY DATA to confirm
        <input className={inputStyle} value={confirmation} onChange={event => setConfirmation(event.target.value)} />
      </label>
      <Button type="button" className="mt-3 w-full" variant="destructive"
        disabled={busy || resetting || confirmation !== "DELETE STUDY DATA"} onClick={reset}>Delete my study data</Button>
      {resetError && <p role="alert" className="mt-2 text-sm">{resetError}</p>}
    </details>
  </div>;
}
