# Issue tracker — GitHub Issues

Specs and tickets live in [Ayushjain8541/L.I.O.N.AI](https://github.com/Ayushjain8541/L.I.O.N.AI/issues). Check the target with `gh-axi repo view` before writing. Use `gh-axi` from a checkout, or `gh` for unsupported operations. Keep public issues, attachments and test data free of real personal data, secrets and private conversations.

**PRs as a request surface: no.**

## Approval gates

1. **`/to-spec`** — Scope one build. Link to the relevant product notes. Confirm the public behaviours to test and review the spec with the maintainer before publishing it as a parent issue.
2. **`/to-tickets`** — Propose individually verifiable end-to-end changes. Show each title, outcome, acceptance criteria and blockers. Get approval of the breakdown before publishing child issues in dependency order.
3. **`/implement-spec`** — Start only on explicit build authorisation. Select unclaimed child tickets whose blockers are satisfied. Run independent work in separate worktrees off one integration branch. Use `/tdd` at the agreed boundaries. A `ready-for-agent` parent is context for its children; never dispatch it alongside them.
4. **`/code-review`** — Compare the integration branch with its starting point for both repository standards and the parent spec. Fix findings and verify integrated behaviour before requesting review. Include closing references for the parent and delivered children in the integration PR.

Within a build, a blocker merged and verified on the integration branch may unblock the next worktree before the PR closes its issues. Record that commit on the blocker. Outside that build, use closed blockers. Never assume an agent's report alone proves integration.

## Operations

| Task | Command or convention |
| --- | --- |
| Read a ticket, parent and discussion | `gh-axi issue view N --full --comments`; inspect links with `gh-axi issue view N --fields parent,subIssues,blockedBy,assignees` |
| List candidates | `gh-axi issue list --state open --label ready-for-agent` |
| Publish approved work | `gh-axi issue create --title "…" --body-file PATH --label ready-for-agent` |
| Link child to spec | `gh-axi issue subissue add PARENT CHILD` |
| Block a child on a prerequisite | `gh-axi issue edit CHILD --add-blocked-by BLOCKER` for each dependency |
| Claim, comment and triage | `gh-axi issue edit N --add-assignee @me`, `gh-axi issue comment N --body "…"`, `gh-axi issue edit N --remove-label OLD --add-label NEW` |
| Resolve without a PR when requested | Comment with the verified result, then `gh-axi issue close N` |

If native relationships are unavailable, write `Part of #N` and `Blocked by: #X, #Y` in the child body. Check these references before dispatch. Use [the triage vocabulary](triage-labels.md) consistently.
