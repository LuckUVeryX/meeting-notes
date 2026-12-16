import { Result } from "effect";
import { describe, expect, it } from "vitest";
import { Hex } from "../src/hex.ts";

describe("finishedMeetingId", () => {
  it("reads the id from Hex's meeting.finished payload", () => {
    expect(Hex.finishedMeetingId('{"type":"meeting.finished","id":"1-2"}')).toEqual(
      Result.succeed("1-2"),
    );
  });

  it("ignores other lifecycle events", () => {
    expect(Result.isFailure(Hex.finishedMeetingId('{"type":"meeting.started","id":"1-2"}'))).toBe(
      true,
    );
  });
});

describe("transcript", () => {
  it("labels the microphone as You and the call audio as Them", () => {
    const recording = {
      meeting: {
        id: Hex.MeetingId.make("1-2"),
        application: "Lark",
        status: "complete",
        in_progress: false,
        timestamp_ms: 0,
        duration_ms: 0,
      },
      entries: [
        { start_ms: 54_000, source: "microphone", text: "Shall we start?" },
        { start_ms: 64_500, source: "system", text: "Yes." },
      ],
    };
    expect(Hex.transcript(recording)).toBe("[00:54] You: Shall we start?\n[01:04] Them: Yes.");
  });
});
