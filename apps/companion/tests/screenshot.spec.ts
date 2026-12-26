import { expect, test, type Browser, type Page, type Request, type Route } from "@playwright/test";

const message = "To claim your CDC Vouchers, send your bank details.\nhttps://fake.test/531942";

// Capture real pixels of a fictional chat outside the app, including the link.
async function screenshot(browser: Browser, text: string, blur = 0) {
  const chat = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  try {
    await chat.setContent(`
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <p style="filter:blur(${blur}px);white-space:pre-wrap;font:22px/1.5 sans-serif;padding:16px;background:#edf5ee;border-radius:18px"></p>
    `);
    await chat.locator("p").evaluate((p, text) => { p.textContent = text; }, text);
    return { name: "fictional.png", mimeType: "image/png", buffer: await chat.screenshot() };
  } finally {
    await chat.close();
  }
}

async function choose(page: Page, file: Awaited<ReturnType<typeof screenshot>> | []) {
  const start=page.getByRole("button",{name:/Check a screenshot or photo|检查截图或照片/});
  if(await start.count()) await start.tap();
  const check = page.getByRole("button", { name: /Choose a screenshot|选择截图|Replace image|更换图片/i });
  await expect(check).toBeVisible();
  const picker = page.waitForEvent("filechooser");
  await check.tap();
  await (await picker).setFiles(file);
  if (!Array.isArray(file) && file.name==="fictional.png") {
    await expect(page.getByRole("img",{name:/Selected image|所选图片/})).toBeVisible();
    await page.getByRole("button",{name:/Check this image|检查这张图片/}).tap();
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-25T12:00:00+08:00"));
});

test("a clear screenshot gives the same warning and official guide as pasting the request", async ({ browser, page }) => {
  const file = await screenshot(browser, message);
  await page.goto("/");
  await page.getByRole("textbox").fill(message);
  await page.getByRole("button", { name: "Check now" }).tap();
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText(/lose money/i);
  const warning = await heading.innerText();
  const guide = page.getByRole("link", { name: /CDC claim guide/ });
  const href = await guide.getAttribute("href");
  await page.getByRole("button", { name: /check another/i }).tap();
  await choose(page, file);
  await expect(heading).toHaveText(warning, { timeout: 15_000 });
  await expect(heading).toBeFocused();
  await expect(guide).toHaveAttribute("href", href!);
});

test("a Simplified Chinese screenshot opens the Chinese warning and guide", async ({ browser, page }) => {
  const file = await screenshot(browser, "请提供银行资料以领取社理会邻里购物券。");
  await page.goto("/");
  await page.getByRole("button", { name: "中文" }).tap();
  await choose(page, file);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/损失金钱.*请勿回复/, { timeout: 15_000 });
  await expect(page.getByRole("link", { name: /领取指南/ })).toHaveAttribute(
    "href", "https://vouchers.cdc.gov.sg/residents/how-to-claim-and-spend-chinese/",
  );
});

test("a partially readable screenshot prompts clarification before any guidance", async ({ browser, page }) => {
  const file = await screenshot(browser, message, 1.5);
  await page.goto("/");
  await choose(page, file);
  await expect(page.getByText(/couldn’t read.*paste the message/i)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#message")).toHaveValue("");
  await expect(page.getByRole("link", { name: /guide|ScamShield/ })).toHaveCount(0);
  await page.getByRole("button", { name: "中文" }).tap();
  await expect(page.getByText(/看不清.*粘贴信息/)).toBeVisible();
  await page.getByRole("button",{name:"检查信息或短信"}).tap();
  await page.getByRole("textbox").fill(message);
  await expect(page.getByText(/看不清/)).toHaveCount(0);
  await page.getByRole("button", { name: "检查这条信息" }).tap();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/损失金钱/);
});

test("a blurred request still needs clarification when the remaining words look familiar", async ({ browser, page }) => {
  const file = await screenshot(browser, "To claim your CDC Vouchers, send your bank details.", 1.5);
  await page.goto("/");
  await choose(page, file);
  await expect(page.getByText(/couldn’t read.*paste the message/i)).toBeFocused();
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText(/lose money/i);
});

test("on a slow first visit the screenshot button only becomes available when Enter can open the picker", async ({ page }) => {
  const scripts = Promise.withResolvers<void>();
  await page.route(/\.js(?:\?|$)/, async route => {
    await scripts.promise;
    await route.continue();
  });
  const button = page.getByRole("button", { name: "Check a screenshot" });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect(button).toBeVisible();
    await expect(page.getByRole("link", { name: "I’ve been scammed" })).toBeVisible();
    await expect(button).toBeDisabled({ timeout: 1000 });
    await expect(page.getByRole("textbox")).toBeDisabled();
  } finally {
    scripts.resolve();
  }
  await expect(button).toBeEnabled();
  await expect(page.getByRole("textbox")).toBeEditable();
  const picker = page.waitForEvent("filechooser");
  await button.press("Enter");
  await page.getByRole("button",{name:"Choose a screenshot"}).press("Enter");
  await (await picker).setFiles([]);
});

