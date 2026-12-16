import { Duration, Effect, Schema, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

export class Failed extends Schema.TaggedError<Failed, { readonly brand: unique symbol }>()(
  "Command.Failed",
  {
    command: Schema.String,
    message: Schema.String,
  },
) {}

const timeout = Duration.minutes(5);

interface Options {
  readonly cwd?: string;
}

/** Bind the executable and spawner once when building the integration's layer. */
export const make = Effect.fn("Command.make")(function* (program: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const label = (args: ReadonlyArray<string>) => `${program} ${args.slice(0, 2).join(" ")}`;

  const capture = Effect.fn("Command.capture")(function* (
    args: ReadonlyArray<string>,
    options: Options,
  ) {
    const handle = yield* spawner.spawn(
      ChildProcess.make(program, args, { cwd: options.cwd, forceKillAfter: "5 seconds" }),
    );
    return yield* Effect.all(
      [
        Stream.mkString(Stream.decodeText(handle.stdout)),
        Stream.mkString(Stream.decodeText(handle.stderr)),
        handle.exitCode,
      ],
      { concurrency: "unbounded" },
    );
  }, Effect.scoped);

  const run = Effect.fn("Command.run")(function* (
    args: ReadonlyArray<string>,
    options: Options = {},
  ) {
    const command = label(args);
    const [stdout, stderr, exitCode] = yield* capture(args, options).pipe(
      Effect.mapError((error) => new Failed({ command, message: error.message })),
      Effect.timeoutOrElse({
        duration: timeout,
        orElse: () =>
          Effect.fail(
            new Failed({ command, message: `timed out after ${Duration.format(timeout)}` }),
          ),
      }),
    );
    if (exitCode === 0) return stdout;
    return yield* new Failed({
      command,
      message: `exited ${exitCode}: ${(stderr || stdout).trim().slice(0, 300)}`,
    });
  });

  /** Runs a program and decodes its stdout as JSON with `schema`. */
  const json = <S extends Schema.Codec<unknown, unknown>>(schema: S) => {
    const decode = Schema.decodeEffect(Schema.fromJsonString(schema));
    return Effect.fn("Command.json")(function* (args: ReadonlyArray<string>) {
      const stdout = yield* run(args);
      return yield* decode(stdout).pipe(
        Effect.mapError(
          (error) =>
            new Failed({
              command: label(args),
              message: error.message,
            }),
        ),
      );
    });
  };

  return { run, json };
});

export * as Command from "./command.ts";
