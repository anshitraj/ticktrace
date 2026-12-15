import { test, expect } from "@playwright/test";
test("workbench, keyboard, correction, export, import, explorer", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await p.goto("/");
  await p.getByRole("button", { name: "All tools" }).click();
  await expect(p.locator("h1")).toContainText("BOBA");
  await p.getByLabel("Execution source").selectOption("board");
  await expect(button("Run experiment")).toBeDisabled();
  await p.getByLabel("Execution source").selectOption("model");
  await button("Reset").click();
  await button("Core 2 group 2").press("Enter");
  await expect(button("Core 2 group 2")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.getByLabel("Read schedule").selectOption("0000");
  await button("Run experiment").click();
  await expect(p.locator("h1")).toContainText("BBBB");
  await button("Reset").click();
  await button("Read one at a time").click();
  await expect(p.locator(".response")).toContainText("Before BOBA");
  await expect(p.locator(".response")).toContainText("After BAOT");
  const download = p.waitForEvent("download");
  await button("Export experiment").click();
  const path = await (await download).path();
  await button("Evidence").click();
  await p.locator("input[type=file]").setInputFiles(path!);
  await expect(p.locator(".eyebrow")).toContainText("Imported");
  await button("Explorer").click();
  await button("Run all 75").click();
  await button("Cancel sweep").click();
  await expect(p.locator("h3")).toContainText("Stopped");
  await button("Run all 75").click();
  await expect(p.locator("h3")).toContainText("24 read all four cards");
  await expect(p.locator("h3")).toContainText("51 read a card more than once");
  await p.getByText("Browse individual timings").click();
  await p.locator(".scheduleList button").first().click();
  await expect(p.locator(".paper h2")).toContainText("#01");
  await p.getByLabel("Execution source").selectOption("saved");
  await p.getByText("Change the rule or find an output").click();
  await p.getByRole("button", { name: /Select prediction/ }).click();
  await button("Open in workbench").click();
  await expect(p.locator(".scopebar")).toContainText("Bundled");
  await expect(p.locator("h1")).toContainText("BOBA");
  await button("View evidence").click();
  await p.getByText("Raw observation", { exact: true }).click();
  await expect(p.locator("pre").first()).toContainText("imageHash");
  await button("Guide").click();
  await expect(p.locator("article")).toContainText("queue");
  expect(errors).toEqual([]);
});
test("live RTL new payload and correction", async ({ page: p, request }) => {
  const res = await request.get("/api/bio");
  test.skip(!(await res.json()).available, "Local simulator not built");
  await p.goto("/");
  await p.getByRole("button", { name: "All tools" }).click();
  await p.getByLabel("Execution source").selectOption("live");
  await p.getByLabel("Input letters").fill("ABCD");
  await p.getByText("Run experiment").click();
  await expect(p.locator("h1")).toContainText("ABAC", { timeout: 30000 });
  await expect(p.locator(".scopebar")).toContainText("Live");
  await p.getByText("Read one at a time").click();
  await expect(p.locator(".response")).toContainText("After ACBD", {
    timeout: 30000,
  });
});
test("incomplete evidence, repeated letters and narrow screens", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByRole("button", { name: "All tools" }).click();
  await p.getByLabel("Input letters").fill("XYZ");
  await expect(p.getByText("Run experiment")).toBeDisabled();
  await p.getByLabel("Input letters").fill("AAAA");
  await p.getByLabel("Execution source").selectOption("saved");
  await p.getByText("Replay saved RTL").click();
  await expect(p.getByRole("alert")).toContainText("No saved RTL");
  await p.getByLabel("Execution source").selectOption("model");
  await p.getByText("Run experiment").click();
  await expect(p.locator("h1")).toContainText("AAAA become AAAA");
  await expect(p.locator(".metrics")).toContainText("3 / 4");
  await p.getByText("Read one at a time").click();
  await expect(p.locator(".metrics")).toContainText("4 / 4");
  for (const [width, height] of [
    [390, 844],
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    expect(
      await p.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width >= 1280)
      expect(
        (await p.locator(".response").boundingBox())!.y +
          (await p.locator(".response").boundingBox())!.height,
      ).toBeLessThanOrEqual(height);
  }
  await p.getByRole("button", { name: "Evidence", exact: true }).click();
  await p.locator("input[type=file]").setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"source":"board"}'),
  });
  await expect(p.getByRole("alert")).toBeVisible();
  await expect(p.locator(".eyebrow")).toContainText("Reference model");
});
test("boot1 is selectable without authorizing experiments", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const replies = new TransformStream<Uint8Array, Uint8Array>();
    const writer = replies.writable.getWriter();
    const port = {
      getInfo: () => ({ usbVendorId: 0x1d50, usbProductId: 0x6196 }),
      open: async () => {},
      close: async () => {},
      addEventListener: () => {},
      setSignals: async () => {},
      readable: replies.readable,
      writable: new WritableStream({
        async write(bytes) {
          if (new TextDecoder().decode(bytes) === "boot\r\n") return;
          if (new TextDecoder().decode(bytes) !== "bootwait check\r\n")
            throw Error("Unexpected command");
          const enc = new TextEncoder();
          void writer.write(enc.encode("bootwait check\r\n"));
          void writer.write(enc.encode("bootwait is Enable\r\n"));
        },
      }),
    };
    Object.defineProperty(navigator, "serial", {
      value: {
        requestPort: async ({ filters }) => {
          if (
            !filters.some(
              (f) => f.usbVendorId === 0x1d50 && f.usbProductId === 0x6196,
            )
          )
            throw Error("Bootloader hidden");
          return port;
        },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "All tools" }).click();
  await page.getByText("Connect Dabao", { exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "waiting in its bootloader",
  );
  await page.getByLabel("Execution source").selectOption("board");
  await expect(page.getByText("Run experiment")).toBeDisabled();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByText("Start installed app").click();
  await expect(page.getByRole("status")).toContainText("bootloader");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("Start installed app").click();
  await expect(page.getByRole("alert")).toContainText("Boot requested");
  await expect(page.getByText("Dabao disconnected")).toBeVisible();
});

test("saved silicon replays independently of live USB", async ({ page: p }) => {
  await p.goto("/");
  await p.getByRole("button", { name: "All tools" }).click();
  await p.getByLabel("Execution source").selectOption("capture");
  await p.getByText("Replay saved Dabao").click();
  await expect(p.locator(".scopebar")).toContainText(
    "Physical Dabao · Bundled",
  );
  await expect(p.locator(".metrics")).toContainText("Silicon vs RTLPass");
  await expect(p.getByText("Dabao disconnected")).toBeVisible();
  await p.getByText("Read one at a time").click();
  await expect(p.locator(".response")).toContainText("After BAOT");
  await p.getByText("Explorer", { exact: true }).click();
  await p.getByText("Browse individual timings").click();
  await expect(p.locator(".timingList")).toContainText(
    "75 of 75 compared timings",
  );
  await p.getByLabel("Execution source").selectOption("board");
  await expect(p.getByText("Run all 75")).toBeDisabled();
});
test("judge walkthrough, hidden PASS and competing writes", async ({
  page: p,
}) => {
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await p.goto("/", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "All tools" }).click();
  await p.getByLabel("Execution source").selectOption("capture");
  await button("Try hidden PASS").click();
  await expect(p.locator("h1")).toContainText("Why did PASS fail?");
  await expect(p.locator(".metrics")).toContainText("Exactly onceFail");
  await expect(p.locator(".repair")).toContainText("Group 3 → 4");
  await button("Read one at a time").click();
  await expect(p.locator(".response")).toContainText("After PASS");
  await expect(p.locator(".metrics")).toContainText("Exactly oncePass");
  await button("Writers").click();
  await expect(p.locator(".queueLine")).toContainText("1 of 4");
  await button("Separate the writes").click();
  await expect(p.locator(".queueLine")).toContainText("4 of 4");
  await expect(p.locator(".response")).toContainText("Before 1 → After 4");
  await p.getByLabel("All 75 groupings").selectOption("3210");
  await expect(p.locator(".queueLine")).toContainText("3210");
  await button("Stress lab").click();
  await expect(p.locator(".bigCount")).toContainText("1125");
  await expect(p.getByRole("status")).toContainText("Complete");
  const download = p.waitForEvent("download");
  await button("Full JSON").click();
  const { readFileSync } = await import("node:fs");
  const file = JSON.parse(
    readFileSync((await (await download).path())!, "utf8"),
  );
  expect(file.records).toHaveLength(1125);
  expect(file.summary.deviations).toEqual([]);
  for (const name of ["Stress lab", "Writers", "Workbench"]) {
    await button(name).click();
    for (const width of [360, 390, 768, 1120, 1152, 1280, 1440]) {
      await p.setViewportSize({ width, height: 840 });
      expect(
        await p.evaluate(() => document.body.scrollWidth),
        name + " " + width,
      ).toBeLessThanOrEqual(width);
    }
  }
});
test("writer program runs live RTL and compares captured board", async ({
  page: p,
  request,
}) => {
  test.skip(
    !(await (await request.get("/api/bio")).json()).available,
    "Simulator unavailable",
  );
  await p.goto("/");
  await p.getByRole("button", { name: "All tools" }).click();
  await p.getByRole("button", { name: "Writers", exact: true }).click();
  await p.getByLabel("Execution source").selectOption("live");
  await p.getByText("Run live RTL", { exact: true }).click();
  await expect(p.locator(".response")).toContainText(
    "Saved board vs RTL · Pass",
    { timeout: 30000 },
  );
  await expect(p.locator(".qrow").filter({ hasText: "Missing" })).toHaveCount(
    3,
  );
});

