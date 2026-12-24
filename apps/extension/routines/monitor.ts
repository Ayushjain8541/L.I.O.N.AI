import type { DisclosureEvent } from '../disclosure/protect';
import { observeDisclosure } from '../disclosure/observe';
import { deliveryScope, validScope } from './scope';
import { showQuestion } from './question';

export function watchRoutines() {
  interface Edit {
    form: HTMLFormElement;
    key: string;
    quietUntil?: number;
    close?: () => void;
  }
  let active: Edit | undefined;

  function clear() {
    active?.close?.();
    active = undefined;
  }

  function onDisclosure({ request, outcome }: DisclosureEvent) {
    // Viewing an ordinary delivery form is not an incident.
    if (outcome === 'requested' && !request.concern) return;
    clear();
    void chrome.runtime.sendMessage({ type: 'lion:disclosure', categories: request.categories, outcome }).catch(() => {});
  }

  function current(form: HTMLFormElement) {
    if (!document.contains(form)) return;
    const request = observeDisclosure(form);
    if (!request || Array.from(document.forms).some(other => other !== form && observeDisclosure(other)?.concern)) return;
    return deliveryScope(form, request);
  }

  async function inspect(form: HTMLFormElement) {
    const scope = current(form);
    if (!scope) return clear();
    const key = JSON.stringify(scope);
    if (active?.form === form && active.key === key) return;
    clear();
    const pending: Edit = { form, key };
    active = pending;
    const unchanged = () => active === pending && JSON.stringify(current(form)) === key;
    if (!validScope(scope)) {
      const language = await chrome.runtime.sendMessage({ type: 'lion:language' }).catch(() => 'en');
      if (unchanged()) active.close = showQuestion(language, scope);
      return;
    }
    const reply = await chrome.runtime.sendMessage({ type: 'lion:routine', scope }).catch(() => null);
    if (!reply || !unchanged()) return;
    if (reply.quietUntil) {
      pending.quietUntil = reply.quietUntil;
      return;
    }
    active.close = showQuestion(reply.language, scope, reply.version === null ? undefined : async () => {
      if (!unchanged()) return false;
      const saved = await chrome.runtime.sendMessage({ type: 'lion:remember', scope, version: reply.version }).catch(() => null);
      pending.quietUntil = saved?.quietUntil;
      return !!pending.quietUntil;
    });
  }

  function edit(event: Event) {
    if (!event.isTrusted || !(event.target instanceof HTMLInputElement)) return;
    const form = event.target.form;
    if (active?.quietUntil && active.quietUntil <= Date.now()) clear();
    if (form && active?.form !== form) void inspect(form);
  }

  window.addEventListener('input', edit, true);
  return {
    onDisclosure,
    reset: clear,
    check() { if (active) void inspect(active.form); },
    stop() {
      clear();
      window.removeEventListener('input', edit, true);
    },
  };
}
