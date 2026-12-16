import { Clock, DateTime, Effect } from "effect";
import { Hex } from "./hex.ts";
import { Lark } from "./lark.ts";
import { Notes } from "./notes.ts";
import { Route } from "./route.ts";

export type Mode = "post" | "preview";

export type Outcome =
  | { readonly kind: "skipped"; readonly reason: string }
  | { readonly kind: "drafted"; readonly chatId: string; readonly notes: string }
  | { readonly kind: "posted"; readonly chatId: string; readonly callId: string };

const skipped = (reason: string): Outcome => ({ kind: "skipped", reason });

/** Writes notes for one Hex recording and posts them to its calendar event's only group chat. */
export const handle = Effect.fn("Pipeline.handle")(
  function* (id: Hex.MeetingId, mode: Mode) {
    const hex = yield* Hex.Service;
    const lark = yield* Lark.Service;
    const notes = yield* Notes.Service;

    const recording = yield* hex.show(id);
    if (!Hex.isFinishedLarkCall(recording)) return skipped("not a finished Lark call");

    const window = Hex.window(recording);
    const now = (yield* Clock.currentTimeMillis) / 1000;
    const call = Route.pickCall(window, yield* lark.callsDuring(window), now);
    if (call === undefined) return skipped("no Lark call during the recording");
    if (call.calendarEventId === undefined) return skipped(`call ${call.id} has no calendar event`);

    const destination = Route.destination(yield* lark.invitedChats(call.calendarEventId));
    if (destination.kind === "skip") return skipped(destination.reason);

    const date = DateTime.makeUnsafe(window.start * 1000).pipe(DateTime.toDateUtc, (utc) =>
      utc.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }),
    );
    const text = yield* notes.write({
      title: call.topic,
      date,
      transcript: Hex.transcript(recording),
    });

    if (mode === "preview")
      return { kind: "drafted", chatId: destination.chatId, notes: text } satisfies Outcome;
    yield* lark.post(destination.chatId, text, `hex-${id}`);
    return { kind: "posted", chatId: destination.chatId, callId: call.id } satisfies Outcome;
  },
  (effect, id) => Effect.annotateLogs(effect, { meeting: id }),
);

export * as Pipeline from "./pipeline.ts";
