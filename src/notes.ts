import { homedir } from "node:os";
import { join } from "node:path";
import { Context, Effect, FileSystem, Layer, Schema } from "effect";
import { Command } from "./command.ts";

/** The text part of one `opencode run --format json` event; other event types are ignored. */
const TextEvent = Schema.Struct({
  type: Schema.Literal("text"),
  part: Schema.Struct({ messageID: Schema.String, text: Schema.String }),
});
const decodeTextEvent = Schema.decodeUnknownOption(Schema.fromJsonString(TextEvent));

/** The text of the last assistant message in `opencode run --format json` output. */
export const finalText = (ndjson: string) => {
  const texts = ndjson.split("\n").flatMap((line) => {
    const event = decodeTextEvent(line);
    return event._tag === "Some" ? [event.value.part] : [];
  });
  const last = texts.at(-1)?.messageID;
  return texts
    .filter((part) => part.messageID === last)
    .map((part) => part.text)
    .join("")
    .trim();
};

/** Fills the `{title}` and `{date}` placeholders in the prompt file. */
export const fillPrompt = (template: string, title: string, date: string) =>
  template.replaceAll("{title}", title).replaceAll("{date}", date);

export class Empty extends Schema.TaggedError<Empty, { readonly brand: unique symbol }>()(
  "Notes.Empty",
  {},
) {}

export interface Request {
  readonly title: string;
  readonly date: string;
  readonly transcript: string;
}

export interface Interface {
  readonly write: (request: Request) => Effect.Effect<string, Command.Failed | Empty>;
}

export class Service extends Context.Service<Service, Interface>()("@meeting-notes/Notes") {}

export const promptPath = join(homedir(), ".config/meeting-notes/prompt.md");

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const opencode = yield* Command.make("opencode");

    const write = Effect.fn("Notes.write")(
      function* ({ title, date, transcript }: Request) {
        // Read the prompt per meeting so edits apply without a restart.
        const template = yield* fs.readFileString(promptPath);
        const directory = yield* fs.makeTempDirectoryScoped({ prefix: "meeting-notes-" });
        yield* fs.writeFileString(join(directory, "transcript.txt"), transcript);
        const output = yield* opencode.run(
          [
            "run",
            "--archived",
            "--title",
            `Meeting notes: ${title}`,
            "--format",
            "json",
            "-f",
            "transcript.txt",
            fillPrompt(template, title, date),
          ],
          { cwd: directory },
        );
        const notes = finalText(output);
        if (notes === "") return yield* new Empty();
        return notes;
      },
      (effect) =>
        effect.pipe(
          Effect.catchTag("PlatformError", (error) =>
            Effect.fail(new Command.Failed({ command: "notes files", message: error.message })),
          ),
          Effect.scoped,
        ),
    );

    return Service.of({ write });
  }),
);

export * as Notes from "./notes.ts";
