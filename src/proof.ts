import type { Report } from "./lab.ts";

export type Fingerprint = {
  digest: string;
  random: string;
  manual: boolean;
  seed: number;
};
const pad = (n: number, width: number) => n.toString(16).padStart(width, "0");
export function beginRequest(id: string, total: number, seed?: number) {
  if (
    !/^[0-9a-f]{8}$/.test(id) ||
    !Number.isInteger(total) ||
    total < 1 ||
    total > 9000 ||
    (seed !== undefined &&
      (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff))
  )
    throw Error("Invalid session, count or test order");
  return (
    (seed === undefined ? "B" : "S") +
    id +
    pad(total, 4) +
    (seed === undefined ? "" : pad(seed, 8))
  );
}
export function parseOpening(request: string, raw: string) {
  const prefix = "2" + request + "00";
  const random = raw.slice(prefix.length);
  if (
    !raw.startsWith(prefix) ||
    !/^[0-9a-f]{32}$/.test(random) ||
    new Set(random.match(/.{8}/g)).size < 2
  )
    throw Error(
      "Dabao could not start a hardware report. Check the firmware and reconnect.",
    );
  const manual = request[0] === "S";
  return {
    random,
    manual,
    seed: parseInt(manual ? request.slice(13) : random.slice(0, 8), 16),
  };
}
// A digest binds the ordered wire transcript. It does not authenticate a device.
// Call summarize as well to check decoded fields, references and test order.
export async function verifyHardware(
  report: Report,
): Promise<Fingerprint | undefined> {
  if (report.format === "sametick-lab-1" && !report.proof) return;
  if (
    report.format !== "sametick-lab-2" ||
    !report.proof?.opening ||
    !report.proof.closing
  )
    throw Error("Missing board fingerprint");
  const { opening, closing } = report.proof,
    id = opening.slice(2, 10);
  const start = parseOpening(
    beginRequest(
      id,
      report.total,
      opening[1] === "S" ? report.seed : undefined,
    ),
    opening,
  );
  if (start.seed !== report.seed)
    throw Error("Test order disagrees with board");
  const prefix = "2E" + id + "00" + pad(report.records.length, 4);
  if (
    !closing.startsWith(prefix) ||
    !/^[0-9a-f]{64}$/.test(closing.slice(prefix.length))
  )
    throw Error("Board session or response count changed");
  const lines = [opening, ...report.records.map((x) => x.raw), ""].join("\n");
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(lines),
  );
  const digest = Array.from(new Uint8Array(bytes), (b) => pad(b, 2)).join("");
  if (closing !== prefix + digest)
    throw Error(
      "Fingerprint mismatch. The USB responses or their checksum changed.",
    );
  return { ...start, digest };
}