test("no typing demo and offline fingerprint recheck", async ({ page: p }) => {
  await p.goto("/");
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await expect(p).toHaveTitle("Dabao Processor Lab");
  await expect(button("Dabao Processor Lab home")).toBeVisible();
  await expect(p.locator("h1")).toContainText("Who read what?");
  await expect(p.getByLabel("Your four letters")).toHaveValue("PASS");
  await button("See an example").click();
  await expect(p.locator(".lessonText")).toContainText("read twice");
  await expect(p.locator(".punch").last()).toContainText("Card 03SCard 03");
  for (const width of [320, 390, 768, 1024, 1280, 1440]) {
    await p.setViewportSize({ width, height: 800 });
    expect(
      await p.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await button("Separate the readers").click();
  await expect(p.locator(".punch").last()).toContainText("Card 04");
  await button("Try four writers").click();
  await expect(p.locator(".lessonText")).toContainText("Only one");
  await button("Separate the writers").click();
  await expect(p.locator(".lessonText")).toContainText("All four messages");
  await button("Open hardware report").click();
  await expect(p.locator(".receipt")).toContainText("fingerprints match");
  const file = p.locator(".checker input");
  await file.setInputFiles("public/hardware.json");
  await expect(p.locator(".checker")).toContainText("Fingerprint matches");
  const { readFileSync } = await import("node:fs");
  const data = JSON.parse(readFileSync("public/hardware.json", "utf8"));
  data.summary.matched = 0;
  const check = () =>
    file.setInputFiles({
      name: "edited.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await check();
  await expect(p.locator(".checker")).toContainText("saved summary");
  data.proof.closing = data.proof.closing.slice(0, -1) + "0";
  await check();
  await expect(p.locator(".checker")).toContainText("Fingerprint mismatch");
  await button("Demo").click();
  await expect(button("See an example")).toBeVisible();
});

test("live entry keeps custom input and never substitutes a saved run on cancellation", async ({
  page: p,
}) => {
  await p.addInitScript(() =>
    Object.defineProperty(navigator, "serial", {
      value: {
        requestPort: async () => {
          throw new DOMException("No selection", "NotFoundError");
        },
      },
    }),
  );
  await p.goto("/");
  const word = p.getByLabel("Your four letters"),
    run = p.getByRole("button", { name: "Run live test", exact: true });
  await word.fill("abc");
  await expect(run).toBeDisabled();
  await word.fill("hvff");
  await run.click();
  await expect(run).toBeEnabled();
  await expect(p.locator(".verdict")).toHaveCount(0);
  await expect(word).toHaveValue("hvff");
  await p.getByRole("button", { name: "See an example" }).click();
  await expect(p.locator(".demoSource")).toHaveText("Recorded example");
  await p.getByRole("button", { name: "Back to live test" }).click();
  await expect(word).toHaveValue("hvff");
});
test("Explorer updates its prediction and search with the input", async ({
  page: p,
}) => {
  await p.goto("/");
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await click("All tools");
  await click("Explorer");
  await p.getByText("Change the rule or find an output").click();
  await p.getByLabel("Desired output").fill("BOBA");
  await p.getByLabel("Input letters").fill("hvff");
  await expect(p.getByLabel("Desired output")).toHaveValue("hvhf");
  await expect(p.locator(".outcome")).toContainText("3 of 4 cards");
  await click("One at a time");
  await expect(p.locator(".outcome")).toContainText("All four cards read");
  await p.getByLabel("Execution source").selectOption("board");
  await click("Use browser model");
  await expect(p.getByLabel("Input letters")).toHaveValue("hvff");
  await expect(p.locator(".scheduleList")).not.toBeVisible();
  for (const width of [320, 360, 390, 768, 1140, 1280, 1440]) {
    await p.setViewportSize({ width, height: 800 });
    expect(
      await p.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});
