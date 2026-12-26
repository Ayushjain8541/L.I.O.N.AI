# L.I.O.N. — where decisions live

The repository holds a product knowledge bundle. Matt Pocock’s engineering skills use it across builds. A new build changes the work queue; a new product decision changes the bundle.

| Question | Authoritative location |
| --- | --- |
| Who is this for? What should stay true across releases? | [Product brief](docs/product/overview.md) and the topic selected in [AGENTS.md](AGENTS.md) |
| What does a term mean? | [Glossary](GLOSSARY.md) |
| Why is an architectural constraint in place? | [Decision records](docs/agents/domain.md) |
| What belongs in this particular build? | Approved parent spec in [GitHub Issues](https://github.com/Ayushjain8541/L.I.O.N.AI/issues) |
| How do I reproduce the local simulation and inspect its limits? | [Setup](README.md#try-it-in-chrome), [judge walkthrough](apps/extension/entrypoints/judge/CONTEXT.md) and [verification evidence](docs/verification.md) |
| Where are the guided checks, Leo and site access documented? | [Companion](apps/companion/CONTEXT.md), [extension](apps/extension/CONTEXT.md) and [shared Leo components](packages/leo/CONTEXT.md) |
| What can start, what passed, what shipped? | [Ticket dependencies, review and merged code](docs/agents/issue-tracker.md) |

## Reading order

1. Read the short brief (A). For a build, obtain the assigned issue, its comments and the parent scope.
2. Select the relevant topic (B), terms and decisions. Give a fresh agent those paths and issue IDs.
3. Consult examples and external evidence (C) for a specific question. Check current official guidance before making a live claim.

If an issue conflicts with a protection boundary, flag the exact conflict and ask the maintainer before proceeding. A narrower release can defer a feature. Changing a durable decision requires explicit agreement and a [context update](docs/product/CONTEXT.md).

## State

Git history records changes to product knowledge. For parallel builds, GitHub is the shared record of status and approvals across worktrees. This replaces a local ICM run log so agents never have to reconcile two ticket queues.
