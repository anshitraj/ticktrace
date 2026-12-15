import { useState } from "react";
import { Download, ExternalLink, Play } from "lucide-react";
import {
  auditDevnet,
  checkDevnet,
  explorer,
  validId,
  type DevnetReport,
} from "./devnet";
import type { Link } from "./serial";

export function Devnet({
  offline,
  connected,
  link,
  wait,
  busy,
}: {
  offline?: boolean;
  connected: boolean;
  link: Link;
  wait: (v: boolean) => void;
  busy: boolean;
}) {
  const [input, edit] = useState(""),
    [result, show] = useState<DevnetReport>(),
    [status, progress] = useState(""),
    [error, warn] = useState("");
  const id = input.trim(),
    invalid = !!id && !validId(id);
  async function run() {
    wait(true);
    warn("");
    show(undefined);
    try {
      if (offline) {
        const recording = JSON.parse(
          document.getElementById("devnet")!.textContent!,
        );
        await auditDevnet(recording);
        show(recording);
        return;
      }
      const receipt = await checkDevnet(id, (q) => link.exchange(q), progress);
      show(receipt);
    } catch (e) {
      warn((e as Error).message + " No saved results were used.");
    } finally {
      wait(false);
      progress("");
    }
  }
  function save() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }),
    );
    a.download = "ticktrace-devnet-" + result?.tx.slot + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="appGrid">
      <section className="appEditor">
        <h2>Solana Devnet</h2>
        {offline ? (
          <>
            <p>
              Offline recording from the filmed Devnet run. Replay checks the
              captured USB replies and signatures without contacting the network
              or a board.
            </p>
            <button className="runApp" disabled={busy} onClick={run}>
              Replay recording
            </button>
          </>
        ) : (
          <>
            <p>
              Fetch a recent finalized transaction or paste a public transaction
              signature. Only successful legacy transactions with one signer are
              supported.
            </p>
            <label>
              Transaction signature · optional
              <textarea
                value={input}
                rows={3}
                spellCheck={false}
                disabled={busy}
                autoComplete="off"
                placeholder="Leave blank for a recent transaction"
                onChange={(e) => {
                  edit(e.target.value);
                  show(undefined);
                  warn("");
                }}
              />
            </label>
            <p>
              Public transaction IDs only. Never enter a private key or seed
              phrase. No wallet or funding needed.
            </p>
            <div className="appActions">
              <button
                className="runApp"
                disabled={!connected || busy || invalid}
                onClick={run}
              >
                <Play />
                Verify on Dabao
              </button>
              {input && (
                <button
                  disabled={busy}
                  onClick={() => {
                    edit("");
                    warn("");
                    show(undefined);
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            {!connected && (
              <p>
                Connect Dabao to run. This check requires a physical board and
                internet access.
              </p>
            )}
          </>
        )}
        {(error || invalid) && (
          <p role="alert" className="attention">
            {error || "Enter a Base58 transaction signature."}
          </p>
        )}
        {!offline && (
          <p>
            The browser requests the original packet from api.devnet.solana.com.
            Dabao checks its Ed25519 signature over USB. WebCrypto checks the
            same bytes independently.
          </p>
        )}
        <p>
          The RPC supplies finality. Signature verification alone cannot prove a
          payment. No transaction is signed or sent.
        </p>
      </section>
      <aside className="appResults" aria-live="polite">
        {status ? (
          <h2>{status}</h2>
        ) : result ? (
          <>
            <div className="appTitle">
              <b>
                {offline
                  ? "Recorded Devnet · saved USB"
                  : "Devnet RPC · USB capture"}
              </b>
              <button onClick={save}>
                <Download />
                Export
              </button>
            </div>
            <section className="reading devnetReceipt">
              <small>Finalized · slot {result.tx.slot}</small>
              <h3>
                {result.checks.every(
                  (c, i) => c.browser === !i && c.board === !i,
                )
                  ? "Both checks passed"
                  : "Unexpected result"}
              </h3>
              <p>
                Fetched {new Date(result.fetched).toLocaleString()} ·{" "}
                {atob(result.tx.value).length} bytes
              </p>
              <a target="_blank" rel="noreferrer" href={explorer(result.tx.id)}>
                View on Solana Explorer <ExternalLink size={14} />
              </a>
              <code>{result.tx.id}</code>
              <details>
                <summary>Signer public key</summary>
                <code>{result.tx.signer}</code>
              </details>
            </section>
            {result.checks.map((c, i) => (
              <section className="reading" key={i}>
                <small>
                  {i
                    ? "Control · one signature bit changed"
                    : "Original Devnet transaction"}
                </small>
                <h3>
                  {c.board !== c.browser
                    ? "Verifier disagreement"
                    : c.board
                      ? "Signature matches"
                      : "Signature rejected"}
                </h3>
                <dl>
                  <dt>Dabao CPU</dt>
                  <dd>{c.board ? "Match" : "Reject"}</dd>
                  <dt>WebCrypto</dt>
                  <dd>{c.browser ? "Match" : "Reject"}</dd>
                </dl>
              </section>
            ))}
          </>
        ) : (
          <div className="appIntro">
            <small>
              {offline ? "OFFLINE REPLAY" : "LIVE CHECK · READ ONLY"}
            </small>
            <h2>Can Dabao spot a one-bit change?</h2>
            <p>
              First, verify a real Devnet signature. Then flip one bit in a copy
              of the signature and ask the board again. The original should pass
              and the copy should fail.
            </p>
            <p>
              Each run includes the transaction ID, finalized slot, Explorer
              link and both USB replies.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
