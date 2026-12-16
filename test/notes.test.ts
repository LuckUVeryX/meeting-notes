import { describe, expect, it } from "vitest";
import { Notes } from "../src/notes.ts";

const text = (messageID: string, value: string) =>
  JSON.stringify({ type: "text", part: { messageID, text: value } });

describe("finalText", () => {
  it("keeps only the last assistant message", () => {
    const output = [
      text("msg_1", "Let me read the transcript."),
      JSON.stringify({ type: "tool_use", part: { messageID: "msg_1" } }),
      text("msg_2", "**Standup**"),
      text("msg_2", " notes\n"),
      JSON.stringify({ type: "step_finish", part: { messageID: "msg_2" } }),
    ].join("\n");
    expect(Notes.finalText(output)).toBe("**Standup** notes");
  });

  it("is empty when OpenCode wrote no text", () => {
    expect(Notes.finalText("")).toBe("");
  });
});

describe("fillPrompt", () => {
  it("fills every placeholder", () => {
    expect(Notes.fillPrompt("{title} | {date} | {title}", "Standup", "15 Dec")).toBe(
      "Standup | 15 Dec | Standup",
    );
  });
});
