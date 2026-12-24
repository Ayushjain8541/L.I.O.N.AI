---
type: architecture
layer: B
access_tier: public
strength: agreed
description: Architectural direction, decision costs and the boundary between the browser and services.
---

# Architecture — spend reasoning effort where it changes the outcome

## Responsibilities

| Surface | Design direction |
| --- | --- |
| Browser | Chrome Manifest V3, WXT, React and TypeScript. Observe relevant events with permission. Keep structured personal context in IndexedDB via Dexie. |
| Companion | Next.js progressive web app for explicit mobile submissions, recovery and contact acknowledgement. Use Tailwind CSS and shadcn/ui for accessible shared controls. |
| Services | TypeScript API on Vercel. Supabase Auth and Postgres with row-level access controls for pairing and authorised incident summaries. Web Push with Resend email fallback. |
| Reasoning | One bounded investigation agent, interchangeable models through the Vercel AI SDK and a small set of tools. Follow [decision authority](../adr/0002-decision-authority.md). |
| Shared behaviour | A pnpm monorepo shares vocabulary, assessment types and policy across surfaces. Keep Singapore evidence and regional configuration separate from general reasoning. |

## Choose the cheapest sufficient check

These are available paths. Stop as soon as the evidence is sufficient. Strong local evidence can justify an immediate warning without an AI call.

1. Debounce repeated events. Reuse a recent decision only while the goal, action, relevant evidence and policy still match. Expire cached results and invalidate on corrections or material changes.
2. Check a locally cached versioned domain registry, deterministic rules and the [personal routine](protection.md). Aim for **zero external investigation requests and zero model calls** for unchanged, ordinary browsing.
3. For a narrow unresolved yes/no question, use a low-cost classifier. Allow uncertainty. For ambiguous language, use a small model to propose intent or extract a claim.
4. For a genuinely complex case, escalate to stronger reasoning. The agent can select relevant memory, inspect permitted page or link facts, compare information categories and consult TruthGuard. A single clarification may resolve the case faster.

Bound tool calls, tokens and time per incident. Aim for one or two model calls in a complex investigation, skipping unnecessary tiers. If an investigation times out, exceeds the budget or loses connectivity, retain local protection and explain any uncertainty. Never turn failure into a positive safety finding.

Apply [the data boundary](../adr/0001-local-memory.md) before any external call. A separate demonstration inspector may show completed checks, model routing, latency and estimated cost using synthetic cases. Keep it separate from the [senior experience](experience.md).

## Browser limits

Proactive checks require [granted site access](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts). [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) supports user-initiated checks. Inspect meaningful changes early; [some submission paths](https://html.spec.whatwg.org/multipage/forms.html#dom-form-submit-dev) bypass a normal submit listener. A missing event is insufficient evidence that no disclosure occurred.
