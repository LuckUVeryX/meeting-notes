# Meeting notes

- Before handling an unlikely failure, explain its likelihood and cost and ask for approval.
- Decode external data once. Pass typed values inward.
- Test each behavior once at the strongest boundary that observes it. Avoid test-only exports and code paths.
- Use Effect v4. Keep `effect` and `@effect/platform-bun` as the only runtime dependencies. No `any`, `as` casts or non-null assertions.
- Run `bun run check` before every commit.

## Layout

`src/main.ts` wires the Hex, Lark and Notes layers. `src/pipeline.ts` handles one recording. Keep routing decisions pure in `src/route.ts` and subprocess handling in `src/command.ts`.
