import { extractBenefit, type BenefitClaim } from "@lion/truthguard";

export interface Submission {
  claim: BenefitClaim | null;
  linkOnly: boolean;
}

export function messageStatus(text: string) {
  // TruthGuard only reads the first 8,000 characters. Never assess a partial message.
  if (text.length > 8000) return "tooLong";
  return text.trim() ? "ready" : "empty";
}

// A scheme mentioned in a destination can suggest a guide. Never promote
// even an exact host to a browser-observed service or a verified claim.
function linkHint(link: string): BenefitClaim | null {
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link.replace(/^\/\//, "")}`);
    const destination = url.hostname + url.pathname;
    const cdc = /\b(?:vouchers\.cdc\.gov\.sg|go\.gov\.sg\/cdcv|cdc[-_.]?vouchers?)\b/i.test(destination);
    const gst = /\bgst[-_.]?vouchers?\b/i.test(destination);
    if (cdc !== gst) return { scheme: cdc ? "cdc" : "gst", request: "unknown" };
  } catch {
    // Malformed links also remain unverified.
  }
  return null;
}

export function readSubmission(raw: string): Submission {
  const text = raw.trim();
  const link = /(?:(?:https?:)?\/\/|\b[a-z0-9-]+\.[a-z]{2,}\b)[^\s，。！？、]*/gi;
  const message = text.replace(link, " ").trim();
  if (!message) return { linkOnly: true, claim: /\s/.test(text) ? null : linkHint(text) };
  return { linkOnly: false, claim: extractBenefit(message, "sms") };
}
