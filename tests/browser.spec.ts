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
test("Discover reduces a recorded failure, checks controls and exports a report", async ({
  page: p,
}) => {
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await p.goto("/");
  await click("Discover");
  const outcome = p.locator(".probeConclusion");
  await expect(outcome).toContainText("4 completed · 1 arrived");
  await expect(p.locator(".probeRules")).toContainText("3120 / 3120");
  await expect(p.locator(".probePixels button")).toHaveCount(624);
  await expect(p.locator(".probeTable tbody tr")).toHaveCount(6);
  await click("Minimize");
  await expect(outcome).toContainText("2 completed · 1 arrived");
  await expect(outcome).toContainText("6803");
  await click("Verify repair");
  await expect(outcome).toContainText("2 completed · 2 arrived");
  await expect(outcome).toContainText("C1 moved from +0 to +1");
  const downloading = p.waitForEvent("download");
  await click("Engineering report");
  const download = await downloading;
  const { readFileSync } = await import("node:fs");
  const report = readFileSync(await download.path(), "utf8");
  expect(report).toContain("|000ff|C0 · C1|C0|C0|Fail|Match|001ff|");
  await click("Core 1 delay 0");
  await expect(outcome).toContainText("2 completed · 1 arrived");
  await p.locator(".probePixels [aria-pressed=true]").press("ArrowDown");
  await expect(p.locator(".probePixels [aria-pressed=true]")).toBeFocused();
  await click("Inspect 00001");
  await expect(p.locator(".probeTrace")).toContainText("00001");
  for (const width of [320, 390, 768, 850, 960, 1024, 1265, 1440]) {
    await p.setViewportSize({ width, height: 850 });
    expect(
      await p.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  const file = p.locator(".discovery input[type=file]");
  await file.setInputFiles("public/probe-board.json");
  await expect(p.locator(".discovery .eyebrow")).toContainText("Imported");
  await file.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(p.getByRole("alert")).toContainText("previous dataset");
  await click("Restore recording");
  await expect(p.locator(".discovery .eyebrow")).toContainText(
    "Recorded Dabao A0",
  );
  await expect(
    p.getByRole("button", { name: "Run 3,120 on USB" }),
  ).toBeDisabled();
});
test("Discover reruns six selected RTL traces and rejects invalid probe parameters", async ({
  page: p,
  request,
}) => {
  test.setTimeout(120000);
  test.skip(
    !(await (await request.get("/api/bio")).json()).available,
    "Simulator unavailable",
  );
  await p.goto("/#discover");
  await p.getByRole("button", { name: "Rerun BIO-sim" }).click();
  await expect(p.locator(".probeEvidence [role=status]")).toContainText(
    "Fresh BIO-sim results match all 6",
    { timeout: 100000 },
  );
  for (const key of ["fffff", "0ffff", "50123", "00000 extra", ["00000"]]) {
    const res = await p.evaluate(
      async (probe) =>
        (
          await fetch("/api/bio", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind: "probe", probe }),
          })
        ).status,
      key,
    );
    expect(res).toBe(400);
  }
});
test("portable explorer verifies hardware with networking offline", async ({
  page: p,
  context,
}) => {
  const { pathToFileURL } = await import("node:url");
  const network: string[] = [];
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url());
  });
  await context.setOffline(true);
  await p.goto(pathToFileURL("submission/Discover.html").href);
  await expect(p.locator(".probeTotals")).toContainText("2,080");
  await p.getByRole("button", { name: "Minimize" }).click();
  await expect(p.locator(".probeConclusion")).toContainText("C0 · C1");
  await p.getByRole("button", { name: "Verify repair" }).click();
  await expect(p.locator(".probeConclusion")).toContainText(
    "2 completed · 2 arrived",
  );
  await expect(p.getByRole("button", { name: "Repeat on USB" })).toHaveCount(0);
  expect(network).toEqual([]);
});
test("board views, CSV, chip apps and separate proof sources", async ({
  page: p,
}) => {
  await p.goto("/");
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await button("Back").click();
  await button("Pins").click();
  await button("Pin 1 PC13").focus();
  await expect(p.locator("output").first()).toContainText("BIO29");
  await button("Front").click();
  await button("Chip apps").click();
  await button("Replay recording").click();
  await expect(p.locator(".appResults")).toContainText(
    "0 of 2 alerts received",
  );
  await expect(p.locator(".appResults")).toContainText(
    "2 of 2 alerts received",
  );
  await expect(p.locator(".appResults")).toContainText(
    "Simulator status differs",
  );
  await p.locator(".csvUpload input").setInputFiles({
    name: "crate.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("7.5,8.0,10.1,3.5"),
  });
  await expect(p.getByLabel("Core 2", { exact: true })).toHaveValue("10.1");
  await expect(button("Replay recording")).toHaveCount(0);
  await button("Custom BIO").click();
  await p.locator("textarea").fill("0000006f");
  await expect(p.getByRole("alert")).toContainText("Line 1");
  await expect(p.locator(".runApp")).toBeDisabled();
  await p.locator("textarea").fill("addi x4, x4, -1");
  await p.locator(".runApp").click();
  await expect(p.locator(".appResults")).toContainText("2 · 8 · 26 · 80", {
    timeout: 30000,
  });
  await button("Solana memo").click();
  await button("Replay recording").click();
  await expect(p.locator(".appResults")).toContainText("Signature matches");
  await expect(p.locator(".appResults")).toContainText("Signature rejected");
  await button("Verify in browser").click();
  await expect(p.locator(".appResults")).toContainText("WebCrypto only");
  await expect(p.locator(".appResults")).not.toContainText("Dabao CPU");
});
test("landing and chip apps fit narrow screens", async ({ page: p }) => {
  for (const w of [320, 390, 768, 1060, 1240]) {
    await p.setViewportSize({ width: w, height: 840 });
    await p.goto("/");
    await p.evaluate(() => document.fonts.ready);
    const width = () => p.evaluate(() => document.documentElement.scrollWidth);
    expect(await width()).toBeLessThanOrEqual(w + 1);
    await p.getByRole("button", { name: "Chip apps", exact: true }).click();
    await p.getByRole("button", { name: "Replay recording" }).click();
    await expect(p.locator(".appResults")).toContainText(
      "2 of 2 alerts received",
    );
    expect(await width()).toBeLessThanOrEqual(w + 1);
  }
});
test("portable chip apps replay USB offline and sweep the model", async ({
  page: p,
  context,
}) => {
  const { pathToFileURL } = await import("node:url");
  const network: string[] = [];
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url());
  });
  await context.setOffline(true);
  await p.goto(pathToFileURL("submission/ChipApps.html").href);
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await button("Replay recording").click();
  await expect(p.locator(".appResults")).toContainText(
    "2 of 2 alerts received",
  );
  await button("Sweep 256 · model").click();
  await expect(p.locator(".sweepMap")).toContainText("184 of 256");
  await button("Slots 0123 missing 0").click();
  await expect(p.getByLabel("Slots · cores 0–3")).toHaveValue("0123");
  await button("Solana memo").click();
  await button("Replay recording").click();
  await expect(p.locator(".appResults")).toContainText("Signature rejected");
  expect(network).toEqual([]);
});
