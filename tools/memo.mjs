// Emit a disposable signed fixture. No key is persisted. The blockhash is all zeroes.
import { generateKeyPairSync, sign } from "node:crypto";
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const payer = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
const program = [..."MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"].reduce(
  (n, c) =>
    58n * n +
    BigInt(
      "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz".indexOf(c),
    ),
  0n,
);
const memo = process.argv.includes("--max")
  ? Buffer.alloc(1061, 65)
  : Buffer.from("Dabao | shipment 42 | seals intact");
const message = Buffer.concat([
  Buffer.from([1, 0, 1, 2]),
  payer,
  Buffer.from(program.toString(16).padStart(64, "0"), "hex"),
  Buffer.alloc(32),
  Buffer.from([
    1,
    1,
    1,
    0,
    ...(memo.length < 128
      ? [memo.length]
      : [128 | (memo.length & 127), memo.length >> 7]),
  ]),
  memo,
]);
console.log(
  Buffer.concat([
    Buffer.of(1),
    sign(null, message, privateKey),
    message,
  ]).toString("base64"),
);
