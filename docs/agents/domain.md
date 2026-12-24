# Domain docs — terminology and decisions

L.I.O.N. has one product vocabulary across the browser extension, companion and Trusted Circle.

Before exploring a change, read the relevant entries in the [root glossary](../../GLOSSARY.md) and the decisions that affect it:

- [0001 — Keep personal security memory on the device](../adr/0001-local-memory.md): storage, AI requests, alerts, screenshots and diagnostics.
- [0002 — Keep intervention authority outside the model](../adr/0002-decision-authority.md): tools, permissions, evidence and memory writes.

Use those terms in issues, examples, tests and reviews. When a term is genuinely missing, settle its meaning with the maintainer and update the glossary via `/domain-modeling`. Keep implementation details in the applicable product note or build spec.

If a proposal conflicts with a decision, identify the record and the behaviour that would change. For an approved, hard-to-reverse trade-off, write the next numbered decision under `docs/adr/`, explain the reason and update these links. Use [the product note contract](../product/CONTEXT.md) for other durable changes.
