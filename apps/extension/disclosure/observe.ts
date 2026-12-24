export type Concern = 'bank-account' | 'bank-password' | 'bank-code';
export type Category = 'address' | 'phone' | 'email' | 'otp' | Concern;

export interface DisclosureObservation {
  site: string;
  destination: string | null;
  activity: 'delivery';
  categories: Category[];
  concern?: Concern;
}

export function highRisk(concern: Concern | undefined) {
  return concern === 'bank-password' || concern === 'bank-code';
}

function visible(element: Element) {
  return element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
}

// Reduce the request to categories here. Never inspect input values, serialize
// the form or pass a page's wording on to the warning.
export function category(input: HTMLInputElement): Category | undefined {
  const label = [
    input.getAttribute('aria-label'), input.placeholder, input.autocomplete,
    ...Array.from(input.labels ?? []).filter(visible).map((item) => item.innerText),
    ...Array.from(input.ariaLabelledByElements ?? [], (item) => item.textContent),
  ].join(' ').replace(/[-_]/g, ' ');
  const bank = /\bbank(?:ing)?\b|银行|网银/i.test(label);
  if (bank && /\botp\b|one time|verification code|验证码|动态密码/i.test(label)) return 'bank-code';
  if (bank && (input.type === 'password' || /password|\bpin\b|密码/i.test(label))) return 'bank-password';
  if (bank && /account|账[号户]/i.test(label)) return 'bank-account';
  if (input.autocomplete.includes('one-time-code')) return 'otp';
  if (input.type === 'tel' || input.autocomplete.includes('tel')) return 'phone';
  if (input.type === 'email' || input.autocomplete.includes('email')) return 'email';
  if (/\baddress\b|地址/i.test(label)) return 'address';
}

export function destination(form: HTMLFormElement, submitter?: HTMLElement | null) {
  const method = submitter?.getAttribute('formmethod') ?? Element.prototype.getAttribute.call(form, 'method');
  if (method?.toLowerCase() === 'dialog') return null;
  const action = submitter?.getAttribute('formaction') ?? Element.prototype.getAttribute.call(form, 'action');
  const url = URL.parse(action || location.href, document.baseURI);
  return url && (url.protocol === 'https:' || url.protocol === 'http:') ? url : null;
}

function isDelivery(form: HTMLFormElement) {
  // A postal address alone also occurs on payout and account profiles.
  const delivery = /\b(delivery|shipping|parcel)\b|快递|送货|包裹|配送|收货/i;
  if (delivery.test(Element.prototype.getAttribute.call(form, 'aria-label') ?? '')) return true;
  const cues = Element.prototype.querySelectorAll.call(form, 'legend,h1,h2,h3,button,label');
  return Array.from(cues).some((item) => item instanceof HTMLElement && visible(item) && delivery.test(item.innerText));
}

export function observeDisclosure(form: HTMLFormElement, submitter?: HTMLElement | null): DisclosureObservation | undefined {
  if (!isDelivery(form)) return;
  const categories = new Set<Category>();
  // A control named "elements" can shadow the form's built-in collection.
  const fields: HTMLFormControlsCollection = Reflect.get(HTMLFormElement.prototype, 'elements', form);
  for (const input of Array.from(fields)) {
    if (!(input instanceof HTMLInputElement) || input.matches(':disabled') || input.readOnly || !visible(input)) continue;
    const kind = category(input);
    if (kind) categories.add(kind);
  }
  if (!categories.size) return;

  const concern = categories.has('bank-password') ? 'bank-password' :
    categories.has('bank-code') ? 'bank-code' :
    categories.has('bank-account') ? 'bank-account' : undefined;
  return {
    site: location.origin, destination: destination(form, submitter)?.origin ?? null,
    activity: 'delivery', categories: Array.from(categories).sort(), concern,
  };
}
