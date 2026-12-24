export interface Deposit {
  projectRef: string;
  businessUen: string;
  amountSgd: number;
  depositSgd: number;
}

// The local simulator exposes a Singapore company UEN, a short project code
// and whole-dollar prices. Never fall back to other numbers or free text.
export function isCompanyUen(text: string) {
  return /^(19|20)\d{7}[A-Z]$/.test(text);
}

export function isProjectRef(text: string) {
  return /^[A-Z]{2}-\d{4}$/.test(text);
}

export function validDeposit(value: Deposit) {
  return isProjectRef(value.projectRef) && isCompanyUen(value.businessUen) &&
    [value.amountSgd, value.depositSgd].every(n => Number.isInteger(n) && n > 0 && n < 1_000_000);
}

export function isSimulator(url: URL) {
  return ['http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1'].includes(url.hostname);
}

export function visible(element: Element | null) {
  return element instanceof HTMLElement && element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    ? element.innerText.trim() : '';
}

export function price(text: string) {
  return /^S\$[1-9]\d{0,2}(,\d{3})?$/.test(text) ? Number(text.slice(2).replace(',', '')) : NaN;
}

export function visibleRows(main: Element | Document) {
  const fields = [...main.querySelectorAll('dl dt')];
  return (...labels: string[]) => {
    const matches = fields.filter(dt => labels.includes(visible(dt)));
    const dd = matches.length === 1 && matches[0]?.nextElementSibling;
    return dd && dd.matches('dd') ? dd : null;
  };
}

export function visibleFields(main: Element) {
  const row = visibleRows(main);
  return (...labels: string[]) => visible(row(...labels));
}

function readDeposit(submission?: SubmitEvent): Deposit | undefined {
  const main = document.querySelector('main');
  if (!main) return;
  const heading = visible(main.querySelector('h1'));
  const field = visibleFields(main);

  let deposit: string;
  if (submission) {
    if (!['Renovation agreement', '装修合约'].includes(heading) ||
        !main.contains(submission.submitter) || ![...main.querySelectorAll('p')].some(p =>
          /^(Pay both instalments to the same registered business\.|两笔款项须付给同一家注册公司。)/.test(visible(p)))) return;
    deposit = field('Deposit', '定金');
    if (![ `Accept & pay ${deposit} deposit`, `同意合约并支付 ${deposit} 定金` ].includes(visible(submission.submitter))) return;
  } else {
    if (!['Deposit paid', '定金已付'].includes(heading)) return;
    deposit = visible(main.querySelector('h1 + p'));
  }
  if (!['Kitchen renovation', '厨房装修'].includes(field('Project', '项目')) || !field('Contractor', '承包商')) return;
  const value = {
    projectRef: field('Project reference', '项目编号'),
    businessUen: field('UEN'),
    amountSgd: price(field('Final instalment', '尾款')),
    depositSgd: price(deposit),
  };
  return validDeposit(value) ? value : undefined;
}

export function watchDeposit() {
  if (!isSimulator(new URL(location.href))) return;
  function observe(event?: SubmitEvent) {
    if (event && (!event.isTrusted || !navigator.userActivation.isActive)) return;
    const deposit = readDeposit(event);
    if (deposit) void chrome.runtime.sendMessage({
      type: event ? 'lion:agreement' : 'lion:receipt', deposit,
    }).catch(() => {});
  }
  const receipt = () => observe();
  document.addEventListener('submit', observe, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', receipt, { once: true });
  else receipt();
  return () => {
    document.removeEventListener('submit', observe, true);
    document.removeEventListener('DOMContentLoaded', receipt);
  };
}
