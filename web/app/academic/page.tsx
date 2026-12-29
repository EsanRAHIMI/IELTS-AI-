"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { AccountPractice } from "./account-practice";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const skills = ["Listening", "Reading", "Writing", "Speaking"];

export default function Academic() {
  const { user, loading } = useAuth();
  const [scores, setScores] = useState(["", "", "", ""]);
  const overall = Math.round(scores.reduce((sum, x) => sum + Number(x), 0) / 2) / 2;
  const below = skills.filter((_, i) => Number(scores[i]) < 7);

  if (user) return <AccountPractice key={user.id} email={user.email} />;
  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))]">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
        <ArrowLeft size={18} aria-hidden="true" /> IELTS Mastery
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">IELTS Academic</h1>
      {loading ? <p role="status">Loading account…</p> : <Card><CardContent className="space-y-4 p-5">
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
          ? `Overall ${overall.toFixed(1)} · ${below.length ? "Below 7.0: " + below.join(", ") : overall >= 7.5 ? "Both targets met" : "Skill minimum met. Aim for 7.5 overall."}`
          : "Enter all four bands to see your result."}</p>
      </CardContent></Card>}
      {!loading && <Link className="block rounded-lg bg-primary px-4 py-3 text-center font-medium text-primary-foreground" href="/">
        Sign in to start your plan
      </Link>}
    </main>
  );
}
