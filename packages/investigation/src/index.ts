import * as z from 'zod/mini';

export const maxOutputTokens = 48;
export const deadlineMs = 12_000;
export const hostedPaymentDeadlineMs = 5_000;
export const factsSchema = z.union([
  z.strictObject({ kind: z.literal('benefit'), scheme: z.literal('cdc'), detail: z.literal('mobile') }),
  z.strictObject({ kind: z.literal('benefit'), scheme: z.literal('gst'), detail: z.literal('bank') }),
  z.strictObject({
    kind: z.literal('competing-payments'),
    invoice: z.enum(['handover', 'delivery', 'unclear']),
    available: z.enum(['instalment', 'order', 'both']),
  }),
]);
export type Facts = z.infer<typeof factsSchema>;

// Limit decompressed bytes, including chunked replies without Content-Length.
export function boundedResponse(response: Response, limit: number) {
  if (!response.body) throw new Error('Empty response');
  const body = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      limit -= chunk.byteLength;
      if (limit < 0) throw new Error('Response too large');
      controller.enqueue(chunk);
    },
  }));
  return new Response(body, { status: response.status, headers: response.headers });
}

export const benefitChoices = ['cdc-mobile', 'gst-payout', 'clarify'] as const;
export const paymentChoices = ['compare-instalment', 'compare-order', 'clarify'] as const;
const resultSchema = z.strictObject({
  check: z.union([z.enum(benefitChoices), z.enum(paymentChoices)]),
  proposal: z.optional(z.enum(['instalment', 'order'])),
  usage: z.strictObject({
    inputTokens: z.int().check(z.minimum(1), z.maximum(512)),
    outputTokens: z.int().check(z.minimum(1), z.maximum(maxOutputTokens)),
    estimatedMicroUsd: z.int().check(z.minimum(0), z.maximum(76)),
  }),
});

// A tentative purchase can accompany only its own read. It supplies no
// evidence, confirmation, arbitrary fields, permission or durable write.
export function readChoice(facts: Facts, value: unknown) {
  const result = resultSchema.safeParse(value);
  if (!result.success) return null;
  const { check, proposal } = result.data;
  if (proposal && (facts.kind !== 'competing-payments' || check !== `compare-${proposal}`)) return null;
  if (check === 'clarify') return result.data;
  if (facts.kind === 'benefit') {
    if (check === 'cdc-mobile' && facts.scheme === 'cdc') return result.data;
    if (check === 'gst-payout' && facts.scheme === 'gst') return result.data;
  } else {
    if (check === 'compare-instalment' && facts.available !== 'order') return result.data;
    if (check === 'compare-order' && facts.available !== 'instalment') return result.data;
  }
  return null;
}
