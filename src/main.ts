import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Console, Effect, Layer, Stream } from "effect";
import { FetchHttpClient } from "effect/http";
import { Hex } from "./hex.ts";
import { Lark } from "./lark.ts";
import { Notes } from "./notes.ts";
import { Pipeline } from "./pipeline.ts";

const logOutcome = (outcome: Pipeline.Outcome) => {
  switch (outcome.kind) {
    case "skipped":
      return Effect.logInfo("meeting_notes.skipped").pipe(
        Effect.annotateLogs({ reason: outcome.reason }),
      );
    case "posted":
      return Effect.logInfo("meeting_notes.posted").pipe(
        Effect.annotateLogs({ chat: outcome.chatId, call: outcome.callId }),
      );
    case "drafted":
      return Console.log(`Would post to ${outcome.chatId}:\n\n${outcome.notes}\n`);
  }
};

const handle = (id: Hex.MeetingId, mode: Pipeline.Mode) =>
  Pipeline.handle(id, mode).pipe(
    Effect.flatMap(logOutcome),
    Effect.catch((error) =>
      Effect.logError("meeting_notes.failed").pipe(
        Effect.annotateLogs({ meeting: id, error: String(error) }),
      ),
    ),
  );

const program = Effect.gen(function* () {
  const [id, extra] = process.argv.slice(2);
  if (id !== undefined) {
    if (!id || id.startsWith("-") || extra !== undefined) {
      return yield* Effect.fail("Usage: bun start [meeting-id]");
    }
    return yield* handle(Hex.MeetingId.make(id), "preview");
  }

  // Let launchd restart the listener when Hex closes the stream.
  const hex = yield* Hex.Service;
  yield* hex.finished.pipe(Stream.runForEach((id) => handle(id, "post")));
});

const services = Layer.mergeAll(Hex.layer, Lark.layer, Notes.layer).pipe(
  Layer.provide(Layer.merge(BunServices.layer, FetchHttpClient.layer)),
);

BunRuntime.runMain(program.pipe(Effect.provide(services)));
