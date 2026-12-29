"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck } from "lucide-react";
import { useApiData } from "@/hooks/useApiData";
import { blankMinutes, names, nextSkill, total } from "@/app/academic/study-content";
import type { StudyState } from "@/app/academic/study-content";

export function AcademicHome() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const { data, loading } = useApiData<StudyState>("/academic", { tz });
  const minutes = data?.current?.minutes ?? blankMinutes;
  const planned = data ? Object.values(data.today.minutes).filter(value => value > 0).length : 0;
  const logged = data ? (Object.keys(data.today.minutes) as (keyof typeof minutes)[])
    .filter(skill => data.today.minutes[skill] > 0 && minutes[skill] > 0).length : 0;
  const next = data && data.today.activity !== "mock" ? nextSkill(data.today, minutes) : undefined;
  const mock = data?.history.find(row => row.bands)?.bands;

  return <section aria-labelledby="academic-home-title" className="rounded-2xl border bg-card p-4 sm:p-5">
    <div className="flex items-center gap-2">
      <CalendarCheck size={19} className="text-accent" aria-hidden="true" />
      <h2 id="academic-home-title" className="font-semibold">IELTS Academic</h2>
      {data && <span className="ml-auto text-right text-xs text-muted-foreground">
        {data.today.cycleComplete ? "Maintenance" : `Week ${data.today.week} · Day ${data.today.day}`}
      </span>}
    </div>
    <p className="mt-2 text-sm text-muted-foreground">
      {data ? `${logged}/${planned} skills logged · ${total(minutes)} min${mock ? ` · Mock ${(Math.round(total(mock) / 2) / 2).toFixed(1)}` : ""}`
        : loading ? "Loading today’s progress…" : "Open your eight-week plan"}
    </p>
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
      <Link href={next ? `/academic?start=${next}` : "/academic"}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground">
        {next ? `Start ${names[next].toLowerCase()}` : "Open today’s plan"} <ArrowRight size={16} aria-hidden="true" />
      </Link>
      <Link href="/academic?section=progress" className="inline-flex min-h-11 items-center text-sm font-medium underline">Progress</Link>
    </div>
  </section>;
}
