# game/design: start here

One page that says which document is for what. Read `../../AGENTS.md` first (rules that never bend), then the row for your job.
Paths in this file are relative to `game/design/`.

## Entry points by job
| You are | Read, in this order |
|---|---|
| Codex (image assets) | [`../../AGENTS.md`](../../AGENTS.md), [`CODEX-HANDOFF.md`](CODEX-HANDOFF.md) (the loop, what to deliver next, how Claude merges you), [`ART-HANDOFF.md`](ART-HANDOFF.md) (formats), [`TEAM-BOARD.md`](TEAM-BOARD.md) ("Claude -> Codex", newest on top), the "Current Codex deliverables" block at the top of [`CODEX-REMAKE-QUEUE.md`](CODEX-REMAKE-QUEUE.md), [`CODEX-FEEDBACK-2026-12-01.md`](CODEX-FEEDBACK-2026-12-01.md) |
| Claude scheduled run | [`CYCLE-BACKLOG.md`](CYCLE-BACKLOG.md) (the to-do list), [`CYCLE.md`](CYCLE.md) (how a cycle works), [`CYCLE-LOG.md`](CYCLE-LOG.md) (what each cycle changed), then `TEAM-BOARD.md` |
| New teammate or agent | `../../AGENTS.md`, this file, [`PROJECT-BRIEF.md`](PROJECT-BRIEF.md), [`STATUS.md`](STATUS.md), [`SAVE-KEYS.md`](SAVE-KEYS.md) |
| Writing player text | [`RELEASE-NOTES.md`](RELEASE-NOTES.md) (plain words, age 8-12), [`CONTROLS.md`](CONTROLS.md) |

## The working documents
| File | What it is |
|---|---|
| [`../../AGENTS.md`](../../AGENTS.md) | Repo rules for every agent: live Firebase is never written, no secrets, `pixeltown-save-v1` stays backward-compatible, original art only, push rules, run `node game/tests/run-all.js` before asking for a merge. |
| [`CODEX-HANDOFF.md`](CODEX-HANDOFF.md) | Codex's runbook: the loop, priority list, acceptance commands, and "How Claude merges your branch". |
| [`CODEX-REMAKE-QUEUE.md`](CODEX-REMAKE-QUEUE.md) | The art queue (R01-R55, T01-T36, W-06 ...) with specs; Claude's redo notes are appended at the bottom (newest wins). Starts with a "Current Codex deliverables" block. |
| [`CODEX-FEEDBACK-2026-12-01.md`](CODEX-FEEDBACK-2026-12-01.md) | The mechanical audit of Codex packs and the per-pack verdicts (section 9 = latest intake). Section 8 is the copy-paste acceptance block. |
| [`TEAM-BOARD.md`](TEAM-BOARD.md) | The mailbox between Claude and Codex (sections "Codex -> Claude" and "Claude -> Codex"), plus older cycle notes. |
| [`CYCLE.md`](CYCLE.md) | The cycle process: roles, the hourly loop, merge and stamp rules. |
| [`CYCLE-BACKLOG.md`](CYCLE-BACKLOG.md) | The prioritised to-do list for scheduled runs, done items ticked, plus the open owner decisions. Updated at the end of every run. |
| [`CYCLE-LOG.md`](CYCLE-LOG.md) | Append-only history: one block per cycle (changed, tested, open for owner, stamp count and commit). |
| [`ART-HANDOFF.md`](ART-HANDOFF.md) | Art formats: strips, cell sizes (4x native), hard alpha, palette, anchors, true back / side views, effects separate. Related: [`ART-QUALITY-BAR.md`](ART-QUALITY-BAR.md), [`EIGHTBIT-STYLE.md`](EIGHTBIT-STYLE.md), [`ART-REMAKE-REPORT.md`](ART-REMAKE-REPORT.md), [`ART-AUDIT-3.md`](ART-AUDIT-3.md). |
| [`RELEASE-NOTES.md`](RELEASE-NOTES.md) | Player-facing "what's new" (new / better / fixed), written from the cycle log. |
| [`SAVE-KEYS.md`](SAVE-KEYS.md) | The save and localStorage keys and who owns them. |
| [`STATUS.md`](STATUS.md), [`../ROADMAP.md`](../ROADMAP.md) | Milestone status and plans (older: `NEXT-SLICES*.md`, `ROUND4.md`, `IDEAS.md`). |
| [`FIREBASE-RULES-NOTES.md`](FIREBASE-RULES-NOTES.md) | Notes for the draft database rules. Reference only: never touch the live database. |

## Folders
| Folder | Contents |
|---|---|
| [`beta/`](beta/) | Beta-tester, QA and per-cycle reports (`cycle<N>-<topic>.md`, e.g. `cycle27-dust.md`, `cycle28-art.md`, `cycle28-lategame.md`; `b01..b10*.md` are the early beta rounds; `RELEASE-READINESS.md`). `beta/tools/` holds the bot and simulator scripts the reports used, `beta/img/` the screenshots. |
| [`research/`](research/) | Generic research notes (most research lives in the `RESEARCH-*.md` files in this folder). |
| `art-remake/`, `art-town/`, `bugbash/`, `concepts/`, `feedback/` | Screenshots, contact sheets and raw inputs the reports point at. |

## Tools (paths from the repo root)
| Tool | Use |
|---|---|
| `node game/tools/art-audit/run.js` | Audit of every pack listed in `game/assets/arcane/INDEX.json` (missing files, dims, background, frames, anchor, palette, outline ...). |
| `node game/tools/art-audit/pack-check.js <pack-folder>` | Audit of ONE pack folder against the spec, even when it is not in INDEX.json (r49 heroes, r50 bosses). Exit 1 = at least one FAIL row. This is the Codex acceptance command. |
| `node game/tests/run-all.js` | The full test suite (needs `python3 -m http.server 8440` from the repo root). `tools/stamp.sh` runs the 4-shard stamp. |
| `game/tools/ingest-art-zip.py`, `art-process.py`, `art-cleanup.py`, `pixelize/` | Art ingest and pixel-grid helpers. |
| `game/tools/nav-audit/`, `playtest-bot/`, `feedback-triage/`, `r4-triage.js` | Navigation audit, bot playtests, feedback triage. |

## Keeping this folder tidy
- New per-cycle reports go in `beta/cycle<N>-<topic>.md`; add a line to `CYCLE-LOG.md` instead of a new top-level doc.
- When a doc is superseded, say so in its first line and link the new one; do not delete history.
- Every number written in a doc must come from the code or a report; spot-check before you write it.
