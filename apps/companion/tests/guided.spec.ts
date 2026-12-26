import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("WhatsApp manual paste, screenshot alternative and keyboard return preserve an unfinished draft",async({page})=>{
  await page.clock.setFixedTime(new Date("2026-12-25T12:00:00+08:00"));
  await page.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:undefined}));
  await page.goto("/");
  await page.getByRole("button",{name:/WhatsApp/}).press("Enter");
  await page.getByRole("button",{name:"Paste message"}).press("Enter");
  await expect(page.locator("#feedback")).toContainText("Ctrl");
  const box=page.getByRole("textbox");
  await expect(box).toBeFocused();
  const draft="To claim your CDC Vouchers, send your banking details.";
  await box.fill(draft);
  await page.getByRole("button",{name:/instead/}).press("Enter");
  await page.getByRole("button",{name:"Back"}).press("Enter");
  await expect(box).toHaveValue(draft);
  await page.getByRole("button",{name:"Check this message"}).press("Enter");
  await expect(page.getByText(/High risk/)).toBeVisible();
  await expect(page.getByRole("heading",{level:1})).toBeFocused();
});

test("tablet link entry never visits a pasted address and exposes help in Chinese",async({page})=>{
  const visits:string[]=[];
  page.on("request",req=>visits.push(req.url()));
  await page.setViewportSize({width:768,height:1024});
  await page.goto("/#zh-Hans");
  await page.getByRole("button",{name:"大字"}).click();
  await page.getByRole("button",{name:/检查网站链接/}).click();
  await page.getByRole("textbox").fill("https://fictional.test/avoid");
  await page.getByRole("button",{name:"检查这个链接"}).click();
  await expect(page.getByRole("heading",{level:1})).toContainText("请勿打开");
  expect(visits.join()).not.toContain("fictional");
  await page.getByRole("link",{name:"我可能被骗了"}).click();
  await expect(page.getByRole("heading",{level:1})).toContainText("发生了什么事");
});

test("failed official refresh can retry without sending private text",async({page})=>{
  await page.clock.install({time:new Date("2027-01-30T12:00:00+08:00")});
  let calls=0;
  await page.route("**/api/truthguard*",route=>{
    expect(new URL(route.request().url()).search).toBe("?scheme=cdc");
    calls++;
    return route.abort();
  });
  await page.goto("/");
  await page.getByRole("textbox").fill("Claim CDC Vouchers. Send your bank details. fictional");
  await page.getByRole("button",{name:"Check now"}).click();
  await expect(page.getByText(/15 minutes/)).toBeVisible();
  await page.clock.fastForward("15:01");
  await page.getByRole("button",{name:"Try again"}).click();
  await expect.poll(()=>calls).toBe(2);
  await expect(page.getByRole("heading",{level:1})).toContainText("Don’t reply",{ignoreCase:true});
});

test("home accessibility at small, medium and wide sizes",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("textbox")).toBeEnabled();
  for(const width of [320,768,1366]){
    await page.setViewportSize({width,height:844});
    expect((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id)).toEqual([]);
    await page.evaluate(()=>document.documentElement.style.fontSize="200%");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await page.evaluate(()=>document.documentElement.style.fontSize="");
  }
});
