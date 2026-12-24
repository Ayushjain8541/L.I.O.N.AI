import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-24T12:00:00+08:00"));
});

test("a senior can reach the bank first without signing in or entering any details", async ({ page }) => {
  await page.goto("/recovery");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What happened?");
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.getByRole("button", { name: /sent money or shared bank details/ }).tap();
  const firstStep = page.getByRole("heading", { level: 1 });
  await expect(firstStep).toHaveText("Call your bank now");
  await expect(firstStep).toBeFocused();
  await expect(page.getByText(/on the back of your card/)).toBeVisible();
  await expect(page.getByRole("link", { name: /bank hotlines/ })).toHaveAttribute(
    "href", "https://www.scamshield.gov.sg/bank-s-anti-scam-hotline/",
  );
});

test("the checked Singapore directory can be used offline without sending the choice", async ({ page, context }) => {
  await page.goto("/recovery?phone=00000000");
  await page.waitForLoadState("networkidle");
  const traffic: string[] = [];
  context.on("request", request => traffic.push(request.url()));
  await context.setOffline(true);
  await page.getByRole("button", { name: /sent money/ }).tap();
  await page.getByText("Show bank numbers").tap();
  await expect(page.getByText(/Checked 24 Dec 2026/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/From Singapore/)).toBeVisible();
  // Domestic dial strings from ScamShield's bank directory, 24 Dec 2026. Never place calls.
  for (const [bank, number] of Object.entries({
    "DBS / POSB": "18003396963",
    OCBC: "63633333",
    UOB: "62550160",
    Citibank: "63375519",
    CIMB: "63337777",
    HSBC: "18004722669",
    Maybank: "18006292265",
    "Standard Chartered": "67477000",
  })) {
    const call = page.getByRole("link", { name: new RegExp(bank) });
    await expect(call).toHaveAttribute("href", `tel:${number}`);
    expect((await call.innerText()).replace(/\D/g, "")).toBe(number);
  }
  await expect(page.getByText(/00000000/)).toHaveCount(0);
  expect(traffic).toEqual([]);
});

test("dial links retire while the directory is open, including after a suspended tab resumes", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-03-23T23:59:55+08:00") });
  await page.goto("/recovery");
  await page.getByRole("button", { name: /sent money/ }).tap();
  await page.getByText("Show bank numbers").tap();
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(8);
  await page.clock.fastForward(6_000);
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(page.getByText(/cannot confirm/)).toBeVisible();
  await page.clock.setSystemTime(new Date("2027-03-22T12:00:00+08:00"));
  await page.reload();
  await page.getByRole("button", { name: /sent money/ }).tap();
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(8);
  await page.clock.setSystemTime(new Date("2027-04-01T12:00:00+08:00"));
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
});

test("after review expires only independent ways to reach the bank remain", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-04-01T12:00:00+08:00"));
  await page.goto("/recovery");
  await page.getByRole("button", { name: /sent money/ }).tap();
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(page.getByText(/cannot confirm/)).toBeVisible();
  await expect(page.getByText(/on the back of your card/)).toBeVisible();
  await expect(page.getByRole("link", { name: /bank hotlines/ })).toHaveAttribute(
    "href", "https://www.scamshield.gov.sg/bank-s-anti-scam-hotline/",
  );
});

test("after calling, a senior can keep evidence private, report to police and protect accounts", async ({ page }) => {
  await page.goto("/recovery");
  await page.getByRole("button", { name: /sent money/ }).tap();
  await page.getByText("Make a police report").tap();
  await expect(page.getByText(/keep.*messages.*receipts.*private/i)).toBeVisible();
  await expect(page.getByText(/Neighbourhood Police Centre/)).toBeVisible();
  const report = page.getByRole("link", { name: /Report online/ });
  await expect(report).toHaveAttribute("href", "https://www.police.gov.sg/e-services/lodge-police-report");
  await page.getByText("Secure your accounts").tap();
  await expect(page.getByText(/change.*password/i)).toBeVisible();
  await expect(page.getByText(/two-step verification/i)).toBeVisible();
  await page.getByText("Ask someone you trust").tap();
  await expect(page.getByText(/sit with you/)).toBeVisible();
  await page.getByText("Official sources").tap();
  await expect(page.getByRole("link", { name: /evidence/ })).toHaveAttribute(
    "href", "https://www.scamshield.gov.sg/important-information-for-police-report/",
  );
  // Intercept the deliberate outbound visit. Never submit a report.
  await page.route("https://www.police.gov.sg/**", route => route.fulfill({ body: "Test police page" }));
  const outbound = page.waitForRequest("https://www.police.gov.sg/**");
  await report.click();
  expect((await outbound).headers()).not.toHaveProperty("referer");
});

