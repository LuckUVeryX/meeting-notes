import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { Command } from "./command.ts";
import type { Route } from "./route.ts";

const Search = Schema.Struct({
  data: Schema.Struct({
    items: Schema.optionalKey(Schema.Array(Schema.Struct({ id: Schema.String }))),
  }),
});

// Lark reports times as Unix-second strings and an unfinished call's end as "0" or empty.
const Meeting = Schema.Struct({
  data: Schema.Struct({
    meeting: Schema.Struct({
      id: Schema.String,
      topic: Schema.String,
      start_time: Schema.FiniteFromString,
      end_time: Schema.optionalKey(Schema.String),
      calendar_event_id: Schema.optionalKey(Schema.String),
    }),
  }),
});

const Attendees = Schema.Struct({
  data: Schema.Struct({
    attendees: Schema.optionalKey(
      Schema.Array(Schema.Struct({ chat_id: Schema.optionalKey(Schema.String) })),
    ),
  }),
});

export interface Interface {
  /** Lark calls that ran during `window`, searched with five minutes of slack on each side. */
  readonly callsDuring: (
    window: Route.Window,
  ) => Effect.Effect<ReadonlyArray<Route.Call>, Command.Failed>;
  /** Group chats invited to a calendar event. */
  readonly invitedChats: (
    calendarEventId: string,
  ) => Effect.Effect<ReadonlyArray<string>, Command.Failed>;
  /** Posts Markdown to a group as the logged-in user. Lark drops a repeat of the same `key`. */
  readonly post: (
    chatId: string,
    markdown: string,
    key: string,
  ) => Effect.Effect<void, Command.Failed>;
}

export class Service extends Context.Service<Service, Interface>()("@meeting-notes/Lark") {}

const slack = 300;

const iso = (seconds: number) =>
  DateTime.formatIso(DateTime.makeUnsafe(seconds * 1000)).replace(/\.\d{3}Z$/, "Z");

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const lark = yield* Command.make("lark-cli");
    const search = lark.json(Search);
    const meeting = lark.json(Meeting);
    const attendees = lark.json(Attendees);

    const callsDuring = Effect.fn("Lark.callsDuring")(function* (window: Route.Window) {
      const found = yield* search([
        "vc",
        "+search",
        "--as",
        "user",
        "--start",
        iso(window.start - slack),
        "--end",
        iso(window.end + slack),
      ]);
      return yield* Effect.forEach(found.data.items ?? [], ({ id }) =>
        meeting(["vc", "meeting", "get", "--as", "user", "--meeting-id", id]).pipe(
          Effect.map(({ data: { meeting: call } }): Route.Call => {
            const end = Number(call.end_time);
            return {
              id: call.id,
              topic: call.topic,
              start: call.start_time,
              end: end > 0 ? end : undefined,
              calendarEventId: call.calendar_event_id || undefined,
            };
          }),
        ),
      );
    });

    const invitedChats = Effect.fn("Lark.invitedChats")(function* (calendarEventId: string) {
      const result = yield* attendees([
        "calendar",
        "+list-attendees",
        "--as",
        "user",
        "--event-id",
        calendarEventId,
        "--type",
        "chat",
      ]);
      return (result.data.attendees ?? []).flatMap(({ chat_id }) => (chat_id ? [chat_id] : []));
    });

    const post = Effect.fn("Lark.post")(function* (chatId: string, markdown: string, key: string) {
      yield* lark.run([
        "im",
        "+messages-send",
        "--as",
        "user",
        "--chat-id",
        chatId,
        "--markdown",
        markdown,
        "--idempotency-key",
        key,
      ]);
    });

    return Service.of({ callsDuring, invitedChats, post });
  }),
);

export * as Lark from "./lark.ts";
