import { expect, test } from "@playwright/test";

test("runs a guided practice session and persists its controls", async ({ page }) => {
  const drumSampleResponses: number[] = [];
  page.on("response", (response) => {
    if (
      response.url().includes("/audio/drums/") &&
      response.url().endsWith(".wav")
    ) {
      drumSampleResponses.push(response.status());
    }
  });

  await page.goto("./");

  await expect(
    page.getByRole("heading", { name: "Guitar Practice" }),
  ).toBeVisible();
  await expect(page.locator(".tab-notation-canvas svg")).toHaveCount(1);

  await page.getByRole("button", { name: "Hear phrase" }).click();
  await expect(page.getByRole("button", { name: "Stop preview" })).toBeVisible();
  await page.getByRole("button", { name: "Stop preview" }).click();
  await expect(page.getByRole("button", { name: "Hear phrase" })).toBeVisible();

  await page.getByRole("button", { name: "Change phrase" }).click();
  await page.getByPlaceholder("Phrase or memo").fill("Hammer Box Hook");
  await page.getByRole("button", { name: /Hammer Box Hook/ }).click();
  await expect(page.getByRole("heading", { name: "Hammer Box Hook" })).toBeVisible();

  await page.getByRole("button", { name: "Change phrase" }).click();
  await page.getByPlaceholder("Phrase or memo").fill("Two Bar Run");
  await page.getByRole("button", { name: /Two Bar Run/ }).click();
  await expect(page.getByRole("heading", { name: "Two Bar Run" })).toBeVisible();
  await expect(page.locator(".tab-notation-canvas")).toHaveAttribute(
    "data-rendered-bars",
    "2",
  );

  await page.getByRole("button", { name: "Use target 112" }).click();
  await expect(page.locator(".bpm-control strong")).toHaveText("112");

  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.locator(".loop-status")).toContainText("Count in");
  expect(drumSampleResponses).toHaveLength(7);
  expect(drumSampleResponses.every((status) => status === 200)).toBe(true);
  await expect(page.locator(".loop-status")).toContainText("Playing", {
    timeout: 5_000,
  });
  await expect(page.locator(".loop-status")).toContainText(/Bar 1\/2 · Beat \d\/4/);
  await expect(page.locator(".tab-event-note-active")).toHaveCount(1, {
    timeout: 1_500,
  });

  await page.getByRole("button", { name: "Hear phrase" }).click();
  await expect(page.locator(".loop-status")).toContainText("Ready");
  await expect(page.getByRole("button", { name: "Stop preview" })).toBeVisible();
  await page.getByRole("button", { name: "Stop preview" }).click();

  await page.getByText("Sound and tuning settings").click();
  await page.getByLabel("Count-in before playback").uncheck();
  await page.getByLabel("Increase tempo after each loop").check();
  await page.getByLabel("Accent the start of each loop").uncheck();

  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.locator(".loop-status")).toContainText("Playing");

  await page.getByLabel("BPM").evaluate((element) => {
    const input = element as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )?.set;

    setValue?.call(input, "120");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.locator(".bpm-control strong")).toHaveText("120");

  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.locator(".loop-status")).toContainText("Ready");

  await page.reload();
  await expect(page.locator(".bpm-control strong")).toHaveText("120");
  await expect(page.getByRole("heading", { name: "Two Bar Run" })).toBeVisible();
  await page.getByText("Sound and tuning settings").click();
  await expect(page.getByLabel("Count-in before playback")).not.toBeChecked();
  await expect(page.getByLabel("Increase tempo after each loop")).toBeChecked();
  await expect(page.getByLabel("Accent the start of each loop")).not.toBeChecked();
});

test("fits the mobile viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await expect(page.locator(".tab-notation-canvas svg")).toHaveCount(1);

  const horizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );

  expect(horizontalOverflow).toBeLessThanOrEqual(1);

  const practiceTop = await page.locator(".practice-stage").evaluate((element) =>
    Math.round(element.getBoundingClientRect().top),
  );
  expect(practiceTop).toBeLessThan(160);
  await expect(page.getByRole("region", { name: "Phrase library" })).toHaveCount(0);
});

test("cancels backing startup when preview begins during sample loading", async ({
  page,
}) => {
  let drumSampleResponseCount = 0;
  page.on("response", (response) => {
    if (
      response.url().includes("/audio/drums/") &&
      response.url().endsWith(".wav")
    ) {
      drumSampleResponseCount += 1;
    }
  });
  await page.route("**/audio/drums/*.wav", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 750));
    await route.continue();
  });

  await page.goto("./");
  await page.getByRole("button", { name: "Play" }).click();
  await page.getByRole("button", { name: "Hear phrase" }).click();

  await expect(page.getByRole("button", { name: "Stop preview" })).toBeVisible();
  await expect.poll(() => drumSampleResponseCount).toBe(7);
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(".loop-status")).toContainText("Ready");
});

test("fits the tablet breakpoint without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 900 });
  await page.goto("./");
  await expect(page.locator(".tab-notation-canvas svg")).toHaveCount(1);

  const horizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );

  expect(horizontalOverflow).toBeLessThanOrEqual(1);
  await expect(page.locator(".transport-panel")).toBeVisible();
});
