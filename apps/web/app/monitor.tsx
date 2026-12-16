import { useState } from "react";
import { Desk } from "./types";
import { useResource, api } from "./feed";
import { Table, num, Log } from "./atoms";
type Health = {
  uptime: number;
  db: number;
  cpu: number;
  memory: number;
  connections: number;
  errors: number;
  native: boolean;
  timings: Record<string, { count: number; rate: number; p95: number | null }>;
};
export function Monitor({ d }: { d: Desk }) {
  const { data: s, error } = useResource<Health>("system", 3000);
  const [result, set] = useState("");
  if (!s) return <p>{error || "Measuring…"}</p>;
  return (
    <div className="column">
      <section className="panel padded form">
        <h1>System monitor</h1>
        <div className="numbers">
          {Object.entries({
            "API uptime": s.uptime + "s",
            CPU: s.cpu + "%",
            Memory: num(s.memory) + " MB",
            WebSockets: s.connections,
            Database: num(s.db, 3) + " ms",
            "Feed errors": s.errors,
            Exchange: s.native ? "Loaded" : "Offline",
          }).map(([key, v]) => (
            <div key={key}>
              <small>{key}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <Table
          headers={["Event · 60s window", "Samples", "Per second", "p95 · ms"]}
        >
          {Object.entries(s.timings).map(([k, r]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{r.count}</td>
              <td>{num(r.rate)}</td>
              <td>{r.p95 === null ? "—" : num(r.p95, 4)}</td>
            </tr>
          ))}
        </Table>
        <p>
          Feed samples measure complete market snapshots. Matching includes the
          selected simulation adapter. CPU and memory describe the API process.
        </p>
      </section>
      <section className="panel padded form">
        <div className="row">
          <h3>Account audit trail</h3>
          <button
            className="btn push"
            onClick={async () =>
              set(
                (await api("audit")).valid ? "Chain verified" : "Invalid chain",
              )
            }
          >
            Verify chain
          </button>
          {result}
        </div>
        <Log rows={d.a.events} keys={["seq", "ts", "kind", "digest"]} />
      </section>
    </div>
  );
}
