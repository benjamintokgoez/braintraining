"use strict";

const { test, expect } = require("@playwright/test");
const { open, noOverflow, contrastFailures, capture } = require("./helpers.cjs");

const settings = page => page.evaluate(() => {
  const { routineCustom, routineTasks, routineRotate, routineMinutes } = window.Cortex.Storage.getSettings();
  return { routineCustom, routineTasks, routineRotate, routineMinutes };
});
const pick = (page, id) => page.locator(`.pick-tile:has([value="${id}"])`);
const planned = page => page.locator(".routine-list strong");

test("a personal selection is chosen from Today, saved in the picked order and used right away", async ({ page }, testInfo) => {
  await open(page);
  await page.locator("#choose-exercises").click();
  await expect(page.locator("#app h1")).toHaveText("Daily training");
  await expect(page.locator('[name="source"][value="mix"]')).toBeChecked();
  await expect(page.locator("#training-picker")).toBeHidden();
  await expect(page.locator("#training-minutes")).toBeVisible();
  await page.locator(".choice-card", { hasText: "My own selection" }).click();
  await expect(page.locator("#training-picker")).toBeVisible();
  await expect(page.locator("#training-minutes")).toBeHidden();
  await expect(page.locator('[name="routineTasks"]')).toHaveCount(25);
  await expect(page.locator('[name="routineTasks"]:checked')).toHaveCount(3);
  await page.locator("#clear-selection").click();
  await expect(page.locator("#training-summary")).toHaveText("Pick at least one exercise.");
  await page.locator("#save-training").click();
  await expect(page.locator("#training-summary")).toBeFocused();
  expect((await settings(page)).routineCustom).toBe(false);
  for (const id of ["corsi", "stroop-squared", "tower-london", "sternberg"]) await pick(page, id).click();
  await expect(pick(page, "tower-london").locator(".pick-order")).toHaveText("3");
  await pick(page, "stroop-squared").click();
  await expect(pick(page, "tower-london").locator(".pick-order")).toHaveText("2");
  await expect(page.locator("#training-summary")).toContainText("3 exercises");
  await noOverflow(page);
  await capture(page, testInfo, "daily-training-picker");
  await page.locator("#save-training").click();
  await expect(planned(page)).toHaveText(["Corsi block span", "Tower of London", "Sternberg memory search"]);
  await expect(page.locator("#notifications")).toContainText("Today's plan is up to date");
  expect(await settings(page)).toEqual({ routineCustom: true, routineTasks: ["corsi", "tower-london", "sternberg"],
    routineRotate: false, routineMinutes: 10 });
  await page.reload();
  await expect(planned(page)).toHaveCount(3);
  await page.locator("#start-routine").click();
  await expect(page.locator("#app h1")).toHaveText("Corsi block span");
  await expect(page.locator(".routine-banner")).toContainText("1");
  await noOverflow(page);
});

test("the picker works with the keyboard and says what is selected without relying on color", async ({ page }) => {
  await open(page, "training");
  await page.locator('[name="source"][value="mix"]').focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[name="source"][value="own"]')).toBeChecked();
  const box = page.getByRole("checkbox", { name: /Antisaccade/ });
  await box.focus();
  await page.keyboard.press("Space");
  await expect(box).toBeChecked();
  await expect(pick(page, "antisaccade").locator(".pick-order")).toHaveText("4");
  await expect(page.locator("#training-summary")).toHaveAttribute("role", "status");
  await expect(page.getByRole("group", { name: "Attention & control" })).toBeVisible();
  await page.locator("#save-training").focus();
  await page.keyboard.press("Enter");
  await expect(planned(page)).toHaveCount(4);
});

test("taking turns keeps to the time budget; the balanced mix can be restored without losing the selection", async ({ page }) => {
  await open(page, "training");
  await page.locator('.choice-card:has([value="own"])').click();
  for (const id of ["matrix-reasoning", "corsi", "ufov"]) await pick(page, id).click();
  await page.locator('.choice-card:has([value="rotate"])').click();
  await expect(page.locator("#training-minutes")).toBeVisible();
  await page.locator('#training-minutes label:has([value="15"])').click();
  await expect(page.locator("#training-summary")).toContainText("taking turns");
  await page.locator("#save-training").click();
  await expect(page.locator(".routine-card")).toBeVisible();
  const plan = await page.evaluate(() => {
    const routine = window.Cortex.Routine.preview();
    return { minutes: routine.minutes, count: routine.steps.length };
  });
  expect(plan.minutes).toBeLessThanOrEqual(15);
  expect(plan.count).toBeLessThan(6);
  await page.locator("#open-settings").click();
  await expect(page.locator("#preferences-dialog")).toContainText("6 exercises");
  await page.locator("#preferences-training").click();
  await expect(page.locator("#preferences-dialog")).toBeHidden();
  await page.locator('.choice-card:has([value="mix"])').click();
  await page.locator("#save-training").click();
  await expect(planned(page)).toHaveCount(4);
  const saved = await settings(page);
  expect(saved.routineCustom).toBe(false);
  expect(saved.routineTasks).toHaveLength(6);
});

test("an exercise page can add its exercise to the daily training", async ({ page }) => {
  await open(page, "task/method-loci");
  await expect(page.locator("#add-to-training")).toContainText("Add to daily training");
  await page.locator("#add-to-training").click();
  await expect(page.locator('[name="routineTasks"][value="method-loci"]')).toBeChecked();
  await expect(pick(page, "method-loci")).toBeInViewport();
  await page.locator("#save-training").click();
  await expect(planned(page)).toHaveCount(4);
  await expect(planned(page).last()).toHaveText("Memory palace practice");
  await open(page, "task/method-loci");
  await expect(page.locator("#add-to-training")).toContainText("In your daily training");
  await open(page, "task/forecasting");
  await expect(page.locator("#add-to-training")).toHaveCount(0);
});

test("the daily training page is readable and fits narrow, wide and German layouts in every appearance", async ({ page }) => {
  await open(page);
  for (const [language, theme, colorTheme] of [["de", "light", "graphite"], ["en", "dark", "graphite"], ["de", "dark", "rose"], ["en", "light", "amber"]]) {
    await page.evaluate(next => {
      window.Cortex.Storage.setSettings({ ...next, routineCustom: true, routineTasks: ["flanker-squared", "ax-cpt", "method-loci"] });
    }, { language, theme, colorTheme });
    for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(viewport);
      await open(page, "training");
      await page.reload();
      await expect(page.locator("#training-picker")).toBeVisible();
      await noOverflow(page);
      const bar = await page.locator(".save-bar").boundingBox();
      expect(bar.y + bar.height).toBeLessThanOrEqual(viewport.height);
      for (const button of await page.locator(".save-bar button, .pick-tile, .choice-card").all()) {
        const box = await button.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    }
    expect(await contrastFailures(page), `${language}/${theme}/${colorTheme}`).toEqual([]);
  }
});
