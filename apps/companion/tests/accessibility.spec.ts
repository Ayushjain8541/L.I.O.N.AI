import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function checkLayout(page: Page) {
  const width = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(width.page).toBeLessThanOrEqual(width.viewport);
  const targets = page.locator("a:visible, button:visible, summary:visible");
  for (const target of await targets.all()) {
    const rect = await target.boundingBox();
    expect(rect?.width).toBeGreaterThanOrEqual(44);
    expect(rect?.height).toBeGreaterThanOrEqual(44);
  }
}

test.use({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 800 } });

test("keyboard users can reach bank numbers and follow-up help at desktop size and 200% zoom", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-24T12:00:00+08:00"));
  await page.goto("/recovery");
  await checkLayout(page);
  await page.getByRole("link",{name:"L.I.O.N."}).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button",{name:"Larger text"})).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "中文" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /sent money/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByText("Show bank numbers")).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /POSB/ })).toBeFocused();
  await checkLayout(page);
  // 1280 × 800 at 200% browser zoom lays out at 640 × 400 CSS pixels.
  await page.setViewportSize({ width: 640, height: 400 });
  await page.getByText("Make a police report").press("Enter");
  await checkLayout(page);
  await page.getByRole("button", { name: "中文" }).press("Enter");
  await expect(page.getByRole("link", { name: /网上报案/ })).toBeVisible();
  await checkLayout(page);
  await page.setViewportSize({ width: 320, height: 480 });
  await page.getByText("官方资料来源").press("Space");
  await checkLayout(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map(node => node.target)])).toEqual([]);
});

test("emergency numbers fit a narrow screen with text enlarged to 200%", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-24T12:00:00+08:00"));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/recovery");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await checkLayout(page);
  // Each choice should still fit on the screen at once, without split words.
  const splitWords = await page.getByRole("button").evaluateAll(buttons => {
    const split: string[] = [];
    for (const button of buttons) {
      const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        for (const match of node.textContent!.matchAll(/\w+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          if (range.getClientRects().length > 1) split.push(match[0]);
        }
      }
    }
    return split;
  });
  expect(splitWords).toEqual([]);
  await page.getByRole("button", { name: /sent money/ }).click();
  await page.getByText("Show bank numbers").click();
  await checkLayout(page);
  await page.getByRole("button", { name: "中文" }).click();
  await checkLayout(page);
  await page.getByRole("button", { name: "返回" }).click();
  await checkLayout(page);
});

test("if scripts cannot run, both languages still offer bank and police help", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 375, height: 740 } });
  await page.goto("/recovery");
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Call your bank now" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "马上致电银行" })).toBeVisible();
  await expect(page.getByRole("link", { name: /银行反诈骗热线/ })).toHaveAttribute(
    "href", "https://www.scamshield.gov.sg/bank-s-anti-scam-hotline/",
  );
  await expect(page.getByRole("link", { name: /Report online/ })).toHaveAttribute(
    "href", "https://www.police.gov.sg/e-services/lodge-police-report",
  );
  await page.close();
});
