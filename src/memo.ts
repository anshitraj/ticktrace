import { nonce, payload, type Pair } from "./program.ts";
export const memo =
  "AQJmawDxi/7W8PM/Av2KwgAHTCHq+kxCT7KWA2ERLunOZmUIQca/4loTawlaz7FZH1iCDZTBv1ShJQ5TbGTvfQoBAAECdLMqUcKJ1hrVybOOcdaQid2Y9bEIb2A4HbFa8WkrUjkFSlNamSkhBk0k6HFg2jh8fDW13bySu4HkH6hAQQVEjQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBACJEYWJhbyB8IHNoaXBtZW50IDQyIHwgc2VhbHMgaW50YWN0";
export function packet(text: string) {
  const bytes = Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0));
  const error = Error(
    "Expected a public Base64 legacy transaction with one signer, up to 1,232 bytes.",
  );
  if (
    bytes.length > 1232 ||
    bytes[0] !== 1 ||
    bytes[65] !== 1 ||
    bytes[66] !== 0 ||
    bytes[67] >= bytes[68] ||
    bytes[68] < 1 ||
    bytes[68] > 35
  )
    throw error;
  let pos = 101 + 32 * bytes[68];
  function size() {
    const x = bytes[pos++];
    if (x === undefined) throw error;
    if (x < 128) return x;
    const hi = bytes[pos++];
    if (!hi || hi > 9) throw error;
    return x - 128 + 128 * hi;
  }
  const n = size();
  for (let i = 0; i < n; i++) {
    const index = bytes[pos++];
    if (!index || index >= bytes[68]) throw error;
    const count = size();
    for (let j = 0; j < count; j++) if (bytes[pos++] >= bytes[68]) throw error;
    const len = size();
    pos += len;
  }
  if (pos !== bytes.length) throw error;
  return bytes;
}
export function mutate(value: string) {
  const bytes = packet(value);
  bytes[bytes.length - 1] ^= 1;
  return btoa(String.fromCharCode(...bytes));
}
export const verifyRequest = (bytes: Uint8Array, id = nonce()) =>
  "M" + id + Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
export async function signature(value: string, usb?: Pair) {
  const bytes = packet(value);
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.slice(69, 101),
    "Ed25519",
    false,
    ["verify"],
  );
  const browser = await crypto.subtle.verify(
    "Ed25519",
    key,
    bytes.slice(1, 65),
    bytes.slice(65),
  );
  if (!usb) return { browser };
  const s = await payload(usb, verifyRequest(bytes, usb.request.slice(1, 9)));
  if (!["00", "01"].includes(s)) throw Error("Malformed signature response.");
  return { browser, board: s === "01" };
}
