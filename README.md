# L.I.O.N. — Local Intelligent Online Navigator

**L.I.O.N. helps older adults in Singapore stay independent online.** Designed for people aged 60 and above, it’s an intent-aware AI scam prevention agent that remembers what a senior is trying to accomplish and intervenes when an action conflicts with that goal.

## When every step looks legitimate

A scam can unfold over weeks through familiar conversations, genuine websites and everyday payments. Checking each message or link in isolation can miss the one detail that changed. Seniors are left to spot it themselves, and family members cannot always be there to help.

**What if the bank is genuine, the bill is expected and the amount is right, but the money is going to the wrong company?**

In our [fictional renovation scenario](docs/product/singapore.md#renovation-a-diverted-instalment), Madam Lim, 68, is about to pay S$18,400. The clue is on a deposit receipt from weeks ago. The [planned demo](https://github.com/Ayushjain8541/L.I.O.N.AI/issues/1) shows how L.I.O.N. uses that earlier commitment to stop the diverted payment in a simulated bank.

## How L.I.O.N. helps

1. **Remember** the senior’s goal across visits using a small, private record on their device.
2. **Reason** about what the next action would do. If the connection is unclear, ask one short question.
3. **Intervene** while there is still time to act. Explain the risk in plain language and offer one clear next step.

The browser extension works quietly on permitted sites. Seniors can choose to involve a trusted contact and retain control over what they share.

## Explore the project

- [Product direction and limits](docs/product/overview.md)
- [Singapore examples and official guidance](docs/product/singapore.md)
- [Agent entry point](AGENTS.md) · [Product vocabulary](GLOSSARY.md)
- [Build specs and tickets](https://github.com/Ayushjain8541/L.I.O.N.AI/issues)

The product notes describe the intended experience. Check the associated issues and merged code for delivery status.

To check internal documentation links and input paths, run `python3 -I _tools/links.py` from the repository root. The checker comes from ICM Architect and carries its [own MIT licence](_tools/ICM-LICENSE).
