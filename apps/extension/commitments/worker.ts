import { isSimulator, validDeposit, type Deposit } from './deposit';
import { getCommitment, mayObserve, memoryControl, type Proposal } from './memory';

export function registerDeposits() {
  const agreements = new Map<number, { origin: string; deposit: Deposit; at: number; version: Promise<number | null> }>();
  const confirmation = chrome.runtime.getURL('confirm.html');
  let handoff: { target: string; proposal: Proposal } | undefined;

  chrome.tabs.onRemoved.addListener(id => agreements.delete(id));
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url) return;
    if (message.type === 'lion:proposal') {
      if (sender.url !== handoff?.target) return;
      const { proposal } = handoff;
      handoff = undefined;
      respond(proposal);
      return;
    }
    if (message.type !== 'lion:agreement' && message.type !== 'lion:receipt') return;
    const tab = sender.tab?.id;
    const url = new URL(sender.url);
    const deposit: Deposit = message.deposit;
    if (tab == null || !isSimulator(url) || !deposit || !validDeposit(deposit)) return;
    if (message.type === 'lion:agreement') {
      const version = memoryControl().then(c => c.enabled ? c.version : null, () => null);
      agreements.set(tab, { origin: url.origin, deposit, at: Date.now(), version });
      const discard = () => {
        if (agreements.get(tab)?.version === version) agreements.delete(tab);
      };
      void version.then(v => { if (v === null) discard(); });
      setTimeout(discard, 60_000);
      return;
    }
    const previous = agreements.get(tab);
    agreements.delete(tab);
    if (!previous || previous.origin !== url.origin || Date.now() - previous.at > 60_000 ||
        previous.deposit.projectRef !== deposit.projectRef || previous.deposit.businessUen !== deposit.businessUen ||
        previous.deposit.amountSgd !== deposit.amountSgd || previous.deposit.depositSgd !== deposit.depositSgd) return;

    const ask = async () => {
      if (!await mayObserve(url.origin)) return;
      const version = await previous.version;
      const control = await memoryControl();
      if (!control.enabled || version !== control.version) return;
      if (await getCommitment(url.origin, deposit.projectRef)) return;
      // A question may still be open when Chrome restarts the worker.
      const contexts = await chrome.runtime.getContexts({});
      if (handoff || contexts.some(c => c.documentUrl?.startsWith(confirmation))) return;
      // Bind a single-use handoff to the extension page. Even a valid
      // observation cannot write a commitment or answer the question.
      const target = `${confirmation}#${crypto.randomUUID()}`;
      handoff = { target, proposal: {
        origin: url.origin, projectRef: deposit.projectRef, businessUen: deposit.businessUen, amountSgd: deposit.amountSgd,
        memoryVersion: version,
      } };
      setTimeout(() => { if (handoff?.target === target) handoff = undefined; }, 60_000);
      await chrome.windows.create({ url: target, type: 'popup', focused: true, width: 480, height: 600 });
    };
    void ask().then(() => respond(), () => respond());
    return true;
  });
}
