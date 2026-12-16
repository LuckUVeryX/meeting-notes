import { describe, expect, it } from "vitest";
import { Route } from "../src/route.ts";

const call = (id: string, start: number, end: number | undefined): Route.Call => ({
  id,
  topic: id,
  start,
  end,
  calendarEventId: `${id}-event`,
});

describe("pickCall", () => {
  const recording = { start: 1000, end: 2000 };

  it("picks the call that overlaps the recording the most", () => {
    const calls = [call("before", 0, 1100), call("during", 990, 2010), call("after", 1900, 3000)];
    expect(Route.pickCall(recording, calls, 5000)?.id).toBe("during");
  });

  it("treats a call that is still running as ending now", () => {
    expect(Route.pickCall(recording, [call("running", 900, undefined)], 1500)?.id).toBe("running");
  });

  it("finds nothing when no call overlaps", () => {
    expect(Route.pickCall(recording, [call("earlier", 0, 999)], 5000)).toBeUndefined();
  });
});

describe("destination", () => {
  it("posts to the only invited group", () => {
    expect(Route.destination(["team", "team"])).toEqual({ kind: "group", chatId: "team" });
  });

  it("skips when no group or several groups are invited", () => {
    expect(Route.destination([]).kind).toBe("skip");
    expect(Route.destination(["team", "project"]).kind).toBe("skip");
  });
});
