"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { AccountPractice } from "./account-practice";
import { Card, CardContent } from "@/components/ui/card";

const weeks = [
  ["Baseline", "Take a timed practice test. Record each skill separately and classify every error.", "commuting by bicycle"],
  ["Accuracy", "Check plurals and word limits. Underline the exact evidence for every reading answer.", "public libraries"],
  ["Paraphrase", "Collect five pairs of equivalent expressions from a text and a recording. Reuse them aloud.", "remote work"],
  ["Academic Task 1", "In 20 minutes, summarise this survey in 150+ words. In 2010 and 2020 respectively, bus travel accounted for 30% and 45% of trips, cars 60% and 35%, walking 10% and 20%. Compare the main changes without guessing causes.", "urban transport"],
  ["Argument", "Write a clear position and test each supporting example against it. Rewrite your weakest paragraph.", "online education"],
  ["Fluency", "Record a two-minute answer twice. Compare pauses, repeated words and clarity of examples.", "community gardens"],
  ["Exam pace", "Complete two timed mocks on separate days. Revisit every guess before checking the key.", "renewable energy"],
  ["Final review", "Run one mock early in the week. Redo recurring errors, then taper to short reviews and rest.", "local tourism"],
];

const skills = ["Listening", "Reading", "Writing", "Speaking"];

export default function Academic() {
  const { user, loading } = useAuth();
  const [week, setWeek] = useState(0);
  const [scores, setScores] = useState(["", "", "", ""]);
  const [title, focus, topic] = weeks[week];
  const overall = Math.round(scores.reduce((sum, x) => sum + Number(x), 0) / 2) / 2;
  const below = skills.filter((_, i) => Number(scores[i]) < 7);
  const weakest = skills[scores.map(Number).indexOf(Math.min(...scores.map(Number)))];

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link href="/" className="text-sm underline">← IELTS AI Mastery Engine</Link>
      <h1 className="text-3xl font-bold">Academic · 8 weeks to exam day</h1>
      <p>Suggested target · 7.5 overall with at least 7.0 in each skill</p>
      {loading ? <p role="status">Loading account…</p> : user ? <AccountPractice key={user.id} email={user.email} onWeek={setWeek} /> : <Card><CardContent className="space-y-4 p-5">
        <h2 className="text-xl font-semibold">Check your mock bands</h2>
        <p className="text-sm text-muted-foreground">Use marked practice scores. Sign in to save your bands and get a personalised daily plan.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {skills.map((skill, i) => <label key={skill}>{skill}
            <select className="mt-1 block w-full rounded-md border bg-background p-2" value={scores[i]}
              onChange={e => setScores(scores.map((x, j) => i === j ? e.target.value : x))}>
              <option value="">Select</option>
              {Array.from({length: 19}, (_, j) => <option key={j} value={j/2}>{(j/2).toFixed(1)}</option>)}
            </select>
          </label>)}
        </div>
        <p aria-live="polite" className="font-medium">{scores.every(Boolean)
          ? `Overall ${overall.toFixed(1)} · ${below.length ? "Below 7.0: " + below.join(", ") : overall >= 7.5 ? "Both targets met" : "Skill minimum met. Aim for 7.5 overall."} First review: ${weakest}.`
          : "Enter all four bands to see your result."}</p>
      </CardContent></Card>}
      <nav aria-label="Choose week" className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {weeks.map(([name], i) => <button key={name} aria-pressed={week === i} onClick={() => setWeek(i)}
          className="rounded-md border py-2 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground">W{i+1}</button>)}
      </nav>
      <section className="space-y-3" aria-live="polite">
        <h2 className="text-xl font-semibold">Week {week+1} · {title}</h2>
        <p>{focus}</p>
        <p className="font-medium">Days 1–5 · 120 minutes daily</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Listening · 25 min. Play a new talk on {topic} once. Note names, numbers and opinions, then check against the transcript.</li>
          <li>Reading · 25 min. Read a related article. Summarise each paragraph in one line and separate claims from evidence.</li>
          <li>Writing · 40 min. Task 2: Should governments spend more on {topic}? Discuss both sides and give your view in 250+ words. Alternate with a 20-minute chart report and 20 minutes of revision.</li>
          <li>Speaking · 15 min. Describe how {topic} affects your area. Prepare for one minute, speak for two, then explain who benefits and why. Repeat with a different example.</li>
          <li>Review · 15 min. Log one error per skill and retry yesterday’s hardest item.</li>
        </ul>
        <p>Day 6 · Timed practice and scoring. Day 7 · Review your weakest skill for 30 minutes and rest.</p>
        <Link className="inline-block font-medium underline" href="/daily-plan">Continue to your saved vocabulary plan (sign-in required) →</Link>
      </section>
    </main>
  );
}
