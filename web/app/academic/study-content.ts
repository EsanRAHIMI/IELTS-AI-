export const weeks = [
  ["Baseline", "Take a timed practice test. Record each skill separately and classify every error.", "commuting by bicycle"],
  ["Accuracy", "Check plurals and word limits. Underline the exact evidence for every reading answer.", "public libraries"],
  ["Paraphrase", "Collect five pairs of equivalent expressions from a text and a recording. Reuse them aloud.", "remote work"],
  ["Academic Task 1", "In 20 minutes, summarise this survey in 150+ words. In 2010 and 2020 respectively, bus travel accounted for 30% and 45% of trips, cars 60% and 35%, walking 10% and 20%. Compare the main changes without guessing causes.", "urban transport"],
  ["Argument", "Write a clear position and test each supporting example against it. Rewrite your weakest paragraph.", "online education"],
  ["Fluency", "Record a two-minute answer twice. Compare pauses, repeated words and clarity of examples.", "community gardens"],
  ["Exam pace", "Complete two timed mocks on separate days. Revisit every guess before checking the key.", "renewable energy"],
  ["Final review", "Run one mock early in the week. Redo recurring errors, then taper to short reviews and rest.", "local tourism"],
];

export const skills = ["listening", "reading", "writing", "speaking"] as const;
export type Skill = (typeof skills)[number];
export type Numbers = Record<Skill, number>;
export type Result = { date: string; minutes: Numbers; bands: Numbers | null; notes: string };
export type Assignment = {
  date: string; week: number; day: number; focus: Skill | null;
  minutes: Numbers; activity: "practice" | "review" | "mock"; cycleComplete: boolean;
  sourcePractice?: { level: string; items: number; book: string };
};
export type StudyState = { today: Assignment; tomorrow: Assignment; current: Result | null; history: Result[] };
export type StudyEntry = Pick<Result, "minutes" | "bands" | "notes">;

export const names = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
export const blankMinutes: Numbers = { listening: 0, reading: 0, writing: 0, speaking: 0 };
export const inputStyle = "min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-base";

export function total(values: Numbers) {
  return skills.reduce((sum, skill) => sum + values[skill], 0);
}

export function promptFor(skill: Skill, week: number) {
  const [, focus, topic] = weeks[week - 1];
  switch (skill) {
    case "listening":
      return `Use a listening exercise from your workbook or choose a short recording about ${topic}. Listen once and note the names, numbers and opinions you hear. Check your notes against the transcript.`;
    case "reading":
      return `Read a passage in your workbook or a short article about ${topic}. Write the main idea of each paragraph, then underline the evidence for each answer.`;
    case "writing":
      return week === 4 ? focus : `Should governments spend more on ${topic}? Discuss both sides and give your view in at least 250 words. Leave time to check your position and supporting examples.`;
    case "speaking":
      return `Describe how ${topic} affects your area. Prepare for one minute, speak for two, then listen back for pauses and unclear examples.`;
  }
}

export function nextSkill(today: Assignment, minutes: Numbers) {
  const planned = skills.filter(skill => today.minutes[skill] > 0);
  if (today.focus && planned.includes(today.focus) && !minutes[today.focus]) return today.focus;
  if (today.activity === "practice" && planned.includes("writing") && !minutes.writing) return "writing";
  return planned.find(skill => !minutes[skill]);
}
