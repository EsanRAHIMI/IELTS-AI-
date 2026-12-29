"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Clock, Headphones, LibraryBig,
  ListChecks, Mic, PenLine, TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { Library } from "./library";
import type { EntryKind } from "./library";
import { Progress } from "./progress";
import { blankMinutes, inputStyle, names, nextSkill, promptFor, skills, total, weeks } from "./study-content";
import type { Skill, StudyEntry, StudyState } from "./study-content";

const sections = [
  { name: "Today", icon: ListChecks },
  { name: "Resources", icon: LibraryBig },
  { name: "Progress", icon: TrendingUp },
] as const;

const skillIcons = { listening: Headphones, reading: BookOpen, writing: PenLine, speaking: Mic };

export function AccountPractice({ email, initialSection, initialView, initialKind, start }: {
  email: string;
  initialSection: (typeof sections)[number]["name"];
  initialView: "overview" | "review" | "browse";
  initialKind?: EntryKind;
  start?: Skill;
}) {
  const [section, setSection] = useState(initialSection);
  const [resourceView, setResourceView] = useState<"overview" | "review" | "books" | "browse">(initialView);
  const [state, setState] = useState<StudyState | null>(null);
  const [selected, setSelected] = useState<Skill | null>(null);
  const [duration, setDuration] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const exercise = useRef<HTMLElement>(null);
  const openInitialTask = useRef(true);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  async function load() {
    setLoadFailed(false);
    try {
      const data = await api<StudyState>("/academic", { query: { tz } });
      setState(data);
      if (openInitialTask.current && start && data.today.minutes[start] > 0) {
        setSelected(start);
        setDuration(String(data.current?.minutes[start] || data.today.minutes[start]));
      }
      openInitialTask.current = false;
    } catch {
      setLoadFailed(true);
    }
  }

  useEffect(() => { void load(); }, [tz]);

  useEffect(() => {
    if (selected && section === "Today") exercise.current?.focus();
  }, [selected, section]);

  const today = state?.today;
  const current: StudyEntry = state?.current ?? { minutes: blankMinutes, bands: null, notes: "" };
  const plannedSkills = today ? skills.filter(skill => today.minutes[skill] > 0) : [];
  const recommended = today && nextSkill(today, current.minutes);
  const studied = plannedSkills.filter(skill => current.minutes[skill] > 0).length;
  const showMock = today?.activity === "mock" && !!today.sourcePractice && studied === 0;

  async function save(entry: StudyEntry) {
    if (!today) return false;
    setBusy(true);
    setNotice("");
    try {
      const updated = await api<StudyState>("/academic/today", {
        method: "PUT", query: { tz }, body: { ...entry, date: today.date },
      });
      setState(updated);
      setNotice("Saved · Tomorrow’s plan updated");
      return true;
    } catch (error) {
      setNotice((error as Error).message || "Your practice could not be saved. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openTask(skill: Skill) {
    setNotice("");
    setDuration(String(current.minutes[skill] || today?.minutes[skill] || ""));
    if (selected === skill) exercise.current?.focus();
    else setSelected(skill);
  }

  function openResources(view: typeof resourceView) {
    setResourceView(view);
    setSection("Resources");
  }

  return (
    <main className="mx-auto max-w-xl px-4 pb-[calc(var(--tab-bar-clearance)+1rem)] pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6">
      <header>
        <Link href="/dashboard" className="-ml-2 inline-flex min-h-11 items-center gap-2 px-2 text-sm text-muted-foreground">
          <ArrowLeft size={17} aria-hidden="true" /> Home
        </Link>
        <div className="mb-4 flex items-end justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">IELTS Academic</h1>
          {today && <span className="pb-0.5 text-right text-xs text-muted-foreground">
            {today.cycleComplete ? "Maintenance" : `Week ${today.week} · Day ${today.day}`}
          </span>}
        </div>
      </header>

      <nav aria-label="Academic sections" className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1">
        {sections.map(({name, icon: Icon}) => (
          <button key={name} type="button" aria-pressed={section === name}
            className={cn("flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              section === name ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}
            disabled={busy} onClick={() => {
              setNotice("");
              setResourceView("overview");
              if (name === "Today" && section !== "Today") void load();
              setSection(name);
            }}>
            <Icon size={15} aria-hidden="true" /> {name}
          </button>
        ))}
      </nav>

      {section === "Resources" ? <Library initialView={resourceView} initialKind={initialKind} /> : !state || !today ? (
        <div role="status" className="rounded-xl border p-4 text-sm">
          {loadFailed ? <><p>Could not load today’s plan.</p><Button className="mt-3" variant="outline" onClick={load}>Try again</Button></>
           : "Loading your plan…"}
        </div>
      ) : section === "Progress" ? (
        <Progress state={state} email={email} busy={busy} save={save} notice={notice} />
      ) : (
        <div className="space-y-4">
          {selected ? (
            <section ref={exercise} tabIndex={-1} aria-labelledby="practice-title" className="rounded-2xl border bg-card p-5 focus:outline-none">
              <button className="-ml-2 mb-2 flex min-h-11 items-center gap-2 px-2 text-sm text-muted-foreground"
                onClick={() => setSelected(null)} type="button"><ArrowLeft size={16} aria-hidden="true" /> Today’s plan</button>
              <h2 id="practice-title" className="text-xl font-semibold">{names[selected]} practice</h2>
              <p className="mt-1 text-sm text-muted-foreground">{today.minutes[selected] || 0} min planned</p>
              <p className="mt-4 text-[15px] leading-relaxed">{promptFor(selected, today.week)}</p>
              {today.sourcePractice && (selected === "listening" || selected === "reading") && (
                <button type="button" className="mt-2 min-h-11 text-sm font-medium underline" onClick={() => openResources("books")}>
                  Open {today.sourcePractice.level} PDFs
                </button>
              )}
              <form className="mt-5 space-y-3 border-t pt-4" onSubmit={async event => {
                event.preventDefault();
                if (await save({ ...current, minutes: { ...current.minutes, [selected]: Number(duration) } })) setSelected(null);
              }}>
                <label className="block space-y-1 text-sm font-medium">
                  Minutes practised
                  <input className={inputStyle} inputMode="numeric" type="number" min={0} max={600}
                    step={1} required value={duration} onChange={event => setDuration(event.target.value)} />
                </label>
                {notice && <p className="text-sm" role="status">{notice}</p>}
                <Button className="w-full" type="submit" disabled={busy}>{busy ? "Saving…" : "Save practice"}</Button>
              </form>
            </section>
          ) : (
            <section aria-labelledby="today-title" className="overflow-hidden rounded-2xl border bg-card">
              <div className="px-5 pb-4 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="today-title" className="text-xl font-semibold">Today’s plan</h2>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
                    <Clock size={14} aria-hidden="true" /> {total(today.minutes)} min
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {today.activity === "mock" && "Timed mock · "}
                  {today.activity === "review" && "Review day · "}
                  {studied} of {plannedSkills.length} skills logged
                </p>
                {showMock && <Button variant="accent" className="mt-4 w-full justify-between px-4"
                  onClick={() => openResources("books")}>Open mastery test <ArrowRight size={17} aria-hidden="true" /></Button>}
                {!showMock && recommended && <Button variant="accent" className="mt-4 w-full justify-between px-4"
                  onClick={() => openTask(recommended)}>
                  Start {names[recommended].toLowerCase()}
                  <ArrowRight size={17} aria-hidden="true" />
                </Button>}
                {!recommended && <p className="mt-3 flex items-center gap-2 text-sm font-medium">
                  <Check size={16} className="text-success" aria-hidden="true" /> All planned skills logged
                </p>}
              </div>
              <ul className="divide-y border-t">
                {plannedSkills.map(skill => {
                  const Icon = skillIcons[skill];
                  const logged = current.minutes[skill];
                  return <li key={skill}>
                    <button type="button" className="flex min-h-12 w-full items-center gap-3 px-5 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      onClick={() => openTask(skill)}>
                      <Icon size={17} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="flex-1 font-medium">{names[skill]}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{logged ? `${logged} min logged` : `${today.minutes[skill]} min`}</span>
                      {logged ? <Check size={15} className="shrink-0 text-success" aria-hidden="true" /> : <ChevronRight size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />}
                    </button>
                  </li>;
                })}
              </ul>
            </section>
          )}
          {!selected && today.sourcePractice && !showMock && (today.activity === "mock" || today.sourcePractice.items > 0) && (
            <button type="button" onClick={() => openResources(today.activity === "mock" ? "books" : "review")}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border bg-card px-4 py-2 text-left hover:bg-secondary">
              <BookOpen size={19} className="shrink-0 text-accent" aria-hidden="true" />
              <span className="flex-1 text-sm font-medium">
                {today.activity === "mock" ? "Open mastery test" : "Review vocabulary"}
              </span>
              <span className="text-xs text-muted-foreground">
                {today.sourcePractice.level}{today.activity !== "mock" && ` · ${today.sourcePractice.items} items`}
              </span>
              <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
            </button>
          )}
          {!selected && <details className="rounded-xl border px-4">
            <summary className="cursor-pointer py-3.5 text-sm font-medium">Tomorrow’s plan</summary>
            <p className="pb-1 text-sm text-muted-foreground">
              {state.tomorrow.focus ? `Focus on ${names[state.tomorrow.focus].toLowerCase()}` : weeks[state.tomorrow.week - 1][0]}
              {state.tomorrow.activity === "mock" && " · Mock test"}
            </p>
            <ul className="grid grid-cols-2 gap-1 pb-4 text-sm">
              {skills.filter(skill => state.tomorrow.minutes[skill]).map(skill => <li key={skill}>
                {names[skill]} · {state.tomorrow.minutes[skill]} min
              </li>)}
            </ul>
          </details>}
        </div>
      )}
      {section === "Today" && !selected && notice && <p className="mt-3 rounded-lg bg-secondary px-4 py-3 text-sm" role="status">{notice}</p>}
      <MobileTabBar />
    </main>
  );
}
