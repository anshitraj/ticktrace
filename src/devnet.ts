import { packet, signature, verifyRequest } from "./memo.ts";
import type { Pair } from "./program.ts";

export const endpoint = "https://api.devnet.solana.com";
export const genesis = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes: Uint8Array) {
  let n = 0n,
    prefix = "",
    out = "";
  for (const b of bytes) {
    if (!b && !n) prefix += "1";
    n = n * 256n + BigInt(b);
  }
  while (n) {
    out = alphabet[Number(n % 58n)] + out;
    n /= 58n;
  }
  return prefix + out;
}
export function transactionId(bytes: Uint8Array) {
  return base58(bytes.slice(1, 65));
}
export const validId = (text: string) =>
  /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(text);
export const explorer = (id: string) =>
  "https://explorer.solana.com/tx/" + id + "?cluster=devnet";
export function alteredSignature(value: string) {
  const bytes = packet(value);
  bytes[1] ^= 1;
  return btoa(String.fromCharCode(...bytes));
}
type Raw = {
  version?: string | number;
  transaction?: [string, string];
  meta?: { err: unknown } | null;
};
type Lookup = Raw & { slot: number; blockTime: number | null };
type Block = { transactions: Raw[] };
const config = {
  encoding: "base64",
  commitment: "finalized",
  maxSupportedTransactionVersion: 1,
};
async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(endpoint, {
    method: "POST",
    cache: "no-store",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method, id: 1, params }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok)
    throw Error(
      res.status === 429
        ? "The public Devnet endpoint is rate limited. Try again in a minute."
        : "Devnet returned HTTP " + res.status,
    );
  const body = await res.json();
  if (
    body?.jsonrpc !== "2.0" ||
    body.id !== 1 ||
    body.error ||
    !("result" in body)
  )
    throw Error("Devnet RPC could not complete " + method + ".");
  return body.result;
}
function eligible(tx: Raw) {
  if (
    !tx ||
    tx.version !== "legacy" ||
    tx.meta?.err !== null ||
    tx.transaction?.[1] !== "base64" ||
    typeof tx.transaction[0] !== "string"
  )
    return;
  const value = tx.transaction[0];
  try {
    const bytes = packet(value);
    return {
      id: transactionId(bytes),
      value,
      signer: base58(bytes.slice(69, 101)),
    };
  } catch {
    return;
  }
}
export async function lookup(id = "") {
  if (id && !validId(id))
    throw Error("Enter a public transaction signature in base58.");
  if ((await rpc<string>("getGenesisHash", [])) !== genesis)
    throw Error("Unexpected cluster. Expected Solana Devnet.");
  let selected: ReturnType<typeof eligible>, slot: number | undefined;
  if (!id) {
    const latest = await rpc<number>("getSlot", [{ commitment: "finalized" }]);
    if (!Number.isSafeInteger(latest) || latest < 1)
      throw Error("Invalid Devnet slot.");
    const slots = await rpc<number[]>("getBlocks", [
      latest - 6,
      latest,
      { commitment: "finalized" },
    ]);
    for (const s of slots.slice(-3).reverse()) {
      if (!Number.isSafeInteger(s) || s > latest || s < latest - 6)
        throw Error("Invalid block list.");
      const block = await rpc<Block | null>("getBlock", [
        s,
        { ...config, transactionDetails: "full", rewards: false },
      ]);
      for (const tx of block?.transactions ?? []) {
        selected = eligible(tx);
        if (selected) break;
      }
      if (selected) {
        slot = s;
        id = selected.id;
        break;
      }
    }
    if (!selected)
      throw Error(
        "No supported transaction in the last three finalized blocks. Try again or enter a signature.",
      );
  }
  const tx = await rpc<Lookup | null>("getTransaction", [id, config]);
  if (!tx)
    throw Error(
      "Transaction unavailable on finalized Devnet. Check the signature or try later.",
    );
  const found = eligible(tx);
  if (!found)
    throw Error(
      "Only successful legacy transactions with one signer are supported.",
    );
  if (
    found.id !== id ||
    !Number.isSafeInteger(tx.slot) ||
    tx.slot < 1 ||
    (selected && (slot !== tx.slot || selected.value !== found.value))
  )
    throw Error("Devnet transaction ID, slot or bytes did not match.");
  return {
    ...found,
    slot: tx.slot,
    blockTime: tx.blockTime,
    genesis,
    endpoint,
    commitment: "finalized" as const,
  };
}
type Check = { value: string; usb: Pair; browser: boolean; board: boolean };
export type DevnetReport = {
  format: "dabao-devnet-1";
  fetched: string;
  tx: Awaited<ReturnType<typeof lookup>>;
  checks: Check[];
};
export async function checkDevnet(
  id: string,
  exchange: (q: string) => Promise<string>,
  progress: (message: string) => void = () => {},
): Promise<DevnetReport> {
  progress("Fetching a finalized transaction from Devnet…");
  const tx = await lookup(id);
  const fetched = new Date().toISOString(),
    checks: Check[] = [];
  for (const value of [tx.value, alteredSignature(tx.value)]) {
    progress(
      checks.length
        ? "Checking the changed signature on Dabao…"
        : "Verifying the original on Dabao…",
    );
    const request = verifyRequest(packet(value));
    const usb = { request, reply: await exchange(request) };
    const { browser, board } = await signature(value, usb);
    if (board === undefined) throw Error("Missing Dabao reply.");
    checks.push({ value, usb, browser, board });
  }
  return { format: "dabao-devnet-1", tx, fetched, checks };
}
export async function auditDevnet(report: DevnetReport, online = false) {
  const { tx, checks } = report;
  const bytes = packet(tx.value);
  if (
    report.format !== "dabao-devnet-1" ||
    tx.genesis !== genesis ||
    tx.endpoint !== endpoint ||
    tx.commitment !== "finalized" ||
    transactionId(bytes) !== tx.id ||
    base58(bytes.slice(69, 101)) !== tx.signer ||
    !Number.isSafeInteger(tx.slot) ||
    tx.slot < 1 ||
    checks.length !== 2
  )
    throw Error("Invalid Devnet receipt.");
  for (const [i, c] of checks.entries()) {
    if (!c.usb || c.value !== (i ? alteredSignature(tx.value) : tx.value))
      throw Error("Unexpected test packet.");
    const { browser, board } = await signature(c.value, c.usb);
    if (
      browser !== !i ||
      board !== browser ||
      board !== c.board ||
      browser !== c.browser
    )
      throw Error("Unexpected signature verdict.");
  }
  if (online) {
    const live = await lookup(tx.id);
    if (
      live.slot !== tx.slot ||
      live.value !== tx.value ||
      live.blockTime !== tx.blockTime
    )
      throw Error("Devnet receipt does not match the network.");
  }
}
