import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
const server = await preview({ preview: { host: "127.0.0.1", port: 4182 } });
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("console", (msg) => {
    if (["error", "warning"].includes(msg.type())) {
      console.log(msg.type(), msg.text().slice(0, 280));
      if (msg.type() === "error") errors.push(msg.text());
    }
  });
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  async function checkScores() {
    const meters = page.locator(".players .meter");
    await expect(meters).toHaveCount(10);
    for (const [label, width] of await meters.evaluateAll((items) =>
      items.map((m) => [
        m.textContent,
        parseFloat(m.querySelector("i").style.width),
      ]),
    )) {
      expect(width).toBeGreaterThanOrEqual(0);
      expect(width).toBeLessThanOrEqual(100);
      expect(label).toBe(Math.round(width) + "%");
    }
    await expect(page.locator(".eval b")).toHaveText(/^[+-]?\d+\.\d+$/);
    const score = Number(await page.locator(".eval b").innerText());
    expect(Math.abs(score)).toBeLessThanOrEqual(10);
    const width = await page
      .locator(".eval span")
      .evaluate((el) => parseFloat(el.style.width));
    expect(Math.abs(width - (50 + 5 * score))).toBeLessThan(0.026);
  }
  async function checkTree() {
    const cards = page.locator(".branch");
    await expect(cards.first()).toBeVisible();
    const boxes = await cards.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().toJSON()),
    );
    expect(boxes.length).toBeGreaterThan(5);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        expect(
          a.right <= b.left ||
            b.right <= a.left ||
            a.bottom <= b.top ||
            b.bottom <= a.top,
        ).toBe(true);
      }
    }
  }
  async function check(name) {
    await page.screenshot({
      path: "grid-data/" + name + ".png",
      fullPage: true,
    });
    const width = await page
      .locator("body")
      .evaluate((b) => b.scrollWidth - b.clientWidth);
    console.log(name, "overflow", width);
    expect(width).toBeLessThanOrEqual(0);
  }
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [390, 844],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(server.resolvedUrls.local[0]);
    await expect(page.locator("button.move")).toHaveCount(5);
    await checkScores();
    await page.evaluate(() => document.fonts.ready);
    if (width === 1920) {
      await expect(page.locator(".trap")).toHaveText(/POISON PILL/);
      const bottoms = await page
        .locator(".player:last-child, button.move, .notes")
        .evaluateAll((items) =>
          items.map((item) => item.getBoundingClientRect().bottom),
        );
      console.log("1080p role, move and footer positions", bottoms);
      expect(Math.max(...bottoms)).toBeLessThanOrEqual(height);
      await check("draft1920");
      continue;
    }
    const call = button("Generate Stage Callout");
    const response = page.waitForResponse((res) =>
      res.url().endsWith("/api/coach-brief"),
    );
    await call.click();
    const api = await response;
    expect(api.status()).toBe(200);
    const result = await api.json();
    await expect(page.locator(".copilot [role=status]")).toContainText(
      result.brief,
    );
    const payload = api.request().postDataJSON();
    expect(Object.keys(payload).sort()).toEqual([
      "currentGame",
      "lockedChampions",
      "poolCollapseDeltas",
      "topMove",
      "trap",
    ]);
    expect(result.brief).toContain(payload.topMove.champion);
    const invalid = await page.request.post(api.url(), {
      data: { ...payload, prompt: "arbitrary text" },
    });
    expect(invalid.status()).toBe(400);
    await check("draft" + width);
    await button("AI Stage Copilot").click();
    await expect(call).toBeHidden();
    await button("AI Stage Copilot").click();
    await button("Series Decision Tree").click();
    await page.locator(".branch").first().waitFor();
    await checkTree();
    await page
      .locator(".branch")
      .filter({ hasText: /red ban/i })
      .first()
      .click();
    await expect(page.locator(".drawer h2")).toContainText("red ban");
    await checkTree();
    await check("tree" + width);
    await button("Pool Collapse Matrix").click();
    await page.locator("button.matrixrow").nth(1).click();
    await expect(page.locator(".analytics h2").first()).toContainText("Jungle");
    await page.locator(".recharts-line-curve").first().waitFor();
    await check("matrix" + width);
    await button("Draft & Solver").click();
    await page.getByRole("searchbox").fill("Varus");
    await page.locator(".champgrid button").first().click();
    await expect(page.locator(".bans .portrait")).toHaveCount(1);
    await expect(page.locator(".copilot [role=status]")).not.toContainText(
      result.brief,
    );
    await page.getByTitle("Undo last move").click();
    await page.locator("button.move").first().click();
    const start = Date.now();
    for (let i = 1; i < 5; i++) {
      await button("Simulate Next Game").click();
      await expect(page.locator(".engine")).toContainText(i * 10 + " locked");
      await expect(page.locator(".champgrid button:disabled")).toHaveCount(
        i * 10,
      );
      await expect(page.locator(".bans .portrait")).toHaveCount(0);
      await checkScores();
    }
    await button("Finish Series").click();
    await expect(page.locator(".banner")).toBeVisible();
    await expect(page.locator(".avatar .portrait")).toHaveCount(10);
    console.log("Bo5 duration", Date.now() - start, "ms");
    await button("New Series").click();
    if (width === 1440) {
      await page.getByLabel("red team").selectOption({ index: 3 });
      for (let i = 0; i < 20; i++)
        await page.locator(".champgrid button:enabled").first().click();
      await expect(page.locator(".avatar .portrait")).toHaveCount(10);
      await button("Simulate Next Game").click();
      await expect(page.locator(".engine")).toContainText("10 locked");
      await button("Game 1").click();
      await expect(page.locator(".avatar .portrait")).toHaveCount(10);
      await button("Reset series").click();
    }
    await expect(page.locator(".engine")).toContainText("0 locked");
  }
  expect(errors).toEqual([]);
  console.log("PASS · no console or page errors");
} finally {
  await browser?.close();
  await server.close();
}
