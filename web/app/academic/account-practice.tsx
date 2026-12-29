"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Library } from "./library";

const skills = ["listening", "reading", "writing", "speaking"] as const;
type Skill = (typeof skills)[number];
type Numbers = Record<Skill, number>;
type Result = { date: string; minutes: Numbers; bands: Numbers | null; notes: string };
type Assignment = { date: string; week: number; day: number; focus: Skill | null;
  minutes: Numbers; activity: "practice" | "review" | "mock"; cycleComplete: boolean;
  sourcePractice?: {level: string; items: number; book: string} };
type State = { today: Assignment; tomorrow: Assignment; current: Result | null; history: Result[] };

const names = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
const blankMinutes = { listening: 0, reading: 0, writing: 0, speaking: 0 };

function total(values: Numbers) {
  return skills.reduce((sum, name) => sum + values[name], 0);
}

function AssignmentDetails({ plan }: { plan: Assignment }) {
  return <div>
    <p className="font-medium">{plan.date} · {plan.cycleComplete ? "Maintenance" : `Week ${plan.week}, day ${plan.day}`} · {plan.activity}</p>
    <p className="text-sm">{skills.filter(skill => plan.minutes[skill]).map(skill =>
      `${names[skill]} ${plan.minutes[skill]} min`).join(" · ")}
      {plan.activity === "practice" && " · CEFR review 15 min"}
    </p>
    {plan.sourcePractice && <p className="text-sm">
      CEFR {plan.sourcePractice.level} · {plan.sourcePractice.book} · {plan.sourcePractice.items} new review entries
    </p>}
    {plan.focus && <p className="text-sm">Priority skill · {names[plan.focus]}</p>}
  </div>;
}

export function AccountPractice({ email, onWeek }: { email: string; onWeek: (week: number) => void }) {
  const [state, setState] = useState<State | null>(null);
  const [minutes, setMinutes] = useState<Numbers>(blankMinutes);
  const [bands, setBands] = useState<Partial<Numbers>>({});
  const [notes, setNotes] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  function apply(next: State) {
    setState(next);
    setMinutes(next.current?.minutes ?? blankMinutes);
    setBands(next.current?.bands ?? {});
    setNotes(next.current?.notes ?? "");
    onWeek(next.today.week - 1);
  }

  async function load() {
    setBusy(true);
    setNotice("");
    try {
      apply(await api<State>("/academic", { query: { tz } }));
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  useEffect(() => { void load(); }, [email, tz]); // Reopen the signed-in learner's current date.

  async function save() {
    const count = skills.filter(skill => bands[skill] !== undefined).length;
    if (count !== 0 && count !== skills.length) {
      setNotice("Enter all four mock bands or clear the band inputs before saving.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      apply(await api<State>("/academic/today", {
        method: "PUT", query: { tz }, body: { date: state?.today.date, bands: count ? bands : null, minutes, notes },
      }));
      setNotice("Saved. Tomorrow’s plan now includes your latest practice.");
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  async function reset() {
    setBusy(true);
    setNotice("");
    try {
      await api("/academic/library/reset", { method: "POST", body: { email, confirmation } });
      window.location.reload();
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  return <div className="space-y-5">
    <Card><CardContent className="space-y-4 p-5">
      <h2 className="text-xl font-semibold">Your daily practice</h2>
      {!state && <Button disabled={busy} onClick={load}>{busy ? "Loading…" : "Load practice"}</Button>}
      {state && <>
        <AssignmentDetails plan={state.today} />
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {skills.map(skill => <fieldset key={skill} className="min-w-0 space-y-2">
              <legend className="font-medium">{names[skill]}</legend>
              <label className="block text-sm">{names[skill]} minutes
                <input type="number" min={0} max={600} required value={minutes[skill]} className="block w-full rounded border bg-background p-2"
                  onChange={event => setMinutes({...minutes, [skill]: Number(event.target.value)})} />
              </label>
              <label className="block text-sm">{names[skill]} band
                <select value={bands[skill] ?? ""} className="block w-full rounded border bg-background p-2"
                  onChange={event => setBands({...bands, [skill]: event.target.value === "" ? undefined : Number(event.target.value)})}>
                  <option value="">Unrated</option>
                  {Array.from({length:19}, (_, i) => <option key={i} value={i / 2}>{(i / 2).toFixed(1)}</option>)}
                </select>
              </label>
            </fieldset>)}
          </div>
          <label className="block text-sm">Practice notes
            <textarea className="block w-full rounded border bg-background p-2" rows={2} maxLength={1500}
              value={notes} onChange={event => setNotes(event.target.value)} />
          </label>
          <Button type="submit" disabled={busy}>Save today’s practice</Button>
        </form>
        <section className="space-y-1" aria-label="Tomorrow">
          <h3 className="font-semibold">Tomorrow</h3>
          <AssignmentDetails plan={state.tomorrow} />
        </section>
        {state.history.length > 0 && <details open>
          <summary className="cursor-pointer font-semibold">Practice history</summary>
          <ul className="mt-2 space-y-2 text-sm">
            {state.history.map(row => <li key={row.date}>
              <p>{row.date} · {total(row.minutes)} min
                {row.bands && ` · Overall ${(Math.round(total(row.bands) / 2) / 2).toFixed(1)}`}
              </p>
              {row.bands && <p>{skills.map(skill => `${names[skill]} ${row.bands?.[skill].toFixed(1)}`).join(" · ")}</p>}
              {row.notes && <p className="whitespace-pre-wrap text-muted-foreground">{row.notes}</p>}
            </li>)}
          </ul>
        </details>}
      </>}
      <p role="status">{notice}</p>
    </CardContent></Card>
    <Library />
    <details open={resetOpen} onToggle={event => setResetOpen(event.currentTarget.open)} className="rounded-lg border p-4">
      <summary className="cursor-pointer">Reset my study data</summary>
      <p className="my-2 text-sm">Permanently delete your imported sources, vocabulary, cards, scores and study history for {email}.</p>
      <label className="text-sm">Type DELETE STUDY DATA to confirm
        <input className="block w-full rounded border bg-background p-2" value={confirmation}
          onChange={event => setConfirmation(event.target.value)} />
      </label>
      <Button className="mt-2" variant="destructive" disabled={busy || confirmation !== "DELETE STUDY DATA"} onClick={reset}>Delete my study data</Button>
      {notice && <p role="status">{notice}</p>}
    </details>
  </div>;
}