test("email or social media access has its own first step and a way to prioritise money at risk", async ({ page }) => {
  await page.goto("/recovery");
  const choice = page.getByRole("button", { name: /email or social media/ });
  await expect(choice).toBeVisible();
  await choice.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: /Change your password/ })).toBeFocused();
  await page.getByText("I can’t sign in").press("Space");
  await expect(page.getByText(/account recovery/).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: /bank first/ }).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: /Call your bank/ })).toBeFocused();
  await page.getByRole("button", { name: /Back/ }).press("Enter");
  await expect(page.getByRole("heading", { name: "What happened?" })).toBeFocused();
});

test("after a suspicious install, disconnect the affected phone and read numbers for another phone", async ({ page }) => {
  await page.goto("/recovery");
  await page.getByRole("button", { name: /installed/ }).tap();
  await expect(page.getByRole("heading", { level: 1, name: /flight mode/ })).toBeVisible();
  await expect(page.getByText(/Wi-Fi off/)).toBeVisible();
  await expect(page.getByText(/another phone/)).toBeVisible();
  await page.getByText("Show bank numbers").tap();
  await expect(page.getByText("1800 339 6963")).toBeVisible();
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  await page.getByText("Official sources").tap();
  await expect(page.getByRole("link", { name: /malicious apps/ })).toHaveAttribute(
    "href", "https://www.scamshield.gov.sg/installed-a-malicious-app/",
  );
});

test("when unsure, a senior can check with ScamShield without assuming a report was made", async ({ page }) => {
  await page.goto("/recovery");
  await page.getByRole("button", { name: /not sure/ }).tap();
  await expect(page.getByRole("link", { name: /Call 1799/ })).toHaveAttribute("href", "tel:1799");
  await expect(page.getByText(/does not file a police report/)).toBeVisible();
  await expect(page.getByRole("link", { name: /ScamShield helpline/ })).toHaveAttribute(
    "href", "https://www.scamshield.gov.sg/check-for-scams/scamshield-helpline/",
  );
  await page.getByRole("button", { name: /bank first/ }).tap();
  await expect(page.getByRole("heading", { level: 1, name: /Call your bank/ })).toBeVisible();
});

test("the whole journey works in Simplified Chinese and switching languages keeps the current step", async ({ page }) => {
  await page.goto("/recovery");
  await page.getByRole("button", { name: "中文" }).tap();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
  await expect(page.getByRole("heading", { name: "发生了什么事？" })).toBeVisible();
  await page.getByRole("button", { name: /转了钱/ }).tap();
  await expect(page.getByRole("heading", { name: /马上致电银行/ })).toBeFocused();
  await page.getByText("查看银行电话").tap();
  await expect(page.getByRole("link", { name: /OCBC/ })).toHaveAttribute("href", "tel:63633333");
  await page.getByText("向警方报案").tap();
  await expect(page.getByText(/收据.*妥善保管/)).toBeVisible();
  await expect(page.getByRole("link", { name: /网上报案/ })).toHaveAttribute(
    "href", "https://www.police.gov.sg/e-services/lodge-police-report",
  );
  await page.getByText("保护您的账号").tap();
  await expect(page.getByText(/两步验证/)).toBeVisible();
  await page.getByText("向信任的人求助").tap();
  await expect(page.getByText(/陪着您/)).toBeVisible();
  await page.getByText("官方资料来源").tap();
  await expect(page.getByRole("link", { name: /报案所需的证据/ })).toBeVisible();
  for (const [name, firstStep] of [[/电邮/, /更改密码/], [/安装/, /飞行模式/], [/不确定/, /ScamShield/]]) {
    await page.getByRole("button", { name: "返回" }).tap();
    await page.getByRole("button", { name }).tap();
    await expect(page.getByRole("heading", { level: 1, name: firstStep })).toBeFocused();
  }
  await page.getByRole("button", { name: "English" }).tap();
  await expect(page.getByRole("link", { name: /Call 1799/ })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en-SG");
});

test.describe("the extension's plain /recovery link", () => {
  test.use({ locale: "zh-SG" });

  test("opens in Chinese on a Chinese phone without an account or a saved preference", async ({ page }) => {
    await page.goto("/recovery");
    await expect(page.getByRole("heading", { name: "发生了什么事？" })).toBeVisible();
    await page.getByRole("button", { name: "English" }).tap();
    await expect(page.getByRole("heading", { name: "What happened?" })).toBeVisible();
    await expect(page).toHaveURL(/\/recovery$/);
  });
});
