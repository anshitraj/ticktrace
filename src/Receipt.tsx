import { useState, useEffect } from "react";
import { FileCheck2, FileWarning, Upload } from "lucide-react";
import { portable, type Report, type Sample } from "./lab";
import { verifyHardware, type Fingerprint } from "./proof";

export function useReceipt(report?: Report) {
  const [state, update] = useState<{
    report: Report;
    value?: Fingerprint;
    error?: string;
  }>();
  useEffect(() => {
    if (!report) return;
    let current = true;
    verifyHardware(report)
      .then((value) => {
        if (current) update({ report, value });
      })
      .catch((e) => {
        if (current) update({ report, error: String(e) });
      });
    return () => {
      current = false;
    };
  }, [report]);
  return report === state?.report ? state : undefined;
}
export function Receipt({
  receipt,
}: {
  receipt: ReturnType<typeof useReceipt>;
}) {
  if (!receipt) return <p>Checking the board’s fingerprint…</p>;
  const { value, error, report } = receipt;
  if (!value)
    return (
      <p className="warning">
        <FileWarning />{" "}
        {error ?? "Older recording. No hardware fingerprint was collected."}
      </p>
    );
  return (
    <section className="receipt">
      <FileCheck2 aria-hidden="true" />
      <div>
        <b>
          Board and browser fingerprints match
          {report.records.length < report.total || report.error
            ? " · partial report"
            : ""}
        </b>
        <details>
          <summary>View SHA-256 fingerprint</summary>
          <p>
            {value.manual
              ? "User-selected order."
              : "Dabao chose the order at random."}{" "}
            Its crypto accelerator and the browser each hashed{" "}
            {report.records.length.toLocaleString("en-US")} replies.
          </p>
          <p>
            The SHA-256 check covers the opening and each USB reply in order. It
            can catch a changed recording. Anyone can recompute it, so it cannot
            prove who made the file. Dates and other computer details are
            outside this check.
          </p>
          <code>
            SHA-256 · {value.digest}
            <br />
            Public random sample · {value.random}
            <br />
            Order number · {value.seed}
          </code>
        </details>
      </div>
    </section>
  );
}

export function CheckFile({
  refs,
  busy,
}: {
  refs: Map<string, Sample>;
  busy: boolean;
}) {
  const [message, say] = useState(""),
    [checking, check] = useState(false),
    [bad, fail] = useState(false);
  async function read(file: File) {
    check(true);
    fail(false);
    say("Checking " + file.name + "…");
    try {
      if (file.size > 16000000)
        throw Error("Choose a Dabao Processor Lab report smaller than 16 MB.");
      const data = JSON.parse(await file.text());
      const { summary, references } = portable(data, refs);
      const fingerprint = await verifyHardware(data);
      if (!fingerprint)
        throw Error("This older file has no hardware fingerprint.");
      if (
        JSON.stringify(data.summary) !== JSON.stringify(summary) ||
        JSON.stringify(data.references) !== JSON.stringify(references)
      )
        throw Error(
          "The saved summary or simulation references differ from the recomputed report.",
        );
      fail(
        !summary.complete ||
          !!summary.deviations.length ||
          !!summary.unstable.length,
      );
      say(
        file.name +
          " · Fingerprint matches · " +
          (summary.complete ? "Complete" : "Incomplete") +
          " · " +
          summary.matched +
          "/" +
          summary.observed +
          " match the simulation · " +
          summary.unstable.length +
          " changed repeats · SHA-256 " +
          fingerprint.digest,
      );
    } catch (e) {
      fail(true);
      say("File could not be verified. " + String(e));
    } finally {
      check(false);
    }
  }
  return (
    <section className="paper checker">
      <div className="row">
        <div>
          <h2>Check a downloaded report</h2>
          <p>Choose a Full JSON file to verify it locally.</p>
        </div>
        <label className="file right">
          <Upload size={16} />
          Check file
          <input
            type="file"
            disabled={busy || checking}
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void read(f);
            }}
          />
        </label>
      </div>
      {message && (
        <p aria-live="polite" className={bad ? "Fail" : "Pass"}>
          {message}
        </p>
      )}
    </section>
  );
}
