import { homedir } from "node:os";
import { join } from "node:path";
import { Context, Effect, FileSystem, Layer, Redacted, Result, Schema, Stream } from "effect";
import { Sse } from "effect/encoding";
import { HttpClient, HttpClientRequest } from "effect/http";
import { Command } from "./command.ts";
import type { Route } from "./route.ts";

export const MeetingId = Schema.NonEmptyString.pipe(Schema.brand("Hex.MeetingId"));
export type MeetingId = typeof MeetingId.Type;

const Entry = Schema.Struct({
  start_ms: Schema.Finite,
  source: Schema.String,
  text: Schema.String,
});

/** What `hex meetings show <id> --json` prints, limited to the fields we read. */
export const Recording = Schema.Struct({
  meeting: Schema.Struct({
    id: MeetingId,
    application: Schema.String,
    status: Schema.String,
    in_progress: Schema.Boolean,
    timestamp_ms: Schema.Finite,
    duration_ms: Schema.Finite,
  }),
  entries: Schema.Array(Entry),
});
export interface Recording extends Schema.Schema.Type<typeof Recording> {}

export const isFinishedLarkCall = ({ meeting }: Recording) =>
  meeting.application === "Lark" && meeting.status === "complete" && !meeting.in_progress;

export const window = ({ meeting }: Recording): Route.Window => ({
  start: meeting.timestamp_ms / 1000,
  end: (meeting.timestamp_ms + meeting.duration_ms) / 1000,
});

const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

/** Hex records the user's microphone and the call's audio as separate sources. */
export const transcript = ({ entries }: Recording) =>
  entries
    .map(
      (entry) =>
        `[${clock(entry.start_ms)}] ${entry.source === "microphone" ? "You" : "Them"}: ${entry.text}`,
    )
    .join("\n");

const LocalApi = Schema.Struct({
  port: Schema.Int,
  token: Schema.RedactedFromValue(Schema.String),
});

// Hex sends the event type inside the JSON data, not in the SSE event name.
const decodeFinished = Schema.decodeResult(
  Schema.fromJsonString(Schema.Struct({ type: Schema.Literal("meeting.finished"), id: MeetingId })),
);

export const finishedMeetingId = (data: string) =>
  Result.map(decodeFinished(data), (event) => event.id);

export class StreamFailed extends Schema.TaggedError<
  StreamFailed,
  { readonly brand: unique symbol }
>()("Hex.StreamFailed", {
  message: Schema.String,
}) {}

export interface Interface {
  /** Ids of meetings Hex finishes while the stream is open. Earlier meetings are not replayed. */
  readonly finished: Stream.Stream<MeetingId, StreamFailed>;
  readonly show: (id: MeetingId) => Effect.Effect<Recording, Command.Failed>;
}

export class Service extends Context.Service<Service, Interface>()("@meeting-notes/Hex") {}

const localApiPath = join(homedir(), "Library/Application Support/hex/local-api.json");

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk);
    const hex = yield* Command.make("hex");
    const showJson = hex.json(Recording);

    // Hex picks a new port and token each time it starts, so read them when the stream opens.
    const finished = Stream.unwrap(
      Effect.gen(function* () {
        const api = yield* fs
          .readFileString(localApiPath)
          .pipe(Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(LocalApi))));
        const request = HttpClientRequest.get(`http://127.0.0.1:${api.port}/meetings/events`).pipe(
          HttpClientRequest.bearerToken(Redacted.value(api.token)),
        );
        const response = yield* client.execute(request);
        yield* Effect.logInfo("hex.listening");
        return response.stream.pipe(Stream.decodeText, Stream.pipeThroughChannel(Sse.decode()));
      }),
    ).pipe(
      Stream.filterMap((event) => finishedMeetingId(event.data)),
      Stream.mapError(
        (error) =>
          new StreamFailed({
            message: error._tag === "Retry" ? "Hex asked to reconnect" : error.message,
          }),
      ),
      Stream.concat(Stream.fail(new StreamFailed({ message: "Hex closed the events stream" }))),
    );

    const show = Effect.fn("Hex.show")((id: MeetingId) =>
      showJson(["meetings", "show", id, "--json"]),
    );

    return Service.of({ finished, show });
  }),
);

export * as Hex from "./hex.ts";