test("a keyboard user can cancel a slow check and start again at 200% text size", async ({ browser, page, context }) => {
  const file = await screenshot(browser, message);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const pending = Promise.withResolvers<Route>();
  await context.route("**/ocr/reader.js", route => pending.resolve(route), { times: 1 });
  const input = page.getByRole("textbox");
  await expect(input).toBeEditable();
  await input.focus();
  // Let Chrome enable file chooser interception before the raw Enter keypress.
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button",{name:/Check a screenshot/}).press("Enter");
  await page.getByRole("button",{name:"Choose a screenshot"}).press("Enter");
  await (await picker).setFiles(file);
  await page.getByRole("button",{name:"Check this image"}).press("Enter");
  const delayed = await pending.promise;
  await expect(page.getByRole("status")).toContainText(/reading/i);
  const cancel = page.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused();
  await expect(cancel).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press("Enter");
  await page.getByRole("button",{name:"Back"}).press("Enter");
  await expect(input).toHaveValue("");
  await input.fill("A different message");
  await delayed.continue();
  await expect(input).toHaveValue("A different message");
  await page.getByRole("button", { name: "Clear" }).tap();
  await choose(page, await screenshot(browser, "Update your GST Voucher payout bank account."));
  await expect(page.getByRole("link", { name: /GST Voucher/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /check another/i }).tap();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
});

test("cancelling the picker and choosing an unsupported file keep the checker private and usable", async ({ page, context }) => {
  const requests: string[] = [];
  context.on("request", request => requests.push(request.url()));
  await page.goto("/");
  await choose(page, []);
  await expect(page.getByRole("button",{name:"Choose a screenshot"})).toBeEnabled();
  await choose(page, {
    name: "private.svg", mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><image href="https://fake.test/531942"/></svg>'),
  });
  const explanation = page.locator("main").getByRole("alert");
  await expect(explanation).toContainText(/PNG.*JPEG.*WebP/);
  await expect(explanation).toBeFocused();
  expect(requests.join()).not.toMatch(/\/ocr\/|fake\.test|531942/);
  await page.keyboard.press("Tab");
  await expect(page.locator("summary").first()).toBeFocused();
  await choose(page, { name: "missing.png", mimeType: "image/png", buffer: Buffer.from("invalid") });
  await expect(page.getByText(/couldn’t read.*paste the message/i)).toBeFocused();
  await expect(page.locator("#message")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Check this image" })).toHaveCount(0);
});

test("offline before the first screenshot, explain how to check locally by pasting", async ({ browser, page, context }) => {
  const file = await screenshot(browser, message);
  await page.goto("/");
  await page.getByRole("button", { name: "中文" }).tap();
  await context.setOffline(true);
  await choose(page, file);
  await expect(page.getByText(/离线.*粘贴/)).toBeFocused();
  await expect(page.locator("#message")).toHaveValue("");
  await page.getByRole("button",{name:"检查信息或短信"}).tap();
  await page.getByRole("textbox").fill(message);
  await page.getByRole("button", { name: "检查这条信息" }).tap();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/损失金钱/);
});

test("only public reader assets load on demand; a second screenshot works from cache offline", async ({ browser, page, context }) => {
  const diagnostics: string[] = [];
  const traffic: Request[] = [];
  context.on("console", event => diagnostics.push(event.text()));
  context.on("weberror", event => diagnostics.push(event.error().message));
  context.on("request", request => traffic.push(request));
  await page.goto("/");
  const input = page.getByRole("textbox");
  await input.focus();
  const file = await screenshot(browser, message);
  expect(traffic.some(request => /\/ocr\//.test(request.url()))).toBe(false);
  const before = traffic.length;
  await choose(page, file);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText(/lose money/i, { timeout: 15_000 });
  await expect(page.locator("body")).not.toContainText(/fake\.test|531942|fictional/i);
  const origin = new URL(page.url()).origin;
  const assets = traffic.slice(before);
  expect(assets.length).toBeGreaterThan(0);
  for (const request of assets) {
    const url = new URL(request.url());
    expect(url.origin).toBe(origin);
    if(url.protocol==="blob:"){
      expect(request.resourceType()).toBe("image");
      expect(url.pathname.slice(origin.length)).toMatch(/^\/[a-f0-9-]{36}$/);
      continue;
    }
    expect(url.pathname).toMatch(/^\/ocr\/(?:reader\.js|vendor\/(?:tesseract-core-simd-lstm\.(?:js|wasm)|(?:eng|chi_sim)\.traineddata\.gz))$/);
    expect(url.search).toBe("");
    expect(request.method()).toBe("GET");
    expect(request.postDataBuffer()).toBeNull();
    expect(JSON.stringify(await request.allHeaders())).not.toMatch(/fake\.test|531942|fictional|bank details/i);
  }

  await page.getByRole("button", { name: /check another/i }).tap();
  await context.setOffline(true);
  await choose(page, await screenshot(browser, "请提供银行资料以领取社理会邻里购物券。"));
  await expect(heading).toContainText(/lose money/i, { timeout: 10_000 });
  await expect(page.getByRole("status")).toContainText(/offline/i);
  expect(diagnostics.join()).not.toMatch(/fake\.test|531942|fictional|bank details|银行资料/i);
  expect(JSON.stringify(await context.storageState({ indexedDB: true }))).not.toMatch(/fake\.test|531942|fictional|bank details|银行资料/i);
});
