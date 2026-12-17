# Commits

How a commit is made in a repo on this package's gates: what happens at each step, which gate runs where, and the one command a commit is made with. The hooks enforce it: a commit that fails a gate is refused, whoever makes it.

## The steps

1. **Run the repo's checks.** `npm run check`, or a Python repo's suite, so the commit's own `pre-commit` hook, which runs the same, passes.
2. **Stage the files by name.** `cd <repo> && git add a.ts b.ts`, never `git add -A` or `git add .`, so a commit holds only what was meant for it.
3. **Review the staged diff** before anything lands. In a Claude Code session the plugin's review agents read what is staged, and the diff and their findings go to the person committing.
4. **Write the message to a file.** The file is the message: what is checked next is exactly what the commit records.
5. **Run the message gate on the file.** The repo's own `commit-msg` hook, called with the file's path, checks it as the commit will; fix what it reports and run it again until it passes.
6. **Commit from the file, in [the commit form](#the-command).**
7. **The commit's own hooks run.** `pre-commit` runs `npm run check` on a protected branch, and a task branch leaves it to the push ([the hooks](quality-gates.md#the-hooks)); `commit-msg` checks the message again. Either one failing stops the commit.

Step 3 is what a Claude Code session adds; step 7's hooks apply to every commit. Each step is a command of its own, never chained with another step.

A commit never bumps the version or pushes; that is the release ([Releases](release.md)).

In a repo [released by pull request](release.md#releasing-by-pull-request), a branch is squashed to one commit before its pull request opens, so `main` reads as one commit per change.

## The command

```text
cd <absolute repo path> && git commit -F <absolute message file>
```

Run alone, never chained after a `git add` or before a `git push`.

- **`cd` and absolute paths** name the repo outright, so a commit never depends on which directory the shell happened to be in.
- **`-F`** takes the message from the file step 4 wrote and step 5 checked. `-m` would send text nothing has checked.
- **The header is at most 50 characters; count it before running the gate.**

## Which gate checks what

| Step | Gate | Checks |
|---|---|---|
| 1 | the repo's checks, run by hand | its full health gate ([Quality gates](quality-gates.md#the-hooks)) |
| 3 | review agents | the staged diff against the house standards |
| 5 and 7 | `commit-msg` hook | the message's format and the AI-attribution ban ([Quality gates](quality-gates.md#the-hooks)), and a change to a file on the suppression list ([lint](lint.md)) |
| 7 | `pre-commit` hook | the same `npm run check`, as the commit is made, on a protected branch |

Step 5 and step 7 run the same message gate on the same file, so a message that passed step 5 can't fail it at step 7. Never skip step 7's hooks with `--no-verify`, or a commit's `-n`: the pull request's check runs both gates again and fails.
