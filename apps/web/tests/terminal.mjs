import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || undefined,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(7000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (response) => {
  if (response.status() >= 400)
    errors.push(response.url() + " " + response.status());
});
const click = (text) =>
  page.getByRole("button", { name: text, exact: true }).first().click();
const see = (text) => page.getByText(text, { exact: false }).first().waitFor();
try {
  await page.goto(process.env.TEST_BASE || "http://127.0.0.1:8090");
  await see("Connected");
  await page.locator(".canvas canvas").first().waitFor();
  await page.keyboard.press("/");
  await page.locator(".modal input").fill("Apple");
  await page.keyboard.press("Enter");
  await see("Apple Inc.");
  await page.locator(".tools").getByText("1h").click();
  await page.locator(".canvas canvas").first().waitFor();
  await click("Indicators");
  await click("RSI");
  await page.keyboard.press("Escape");
  await page.locator(".studies").getByText(/RSI/).waitFor();
  assert.equal(await page.locator(".shade").count(), 0);
  await page.locator(".actions .primary").click();
  await click("Sell");
  assert.equal(await page.locator(".modal").count(), 1);
  await click("Buy");
  await page.locator(".modal input[placeholder]").fill("first order");
  await page.locator(".modal button[type=submit]").click();
  await see("1 filled");
  await click("Orders");
  await page.locator(".activity").getByText("Filled").waitFor();
  await click("Journal");
  await see("first order");
  await click("Portfolio");
  await see("Correlation matrix");
  await click("More");
  await click("Risk management");
  await click("Suspend and cancel all");
  await see("Resume trading");
  await click("Resume trading");
  await see("Suspend and cancel all");
  await click("Screener");
  await page.getByLabel("Sector", { exact: true }).selectOption("Technology");
  await page.getByPlaceholder("Any value").fill("0");
  await page.locator("td").getByText("NVDA").first().waitFor();
  await click("Strategies");
  await click("Run backtest");
  await see("Walk-forward results");
  await click("Replay");
  await click("Research");
  await click("Compare Apple and Microsoft");
  await see("Interpretation");
  await page.keyboard.press("Escape");
  await click("System");
  await click("Verify chain");
  await see("Chain verified");
  await click("Markets");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("canvas").first().waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("Terminal browser checks passed");
} finally {
  if (errors.length) console.log(errors);
  await browser.close();
}
