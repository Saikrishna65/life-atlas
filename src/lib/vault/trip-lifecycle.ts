import type { TripRecord } from "./types";
import { scheduleFields, tripScheduleInput } from "./tripSchedule";

export type TripShelf = "Saved" | "Upcoming" | "Memories";
export function tripShelf(trip: Pick<TripRecord, "status" | "startDate">): TripShelf {
  if (trip.status === "COMPLETED" || trip.status === "ARCHIVED") return "Memories";
  return trip.startDate || trip.status === "ACTIVE" ? "Upcoming" : "Saved";
}
export function tripDates(trip: TripRecord, start: string, end: string) {
  if (!start || !end) throw Error("Choose both travel dates.");
  if (trip.status === "COMPLETED" || trip.status === "ARCHIVED") throw Error("Use trip details to edit a completed journey.");
  if (trip.finance?.confirmation === "going") throw Error("Review the timing in travel payment settings first.");
  return { ...scheduleFields({ ...tripScheduleInput(trip), start, end }), status: trip.status === "ACTIVE" ? "ACTIVE" as const : "PLANNING" as const };
}
/** Historical dates are optional; no fictional travel times or expense windows. */
export function pastTripFields(start: string, end: string, today: string) {
  const date = (v: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v+"T00:00:00Z")) || new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v) throw Error("Choose a valid date.");
    if (v > today) throw Error("Past trips cannot have future dates.");
    return v+"T00:00:00.000Z";
  };
  if(end&&!start)throw Error("Choose a start date before adding an end date.");
  if(start&&end&&end<start)throw Error("End date must be on or after the start date.");
  return {status:"COMPLETED" as const,startDate:start?date(start):"",endDate:end?date(end):undefined};
}
export function localCalendarDay(now = new Date()) {
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
}
export const storyQuestions = [
  "What made this trip special?",
  "Which places did you actually visit?",
  "Any little moment you want to remember?",
  "What would you like someone reading your story to know?",
] as const;
export interface TripStoryDraft {
  answers: string[];
  title: string;
  description: string;
  stage: "photos" | "interview" | "review";
  question: number;
}
export function newStory(title: string): TripStoryDraft {
  return { answers: storyQuestions.map(() => ""), title: title.slice(0,140), description: "", stage: "photos", question: 0 };
}
/** An honest local draft: use only supplied words, never synthesize visits, dates or feelings. */
export function localStory(answers: string[]): string {
  return answers.map(a => a.trim()).filter(Boolean).join("\n\n").slice(0,2000);
}
export function storyPrompt(draft: TripStoryDraft): string {
  return ("Write a first-person travel journal using only the following answers. Return the journal text only. Do not add facts, dates or locations.\n" + draft.answers.map((a,i)=>a.trim()?storyQuestions[i]+": "+a.trim():"").filter(Boolean).join("\n")).slice(0,2000);
}
