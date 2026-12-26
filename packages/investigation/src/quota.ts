import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { boundedResponse } from '#contract';

const counter = 'lion-ai-attempts.txt';
const limit = 20;

// One private counter for the whole demo, across cold starts and deployments.
// Only the operator can initialise it. A lost response never refunds a slot.
export async function reserveAttempt(abortSignal: AbortSignal) {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return 503;
  try {
    const current = await get(counter, { access: 'private', token, useCache: false, abortSignal });
    if (current?.statusCode !== 200 || !current.blob.etag) return 503;
    const value = await boundedResponse(new Response(current.stream), 2).text();
    if (!/^(0|[1-9]\d?)$/.test(value)) return 503;
    const used = Number(value);
    if (used >= limit) return 429;
    // A concurrent request reading the same version must lose this update.
    await put(counter, String(used + 1), {
      access: 'private', token, addRandomSuffix: false, ifMatch: current.blob.etag, abortSignal,
    });
    return 200;
  } catch (error) {
    return error instanceof BlobPreconditionFailedError ? 429 : 503;
  }
}
