import { test, expect } from "@playwright/test";

test("customer and technician exchange messages and decide on separate jobs", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Try the customer demo" })
    .click();
  await page.getByLabel("What needs repair?").fill("Thermostat is blank");
  await page.getByLabel("City or neighborhood").fill("Sample City");
  await page.getByLabel("Sample street address").fill("88 Demo Road");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.getByRole("link", { name: "Technician view" }).click();
  const detail = page.getByRole("region", { name: "Selected house call" });
  await expect(detail).toContainText("Sample City");
  await expect(detail).not.toContainText("88 Demo Road");
  await page
    .getByLabel("Message", { exact: true })
    .fill("I can check the wiring.");
  await page.getByRole("button", { name: "Send message" }).click();
  await page.getByRole("button", { name: "Accept job" }).click();
  await expect(detail).toContainText("88 Demo Road");
  await page.getByRole("link", { name: "Customer view" }).click();
  await page.reload();
  await expect(detail).toContainText("Accepted");
  await expect(detail).toContainText("I can check the wiring.");
  await page
    .getByLabel("Message", { exact: true })
    .fill("Thanks for confirming.");
  await page.getByRole("button", { name: "Send message" }).click();
  await page.getByRole("link", { name: "Technician view" }).click();
  await expect(detail).toContainText("Thanks for confirming.");
  await page.getByRole("button", { name: /Furnace blows cold air/ }).click();
  await page.getByRole("button", { name: "Decline job" }).click();
  await expect(detail).toContainText("Declined");
  await expect(detail).not.toContainText("Thanks for confirming.");
});
