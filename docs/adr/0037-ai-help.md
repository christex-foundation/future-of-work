# ADR-0037: AI help for task writing and review

- Status: Accepted
- Date: 2026-12-02
- Deciders: CTO (FoW Technical Specification v0.10, OD-8 closed 2 Dec 2026)
- Relates to: spec v0.10 §8, §10, and §18.2 (OD-8); [system context](../architecture/system-context.md)

## Context and problem statement

The platform offers AI help when someone writes or reviews a task. Prompts go through OpenRouter. The prompts must not carry personal data. Providers must not train on or retain those prompts. Usage must stop when the monthly credit cap is reached, and the task flow must still work.

## Decision drivers

- OD-8 in spec v0.10: AI features at launch; task-writing and review help only; prompts carry task text only; no email, phone, NIN, gender, or disability data in prompts; OpenRouter is set to providers that do not train on or retain prompts; a hard monthly credit cap.
- Personal data must not leave the app in a prompt, even by accident.
- The task flow must work when AI help is off, unset, or over the cap.

## Considered options

1. No AI help at launch
2. Call one model provider directly
3. OpenRouter, with a single prompt builder, provider data-policy routing, and a hard monthly credit cap (chosen)

## Decision outcome

Option 3.

AI help is only for writing and reviewing tasks.

A single server-side module builds every prompt. It takes an allowlist of task fields. It does not accept a user object. Prompts carry task text only. A unit test asserts that the builder rejects or omits personal fields, including email, phone, NIN, gender, and disability data.

Calls to OpenRouter use its provider data-policy routing settings so that only providers that do not train on or retain prompts can receive the request. That policy is configuration, not an account-by-account list.

A hard monthly credit cap applies. When the cap is reached, or when the OpenRouter key is unset or the service is unavailable, AI help turns off. The task flow still works without it.

### Consequences

- Good: one module is the only place that can build a prompt, so personal fields cannot slip in through a second path. The task flow does not depend on the AI vendor. The model behind OpenRouter can change without a new integration.
- Bad: the monthly cap can turn AI help off for the rest of that period. Routing only to providers that do not train on or retain prompts can exclude some models.

### Confirmation

A unit test asserts that the prompt builder rejects or omits personal fields. When the cap is reached, AI help is unavailable, and the task can still be written and reviewed by hand.
