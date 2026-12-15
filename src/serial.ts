import { firmware, jobs, validate, schedules, type RecordV1 } from "./core.ts";
import { decodeWriter } from "./lab.ts";
export const hex = (n: number) => n.toString(16).padStart(8, "0");
export function decode(line: string, id: string, word: string, slots: string) {
  const input = jobs(word);
  const prefix = "1R" + id + slots + input.map(hex).join("") + firmware;
  if (!schedules.includes(slots) || !line.startsWith(prefix))
    throw Error("Wrong request, schedule or firmware");
  const payload = line.slice(prefix.length);
  if (!/^00[0-9a-f]+$/.test(payload))
    throw Error("Device error " + payload.slice(0, 2));
  const len = 2 + new Set(slots).size;
  const levels = Array.from({ length: len }, (_, i) =>
    parseInt(payload.slice(2 + i * 4, 6 + i * 4), 16),
  );
  const body = payload.slice(2 + 4 * len);
  if (body.length % 8) throw Error("Partial observation");
  const values = body.match(/.{8}/g)?.map((x) => parseInt(x, 16)) ?? [];
  return validate({
    v: 1,
    id,
    word,
    slots,
    jobs: input,
    source: "board",
    firmware,
    timestamp: new Date().toISOString(),
    origin: "USB",
    connection: "CDC handshake v1",
    before: levels[1] & 15,
    after: levels.at(-1)! & 15,
    levels,
    reports: values.slice(0, 4),
    tail: values.slice(4),
    status: "complete",
    raw: line,
  });
}
export async function bounded<T>(p: Promise<T>, ms = 3500) {
  let timer: number | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(Error("Device timeout")), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export class Link {
  // A randomly initialized counter avoids duplicate nonces during a long sweep.
  private counter = crypto.getRandomValues(new Uint32Array(1))[0];
  private nextId() {
    this.counter = (this.counter + 1) >>> 0;
    return hex(this.counter);
  }
  port?: SerialPort;
  raw = "";
  async close() {
    const p = this.port;
    this.port = undefined;
    await p?.close().catch(() => {});
  }
  async exchange(request: string, complete = /\n/) {
    const p = this.port;
    if (!p?.readable || !p.writable) throw Error("Dabao disconnected");
    this.raw = "";
    const writer = p.writable.getWriter(),
      reader = p.readable.getReader();
    try {
      await bounded(writer.write(new TextEncoder().encode(request + "\n")));
      const decoder = new TextDecoder();
      await bounded(
        (async () => {
          while (!complete.test(this.raw)) {
            const chunk = await reader.read();
            if (chunk.done) throw Error("USB disconnected");
            this.raw += decoder.decode(chunk.value);
            if (this.raw.length > 256) throw Error("Oversized frame");
          }
        })(),
      );
      return this.raw.trimEnd();
    } catch (e) {
      await reader.cancel().catch(() => {});
      throw e;
    } finally {
      reader.releaseLock();
      writer.releaseLock();
    }
  }
  async open(lost: () => void) {
    if (!navigator.serial)
      throw Error("Use Chrome or Edge on localhost for Web Serial.");
    const p = await navigator.serial.requestPort({
      filters: [
        { usbVendorId: 0x1209, usbProductId: 1 },
        { usbVendorId: 0x1d50, usbProductId: 0x6196 },
      ],
    });
    await p.open({ baudRate: 115200 });
    this.port = p;
    p.addEventListener(
      "disconnect",
      () => {
        if (this.port === p) {
          this.port = undefined;
          lost();
        }
      },
      { once: true },
    );
    try {
      const info = p.getInfo();
      // The CDC handler accepts requests only while the host asserts DTR.
      await p.setSignals({ dataTerminalReady: true });
      if (info.usbVendorId === 0x1d50 && info.usbProductId === 0x6196) {
        // Boot1 echoes the command on a separate line. Only query its state.
        await this.exchange(
          "bootwait check\r",
          /bootwait is (?:enable|disable)/i,
        );
        return "bootloader" as const;
      }
      const h = "H" + hex(crypto.getRandomValues(new Uint32Array(1))[0]);
      if ((await this.exchange(h)) !== "1" + h + firmware + "00")
        throw Error("Dabao Processor Lab v1 handshake failed");
      return "ready" as const;
    } catch (e) {
      await this.close();
      throw e;
    }
  }
  async run(word: string, slots: string): Promise<RecordV1> {
    if (this.port?.getInfo().usbVendorId !== 0x1209)
      throw Error("Dabao Processor Lab firmware required");
    const id = this.nextId();
    const line = await this.exchange(
      "R" + id + slots + jobs(word).map(hex).join(""),
    );
    return decode(line, id, word, slots);
  }
  async writeTrial(slots: string) {
    if (
      this.port?.getInfo().usbVendorId !== 0x1209 ||
      !schedules.includes(slots)
    )
      throw Error(
        "Select an installed Dabao Processor Lab board and a valid grouping",
      );
    const id = this.nextId();
    return decodeWriter(await this.exchange("W" + id + slots), id, slots);
  }
  async bootInstalled() {
    const p = this.port;
    const info = p?.getInfo();
    if (
      !p?.writable ||
      info?.usbVendorId !== 0x1d50 ||
      info.usbProductId !== 0x6196 ||
      !/bootwait is (enable|disable)/i.test(this.raw)
    )
      throw Error("Reconnect the Dabao bootloader first.");
    const writer = p.writable.getWriter();
    try {
      await bounded(writer.write(new TextEncoder().encode("boot\r\n")));
    } finally {
      writer.releaseLock();
      await this.close();
    }
  }
}
