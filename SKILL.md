---
name: "project-map"
description: "Build or refresh a compact PROJECT_MAP.md for a codebase, then answer questions from it instead of re-reading source. Use at the start of any coding task in a repo."
---

# Project Map

Goal: one short, accurate file that lets you understand the project in seconds, so you stop re-reading the same code. Target: ~70% fewer tokens per session.

Map location: `PROJECT_MAP.md` in the repo root.

## Step 1 — Map exists?

If `PROJECT_MAP.md` exists: read it FIRST, before any source file. Then check freshness:

```bash
HASH=$(grep -m1 'Commit:' PROJECT_MAP.md | awk '{print $2}')
git diff --name-only "$HASH" HEAD 2>/dev/null; git status --porcelain
```

- No changed files → map is current. Go to Step 4.
- Some changed files → read ONLY those files, update their entries in the map, bump Commit/Date. Go to Step 4.
- Not a git repo → compare file mtimes against the map's Date (`find . -newer PROJECT_MAP.md -type f -not -path '*/node_modules/*' -not -path '*/.git/*'`).

If no map exists: Step 2.

## Step 2 — Build the map (first time only)

Cheap reads first, deep reads last:
1. `git ls-files | head -300` (or `find` excluding node_modules, .git, dist, build, venv, __pycache__).
2. Read manifests/config: package.json, pyproject.toml, requirements.txt, Cargo.toml, go.mod, Dockerfile, .env.example, existing README.
3. Find entry points (main, index, app, server, cli, routes).
4. Skim each source file's signatures only: `grep -nE '^(export|def |class |function |async def |const .*= *\(|router\.|app\.(get|post))' <file>`. Open full files only when signatures aren't enough.
5. Skip: lockfiles, generated code, assets, vendored deps, tests' internals (just note where tests live).

## Step 3 — Write PROJECT_MAP.md (keep under ~250 lines)

```markdown
# Project Map
Commit: <git rev-parse --short HEAD>  Date: <YYYY-MM-DD>

## What it is
1–3 sentences: what the app does, for whom.

## Stack & commands
- Lang/framework/db: ...
- Install: ...  Run: ...  Test: ...  Build: ...
- Env vars needed: NAME (purpose) — never values

## Structure
(annotated tree, folders + important files only)
src/
  api/        HTTP routes
  services/   business logic

## Key files
| File | Purpose | Key exports / functions |
|---|---|---|

## How it flows
Request/data path in 3–8 arrows, e.g. UI → api/x.ts → services/y.ts → db

## Data models
Main entities + key fields, one line each.

## Conventions
Naming, patterns, where new code should go.

## Status
- Done: ...
- In progress / TODO / known bugs: ...

## Gotchas
Non-obvious things that would trip you up.
```

Rules:
- Only write what you verified in the code. Mark guesses `(unverified)`.
- No code dumps; signatures and one-line purposes only.
- Never include secrets or .env values.

## Step 4 — Work from the map

- Answer structure/"where is X"/"how does Y work" questions from the map.
- Open a source file only when you need exact lines to edit or the map lacks the detail. Read the needed range, not the whole file.
- After you change code, update the affected map lines (and Status) in the same turn, and bump Commit/Date after committing.

## Step 5 — Make it stick

If `CLAUDE.md` doesn't already say so, add this line to it:
`Read PROJECT_MAP.md before anything else; follow the project-map skill to keep it current.`