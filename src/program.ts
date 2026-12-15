import { sha256, revision, cores } from "./discovery.ts";
import { hex } from "./serial.ts";
export const kernel =
  "dbf6f9a7e7bd47afaf3985166548759118070a9001dd809a8c291e326b4a82da";
export type Program = {
  inputs: number[];
  words: number[];
  mode: number;
  offsets: string;
};
export type Observation = {
  level: number;
  events: number;
  fifo: number[];
  acks: number[];
};
export type RTL = Observation & { rev: string; kernel: string; status: number };
export type Pair = { request: string; reply: string };
export type Trial = { program: Program; usb?: Pair; rtl?: RTL };
export const modes = ["FIFO 1", "Set events", "Clear events"];
export const examples = [
  {
    name: "Cold chain",
    source: "sltiu x5, x4, 81\nxori  x5, x5, 1\nsll   x4, x5, x1",
    inputs: [65, 91, 73, 108],
    mode: 1,
  },
  {
    name: "Packet logger",
    source: "slli x4, x4, 2\nor   x4, x4, x1",
    inputs: [17, 23, 41, 67],
    mode: 0,
  },
  {
    name: "Event bits",
    source: "addi x4, x0, 1\nsll  x4, x4, x1",
    inputs: [0, 0, 0, 0],
    mode: 1,
  },
  {
    name: "Clear flags",
    source: "addi x4, x0, 1\nsll  x4, x4, x1",
    inputs: [0, 0, 0, 0],
    mode: 2,
  },
  {
    name: "Custom BIO",
    source: "addi x5, x4, 7\nxor  x4, x5, x1",
    inputs: [3, 9, 27, 81],
    mode: 0,
  },
];
const names = ["add", "sll", "slt", "sltu", "xor", "srl", "or", "and"];
const imm = ["addi", "slli", "slti", "sltiu", "xori", "srli", "ori", "andi"];
export const mnemonics = [...names, "sub", "sra", ...imm, "srai"];
function fields(w: number) {
  const op = w & 127,
    d = (w >>> 7) & 31,
    fn = (w >>> 12) & 7,
    a = (w >>> 15) & 31,
    b = (w >>> 20) & 31,
    hi = w >>> 25;
  const source = (r: number) => r < 2 || (r >= 4 && r <= 9);
  if (
    !Number.isInteger(w) ||
    w < 0 ||
    w > 0xffffffff ||
    d < 4 ||
    d > 9 ||
    !source(a)
  )
    throw Error("Write x4–x9 and read x0, x1 or x4–x9.");
  if (
    op === 51 &&
    source(b) &&
    (hi === 0 || (hi === 32 && (fn === 0 || fn === 5)))
  )
    return { d, fn, a, b, alt: hi === 32, reg: true };
  if (op === 19) {
    if (b === 20)
      throw Error(
        "Immediate encodes the reserved x20 field. Split this operation.",
      );
    if ((fn !== 1 && fn !== 5) || hi === 0 || (fn === 5 && hi === 32))
      return { d, fn, a, b: w >> 20, alt: fn === 5 && hi === 32, reg: false };
  }
  throw Error("Unsupported instruction or register.");
}
export function compile(text: string) {
  const words: number[] = [];
  for (const [i, line] of text.split("\n").entries()) {
    const clean = line.split("#")[0].trim().toLowerCase();
    if (!clean) continue;
    try {
      let w: number;
      if (/^(0x)?[0-9a-f]{8}$/.test(clean)) w = parseInt(clean, 16);
      else {
        const match =
          /^([a-z]+)\s+x([0-9]{1,2})\s*,\s*x([0-9]{1,2})\s*,\s*(x\d{1,2}|-?\d+|0x[0-9a-f]+)$/.exec(
            clean,
          );
        if (!match || !mnemonics.includes(match[1]))
          throw Error(
            "Use a supported ALU instruction or one 8-digit hex word.",
          );
        const [, name, rd, rs, rhs] = match,
          reg = names.includes(name) || ["sub", "sra"].includes(name);
        if (+rd > 31 || +rs > 31 || reg !== rhs.startsWith("x"))
          throw Error("Check the register and last operand.");
        const fn =
          name === "sub"
            ? 0
            : name.startsWith("sra")
              ? 5
              : (reg ? names : imm).indexOf(name);
        const v = Number(rhs.replace(/^x/, ""));
        if (reg || fn === 1 || fn === 5) {
          if (v < 0 || v > 31) throw Error("Register or shift out of range.");
        } else if (v < -2048 || v > 2047)
          throw Error("Use a signed 12-bit immediate.");
        w =
          ((reg ? 51 : 19) |
            (+rd << 7) |
            (fn << 12) |
            (+rs << 15) |
            (v << 20) |
            (["srai", "sra", "sub"].includes(name) ? 1 << 30 : 0)) >>>
          0;
      }
      fields(w);
      words.push(w);
    } catch (e) {
      throw Error("Line " + (i + 1) + " · " + (e as Error).message);
    }
  }
  if (!words.length || words.length > 12) throw Error("Use 1–12 instructions.");
  return words;
}
export function validate(p: Program) {
  if (
    !Array.isArray(p.inputs) ||
    p.inputs.length !== 4 ||
    p.inputs.some((v) => !Number.isInteger(v) || v < 0 || v > 65535) ||
    typeof p.offsets !== "string" ||
    !/^[0-3]{4}$/.test(p.offsets) ||
    ![0, 1, 2].includes(p.mode) ||
    !Array.isArray(p.words) ||
    !p.words.length ||
    p.words.length > 12
  )
    throw Error(
      "Use four integer samples from 0 to 65535, four slots from 0 to 3 and 1–12 instructions.",
    );
  p.words.forEach(fields);
  return p;
}
export function execute(p: Program) {
  validate(p);
  return p.inputs.map((sample, id) => {
    const r = new Uint32Array(10);
    r[1] = id;
    r[4] = sample;
    for (const word of p.words) {
      const { d, a, b, reg, fn, alt } = fields(word),
        x = r[a],
        y = reg ? r[b] : b >>> 0;
      r[d] = [
        alt ? x - y : x + y,
        x << y,
        Number((x | 0) < (y | 0)),
        Number(x < y),
        x ^ y,
        alt ? x >> y : x >>> y,
        x | y,
        x & y,
      ][fn];
    }
    return r[4];
  });
}
export function repair(p: Program) {
  const order = cores.slice().sort((a, b) => +p.offsets[a] - +p.offsets[b]);
  return { ...p, offsets: cores.map((i) => order.indexOf(i)).join("") };
}
export function predictProgram(p: Program): Observation {
  const computed = execute(p);
  const chosen = [...new Set(p.offsets)]
    .sort()
    .map((slot) => computed[p.offsets.indexOf(slot)]);
  const mask = chosen.reduce((a, b) => a | b, 0) & 0xffffff;
  const fifo = p.mode === 0 ? chosen : [];
  return {
    level: 0x504 + fifo.length * 16,
    events: p.mode === 0 ? 0 : p.mode === 1 ? mask : 0xffffff ^ mask,
    fifo,
    acks: [0, 1, 2, 3],
  };
}
export const nonce = () => hex(crypto.getRandomValues(new Uint32Array(1))[0]);
export function request(p: Program, id = nonce()) {
  validate(p);
  return (
    "P" +
    id +
    p.mode +
    p.offsets +
    p.inputs.map((n) => n.toString(16).padStart(4, "0")).join("") +
    p.words.map(hex).join("")
  );
}
export async function payload(pair: Pair, expected: string) {
  const { request: q, reply: r } = pair;
  if (
    q !== expected ||
    !/^[PM][0-9a-f]{8,}$/.test(q) ||
    !r.startsWith("3" + q.slice(0, 9) + (await sha256(q))) ||
    !/^[a-f0-9]+$/.test(r.slice(74))
  )
    throw Error("Request digest or response mismatch.");
  if (r.slice(74, 76) !== "00")
    throw Error("Dabao rejected this request · " + r.slice(74, 76));
  return r.slice(76);
}
export async function decodeProgram(p: Program, usb: Pair) {
  const s = await payload(usb, request(p, usb.request.slice(1, 9)));
  if (!s.startsWith(kernel)) throw Error("Unknown kernel build.");
  const level = parseInt(s.slice(64, 68), 16),
    events = parseInt(s.slice(68, 74), 16),
    n = (level >> 4) & 15;
  if (n > 4 || level !== 0x504 + n * 16 || s.length !== 74 + 8 * (n + 4))
    throw Error("Invalid queue levels or truncated reply.");
  const numbers = s
    .slice(74)
    .match(/.{8}/g)!
    .map((x) => parseInt(x, 16));
  return { level, events, fifo: numbers.slice(0, n), acks: numbers.slice(n) };
}
export function matches(a: Observation, b: Observation) {
  return (
    a.level === b.level &&
    a.events === b.events &&
    Array.isArray(b.fifo) &&
    Array.isArray(b.acks) &&
    a.fifo.join() === b.fifo.join() &&
    a.acks.join() === b.acks.join()
  );
}
export async function inspectTrial(t: Trial) {
  const model = predictProgram(t.program),
    board = t.usb ? await decodeProgram(t.program, t.usb) : undefined;
  if (
    t.rtl &&
    (t.rtl.rev !== revision ||
      t.rtl.kernel !== kernel ||
      !Number.isInteger(t.rtl.status) ||
      t.rtl.status < 0 ||
      t.rtl.status > 0xffffff)
  )
    throw Error("Check BIO-sim revision and template.");
  return {
    ...t,
    model,
    board,
    agrees:
      (!board || matches(model, board)) && (!t.rtl || matches(model, t.rtl)),
  };
}
