# Meeting notes

When Hex finishes recording a Lark call, OpenCode writes notes from the transcript.

The listener picks the Lark call that overlaps the recording most. It posts the notes under your name only if the calendar event has exactly one invited group chat. It skips recordings that finish while offline.

## Setup

On macOS, install Bun, Node.js, Hex, `lark-cli` and OpenCode. Enable meeting recording in Hex, sign in to Lark CLI and configure a model in OpenCode.

Run `bun install`. Create `~/.config/meeting-notes/prompt.md` with a prompt like this:

```text
Write Markdown notes for {title} on {date} using the attached transcript.
List decisions and action items. Name owners only when the transcript names them.
Return only the notes.
```

## Usage

```sh
bun start latest  # Preview the latest recording without posting
bun start         # Listen and post automatically
```

To run at login, use `./scripts/launchd.sh install` instead of `bun start`. This starts the listener immediately. Use `./scripts/launchd.sh uninstall` to stop and remove it.

Logs go to `~/Library/Logs/meeting-notes.log`.
