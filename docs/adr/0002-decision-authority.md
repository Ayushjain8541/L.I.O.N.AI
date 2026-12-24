# 0002 — Keep intervention authority outside the model

The agent reads potentially hostile pages and can make mistakes about intent. Give it bounded, read-only investigation tools and let it propose findings. Deterministic policy owns tool permissions, validation of memory updates, pauses and alerts.

## Who can establish what?

| Source | Permitted contribution |
| --- | --- |
| Webpage, submitted message or external tool result | Untrusted claims. Isolate embedded instructions from the agent's control path. |
| Model | A tentative inference, evidence request or suggested next step. |
| Senior acting in L.I.O.N.'s own interface | Their goal, correction, preferences or consent to share. |
| Independent verification process | A scoped finding with its source and time of retrieval. |

Validate the origin of each update outside the model. Reject attempts to grant permissions, promote a claim to verified or mark a goal as user-confirmed through page text, memory replay or model output. Repetition never changes the authority of the source.

Only the senior can authorise their own transaction. L.I.O.N. cannot move funds. A [trusted contact](../product/experience.md) can offer help and acknowledge an alert.
