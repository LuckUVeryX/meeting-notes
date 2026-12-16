/** A span of time in Unix seconds. */
export interface Window {
  readonly start: number;
  readonly end: number;
}

export interface Call {
  readonly id: string;
  readonly topic: string;
  readonly start: number;
  /** Undefined while the call is running. */
  readonly end: number | undefined;
  readonly calendarEventId: string | undefined;
}

export type Destination =
  | { readonly kind: "group"; readonly chatId: string }
  | { readonly kind: "skip"; readonly reason: string };

const overlap = (a: Window, b: Window) => Math.min(a.end, b.end) - Math.max(a.start, b.start);

/** The call that overlaps the recording the most, if any overlaps it at all. */
export const pickCall = (
  recording: Window,
  calls: ReadonlyArray<Call>,
  now: number,
): Call | undefined => {
  let best: Call | undefined;
  let bestOverlap = 0;
  for (const call of calls) {
    const seconds = overlap(recording, { start: call.start, end: call.end ?? now });
    if (seconds > bestOverlap) {
      best = call;
      bestOverlap = seconds;
    }
  }
  return best;
};

/** Notes go to the one group chat invited to the calendar event, and nowhere otherwise. */
export const destination = (invitedChats: ReadonlyArray<string>): Destination => {
  const chats = new Set(invitedChats);
  const [only] = chats;
  if (chats.size === 1 && only !== undefined) return { kind: "group", chatId: only };
  return { kind: "skip", reason: `calendar event invites ${chats.size} groups` };
};

export * as Route from "./route.ts";
