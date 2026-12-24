import { category, type Category, type DisclosureObservation } from '../disclosure/observe';

// Only recognise fixed public destinations. Never save arbitrary paths, query
// strings, page text or fingerprints of them to distinguish two actions.
const routes = { home: '/', submit: '/send', delivery: '/delivery', shipping: '/shipping',
  address: '/address', checkout: '/checkout', order: '/order' };
export interface DeliveryScope {
  activity: 'delivery';
  categories: Category[];
  route: string;
}

export function validScope(scope: DeliveryScope) {
  return scope?.activity === 'delivery' && typeof scope.route === 'string' && Object.hasOwn(routes, scope.route) &&
    Array.isArray(scope.categories) && scope.categories.includes('address') && scope.categories.length <= 3 &&
    scope.categories.every(c => ['address', 'email', 'phone'].includes(c));
}

// Familiarity covers sending ordinary delivery details directly to this
// shop. Recipient names, money instructions and other purposes fall outside
// that narrow vocabulary. Never store the text used to make this distinction.
function ordinary(text: string) {
  return !text.replace(/\b(?:delivery|shipping|parcel|address|street|details|information|contact|mobile|phone|number|telephone|email|update|save|send|continue|submit|confirm|your|my|for|the)\b/gi, '')
    .replace(/快递|送货|包裹|配送|收货|地址|资料|详情|手机|电话|号码|电子邮箱|邮箱|更新|保存|发送|继续|提交|确认|您的/g, '')
    .replace(/[\s:：*()-]/g, '');
}

function simpleDelivery(form: HTMLFormElement) {
  if (!ordinary(Element.prototype.getAttribute.call(form, 'aria-label') ?? '') ||
      Element.prototype.matches.call(form, '[aria-labelledby],[target],[enctype]')) return false;
  const walker = document.createTreeWalker(form, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('textarea,select,script,style')) continue;
    if (!ordinary(node.textContent ?? '')) return false;
  }
  const fields: HTMLFormControlsCollection = Reflect.get(HTMLFormElement.prototype, 'elements', form);
  return Array.from(fields).every(field => {
    if (!Node.prototype.contains.call(form, field) ||
        field.matches('[aria-labelledby],[formaction],[formmethod],[formtarget],[formenctype]') ||
        !ordinary(field.getAttribute('aria-label') ?? '')) return false;
    if (field instanceof HTMLButtonElement || field instanceof HTMLFieldSetElement) return true;
    return field instanceof HTMLInputElement && ['text', 'email', 'tel'].includes(field.type) &&
      /^(?:on|off|(?:shipping )?(?:street-address|address-line[123]|email|tel))?$/.test(field.autocomplete) &&
      !field.matches(':disabled') && !field.readOnly && field.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      !!category(field);
  });
}

export function deliveryScope(form: HTMLFormElement, request: DisclosureObservation) {
  if (request.concern || !request.categories.includes('address')) return;
  const action: string = Reflect.get(HTMLFormElement.prototype, 'action', form);
  const method: string = Reflect.get(HTMLFormElement.prototype, 'method', form);
  const route = method === 'post' && request.destination === request.site && simpleDelivery(form)
    ? Object.entries(routes).find(([, path]) => action === request.site + path)?.[0] : undefined;
  return { activity: request.activity, categories: request.categories, route: route ?? 'unknown' };
}
