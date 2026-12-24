# Product notes — maintain durable decisions

One note holds one topic used across builds. These are design decisions and illustrative cases. Check [build status](../../CONTEXT.md) separately.

## Inputs

- Working: a maintainer-approved change and the affected note selected via `../../AGENTS.md`.
- Reference: `overview.md`, `../../GLOSSARY.md` and the applicable decision in `../agents/domain.md`.
- New topic only: `../../_templates/product-note.md`.

## Process

1. Identify the decision that will outlast the current release. Keep deadlines, work estimates, acceptance checklists and implementation status in the tracker.
2. Edit its existing home. For a new topic, copy the template, choose a kebab-case filename and add a task route in [AGENTS.md](../../AGENTS.md).
3. Use `type` to distinguish `principle`, `policy`, `architecture` and `example`. Layer A is the brief, B is a topic, C is evidence. Mark approved decisions `agreed` and examples `illustrative`. Only public material belongs here.
4. Link related notes. Keep external findings scoped to the published guidance and replace sensitive examples with fictional ones. Record the change and its reason in Git.

## Outputs

An updated Markdown note and any links needed to reach it from the agent entry point.

## Check

Run `python3 -I _tools/links.py` from the repository root. A maintainer accepts the change when there are zero broken references and a new reader can reach the decision from the entry point in two reads or fewer without opening a build ticket.
