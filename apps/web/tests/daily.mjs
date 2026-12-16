// Optional browser check for a configured terminal with NVDA, SPY and RELIANCE.BSE saved.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || undefined,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.setDefaultTimeout(10000);
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400)
    errors.push(new URL(r.url()).pathname + " " + r.status());
});
const button = (name) =>
  page.getByRole("button", { name, exact: true }).first();
const see = (t) => page.getByText(t, { exact: false }).first().waitFor();
const shot = async (name) => {
  await page.waitForTimeout(350);
  if (process.env.SNAPSHOT_DIR)
    await page.screenshot({
      path: process.env.SNAPSHOT_DIR + "/" + name + ".png",
      fullPage: true,
    });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
};
try {
  await page.goto(process.env.TEST_BASE || "http://127.0.0.1:8090");
  for (const [country, symbol, benchmark, currency] of [
    ["US", "NVDA", "SPY", "$"],
    ["India", "RELIANCE", "Buy and hold", "₹"],
  ]) {
    await button(country).click();
    await page
      .locator(".daily .asset b")
      .getByText(symbol, { exact: true })
      .or(page.locator(".daily .asset b").filter({ hasText: symbol }))
      .first()
      .waitFor();
    await page.locator(".canvas canvas").first().waitFor();
    assert.equal(await page.locator(".actions .primary").count(), 0);
    assert(
      (await page.locator(".last strong").innerText()).startsWith(currency),
    );
    await shot(country);
    console.log(
      country,
      await page.locator(".last").innerText(),
      await page.locator(".asof").innerText(),
      await page.locator(".watchrows button").count(),
      "listings",
    );
    await page.getByTitle("Set alert").click();
    await page.getByLabel("Threshold").fill("0");
    await button("Add daily alert").click();
    await see("Triggered");
    await button("Remove alert").click();
    await page.keyboard.press("Escape");
    await button("Daily brief").first().click();
    await page.locator(".digest").first().waitFor();
    await page.keyboard.press("Escape");
    await button("Screener").click();
    await page
      .locator("td")
      .getByText(symbol, { exact: false })
      .first()
      .waitFor();
    await page.getByLabel("Metric", { exact: true }).selectOption("RSI");
    await page.getByPlaceholder("Any value").fill("101");
    await see("0 results");
    await button("Markets").click();
    await button("Backtest").click();
    await button("Run backtest").click();
    await see("Walk-forward results");
    await see(benchmark + " · " + currency);
    assert.equal(await button("Review paper order").count(), 0);
    console.log(await page.locator("h3.row").first().innerText());
    await button("Replay").click();
    await button("Markets").click();
  }
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator(".canvas canvas").first().waitFor();
    await shot("daily-" + width);
  }
  await button("Paper").click();
  await see("Synthetic feed");
  await page.locator(".actions .primary").waitFor();
  await button("India").click();
  await see("Technical overview");
  assert.deepEqual(errors, []);
  console.log("Daily dashboard passed");
} catch (e) {
  console.error(errors);
  console.error((await page.locator("body").innerText()).slice(0, 460));
  throw e;
} finally {
  await browser.close();
}
