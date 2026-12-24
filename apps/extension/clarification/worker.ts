import { isCompanyUen, isProjectRef, isSimulator } from '../commitments/deposit';
import { getCommitment, mayObserve, memoryControl } from '../commitments/memory';
import { getLanguage, type Language } from '../language';
import type { Offer } from './observe';

export interface JourneyContext {
  offer: Offer;
  language: Language;
  expires: number;
  version: number;
  revision?: string;
  corrected?: boolean;
}

function readOffer(data: Partial<Offer> | undefined): Offer | undefined {
  const amountSgd = data?.amountSgd;
  if (!amountSgd || !Number.isInteger(amountSgd) || amountSgd <= 0 || amountSgd >= 1_000_000) return;
  if (data.item === 'bicycle' && (data.expected === 'receive' || data.expected === 'send'))
    return { item: data.item, expected: data.expected, amountSgd };
  if (data.item === 'appliances' && data.projectRef && isProjectRef(data.projectRef) &&
      data.businessUen && isCompanyUen(data.businessUen))
    return { item: data.item, projectRef: data.projectRef, businessUen: data.businessUen, amountSgd };
}

export function registerClarifications() {
  // Carry a tentative observation just to the next document in this tab.
  const pending = new Map<number, { origin: string; offer: Offer; expires: number; version: Promise<number | null> }>();
  chrome.tabs.onRemoved.addListener(tab => pending.delete(tab));
  chrome.permissions.onRemoved.addListener(({ origins }) => {
    for (const [tab, entry] of pending) {
      const { protocol, hostname } = new URL(entry.origin);
      if (origins?.includes(`${protocol}//${hostname}/*`)) pending.delete(tab);
    }
  });
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (!['lion:offer', 'lion:next', 'lion:still-current'].includes(message?.type)) return;
    const tab = sender.tab?.id;
    if (tab == null || sender.frameId !== 0 || sender.id !== chrome.runtime.id || !sender.url) return;
    const site = new URL(sender.url);
    if (!isSimulator(site)) return;
    if (message.type === 'lion:still-current') {
      const check = async () => {
        const control = await memoryControl();
        if (!control.enabled || control.version !== message.version || !await mayObserve(site.origin)) return false;
        if (!message.projectRef) return true;
        if (!isProjectRef(message.projectRef)) return false;
        const current = await getCommitment(site.origin, message.projectRef);
        return !!current && current.revision === message.revision;
      };
      void check().then(respond, () => respond(false));
      return true;
    }
    const prior = pending.get(tab);
    pending.delete(tab);
    if (message.type === 'lion:offer') {
      const offer = readOffer(message.offer);
      if (!offer || (offer.item === 'bicycle' && offer.expected === 'send')) return;
      const version = memoryControl().then(c => c.enabled ? c.version : null, () => null);
      const entry = { origin: site.origin, offer, expires: Date.now() + 60_000, version };
      pending.set(tab, entry);
      const discard = () => { if (pending.get(tab)?.version === version) pending.delete(tab); };
      void version.then(v => { if (v === null) discard(); });
      setTimeout(discard, 60_000);
      return;
    }
    if (!prior || prior.origin !== site.origin || prior.expires < Date.now()) return;
    const read = async (): Promise<JourneyContext | undefined> => {
      const control = await memoryControl();
      if (!control.enabled || control.version !== await prior.version || !await mayObserve(site.origin)) return;
      const { offer } = prior;
      const context = { offer, language: await getLanguage(), version: control.version, expires: Date.now() + 300_000 };
      if (offer.item === 'appliances') {
        const job = await getCommitment(site.origin, offer.projectRef);
        if (!job || job.activity !== 'kitchen-renovation' || job.milestone !== 'final-instalment' ||
            job.confidence !== 'user-confirmed' || job.amountSgd !== offer.amountSgd ||
            job.businessUen === offer.businessUen || !isCompanyUen(job.businessUen)) return;
        return { ...context, revision: job.revision, corrected: job.provenance === 'user-correction',
          expires: Math.min(job.expiresAt, context.expires) };
      }
      return context;
    };
    void read().then(respond, () => respond());
    return true;
  });
}
