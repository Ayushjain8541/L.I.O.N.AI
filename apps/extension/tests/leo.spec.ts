import {expect,grantSite,screen,openPopup} from './chrome';
import {test} from './renovation';

test('Leo opens the real toolbar, shows site status, drags and leaves on revocation', async({installed,demo})=>{
  test.setTimeout(45000);
  const p=installed.pages()[0]!;
  await p.setViewportSize({width:1280,height:720});
  await p.goto(demo+'/ledger');
  await grantSite(p);
  const names=async()=> (await screen(p)).map(n=>n.name);
  await expect.poll(names).toContain('Talk to Leo');
  await p.mouse.click(1210,650);
  await expect.poll(names).toContain('Background checks on');
  expect(await names()).toContain(new URL(demo).hostname);
  const popupPromise=installed.waitForEvent('page',{timeout:5000});
  await p.keyboard.press('Enter');
  const popup=await popupPromise;
  await expect(popup.getByRole('button',{name:'Ask L.I.O.N.'})).toBeVisible();
  await popup.close();
  await p.bringToFront();
  await p.mouse.click(1210,650);
  await expect.poll(names).toContain('Page summary');
  await p.keyboard.press('Escape');
  await p.mouse.move(1210,650);await p.mouse.down();await p.mouse.move(300,400,{steps:10});await p.mouse.up();
  await p.mouse.click(300,400);
  await expect.poll(names).toContain('Page summary');
  await p.keyboard.press('Escape');
  const settings=await openPopup(p);
  await settings.getByRole('button',{name:'Settings'}).click();
  await settings.getByRole('button',{name:'Turn off site access'}).click();
  await expect.poll(names).not.toContain('Talk to Leo');
});

test('Leo respects reduced motion and answers with field categories only',async({installed})=>{
  const p=installed.pages()[0]!;
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.setViewportSize({width:1280,height:720});
  await p.route('https://shop.test/**',r=>r.fulfill({contentType:'text/html',body:'<label>Email<input type="email" value="private@example.test"></label>'}));
  await p.goto('https://shop.test/');
  await grantSite(p);
  const names=async()=> (await screen(p)).map(n=>n.name);
  await expect.poll(names).toContain('Talk to Leo');
  await p.mouse.click(1210,650);
  await expect.poll(names).toContain('Page summary');
  const privateNodes=async()=> (await names()).filter(n=>n?.includes('private@example.test')).length;
  const before=await privateNodes();
  expect(await names()).not.toContain('Pause movement');
  await p.keyboard.press('Tab');await p.keyboard.press('Enter');
  await expect.poll(async()=>(await names()).join(' ')).toContain('asks for an email address');
  expect(await names()).toContain('This page asks for an email address. Check who will receive it before sharing.');
  // The original input remains in the bank-independent page’s accessibility tree.
  expect(await privateNodes()).toBe(before);
  await p.keyboard.press('Escape');
  await p.mouse.click(1210,650);
  for(let i=0;i<2;i++)await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  await expect.poll(names).not.toContain('Page summary');
  expect(await names()).toContain('Talk to Leo');
});

test('portrait keeps the same skeleton across interruptions and sleeps on danger', async ({installed}) => {
  const page = installed.pages()[0]!;
  await page.route('https://shop.test/**', route => route.fulfill({contentType:'text/html',body:'Shop'}));
  await page.goto('https://shop.test/');
  const popup = await openPopup(page);
  const portrait = popup.locator('h1 [data-mood]');
  await expect(portrait.locator('svg')).toBeVisible();
  const sample = () => portrait.evaluate(el => el.shadowRoot!.querySelector('svg')!.innerHTML);
  const base = await sample();
  await expect.poll(sample).not.toBe(base);
  const kept = await portrait.evaluate(async el => {
    const svg = el.shadowRoot!.querySelector('svg')!;
    for (const mood of ['analysing','resolved','caution','safe','danger']) {
      el.setAttribute('data-mood',mood);
      await new Promise(resolve => setTimeout(resolve,100));
      if (svg !== el.shadowRoot!.querySelector('svg') || /NaN|Infinity/.test(svg.innerHTML)) return false;
    }
    return true;
  });
  expect(kept).toBe(true);
  await popup.waitForTimeout(1100);
  const stopped = await sample();
  await popup.waitForTimeout(250);
  expect(await sample() === stopped).toBe(true);
  await popup.emulateMedia({reducedMotion:'reduce'});
  await portrait.evaluate(el => el.setAttribute('data-mood','analysing'));
  const fixed = await sample();
  expect(fixed !== stopped).toBe(true);
  await popup.waitForTimeout(300);
  expect(await sample() === fixed).toBe(true);
});
