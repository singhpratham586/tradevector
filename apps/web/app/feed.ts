import { useEffect, useState } from "react";
import { Frame, Boot, Account } from "./types";

export async function api(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
) {
  const response = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Terminal": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (
    response.status === 401 &&
    result?.detail === "Sign in to this private terminal."
  )
    location.reload();
  if (!response.ok) throw Error(result?.detail || "Server unavailable");
  return result;
}

export function useFeed() {
  const [boot, start] = useState<Boot>(),
    [frame, set] = useState<Frame>(),
    [account, update] = useState<Account>(),
    [online, up] = useState(false),
    [error, fail] = useState("");
  async function refresh() {
    update(await api("account"));
    fail("");
  }
  useEffect(() => {
    let active = true,
      ready = false,
      privateMode = false,
      ws: WebSocket | undefined,
      timer: number,
      last = 0,
      attempts = 0,
      seq = -1;
    function connect() {
      if (!active || !ready || ws || (privateMode && document.hidden)) return;
      const socket = new WebSocket(
        (location.protocol === "https:" ? "wss:" : "ws:") +
          "//" +
          location.host +
          "/stream",
      );
      ws = socket;
      seq = -1;
      last = Date.now();
      ws.onmessage = (event) => {
        try {
          const next = JSON.parse(event.data) as Frame;
          if (
            !Number.isSafeInteger(next.seq) ||
            !next.quotes?.NVDA ||
            Math.abs(Date.now() / 1000 - next.time) > 8
          )
            return;
          last = Date.now();
          attempts = 0;
          up(true);
          if (next.seq <= seq) return;
          seq = next.seq;
          set(next);
        } catch {
          ws?.close();
        }
      };
      ws.onclose = () => {
        if (ws !== socket) return;
        ws = undefined;
        up(false);
        if (active && (!privateMode || !document.hidden))
          timer = window.setTimeout(
            connect,
            Math.min(15000, 500 * 2 ** attempts++),
          );
      };
    }
    function visibilityChanged() {
      if (!privateMode || !ready) return;
      clearTimeout(timer);
      if (document.hidden) {
        ws?.close();
        ws = undefined;
        up(false);
      } else {
        connect();
        refresh().catch((e) => fail(e.message));
      }
    }
    document.addEventListener("visibilitychange", visibilityChanged);
    api("start", {})
      .then(async (data) => {
        if (!active) return;
        start(data);
        set(data.frame);
        await refresh();
        privateMode = !!data.private;
        ready = true;
        if (active) connect();
      })
      .catch((e) => fail(e.message));
    const pulse = window.setInterval(() => {
      if (ws && Date.now() - last > 7500) {
        up(false);
        ws.close();
      }
    }, 1500);
    const poll = window.setInterval(() => {
      if (!document.hidden && ws) refresh().catch((e) => fail(e.message));
    }, 6000);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", visibilityChanged);
      ws?.close();
      clearInterval(pulse);
      clearInterval(poll);
      clearTimeout(timer);
    };
  }, []);
  return { boot, frame, account, online, refresh, error };
}

export function useResource<T>(url: string, ms = 0) {
  const [state, set] = useState<{ url: string; data?: T; error?: string }>({
    url: "",
  });
  useEffect(() => {
    if (!url) return;
    let live = true,
      loading = false;
    const load = () => {
      if (loading) return;
      loading = true;
      api(url)
        .then((data) => {
          if (live) set({ url, data });
        })
        .catch((e) => {
          if (live) set({ url, error: e.message });
        })
        .finally(() => (loading = false));
    };
    load();
    const handle = ms
      ? setInterval(() => {
          if (!document.hidden) load();
        }, ms)
      : 0;
    return () => {
      live = false;
      clearInterval(handle);
    };
  }, [url, ms]);
  return state.url === url ? state : { url, data: undefined, error: undefined };
}
