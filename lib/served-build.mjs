/**
 * Serve a Next.js site's production build on a free local port for as long
 * as a check needs it, then stop it.
 *
 * A check of the rendered site (check-routes, check-page-meta, check-links)
 * reads what `next start` serves, not the source, so it runs after
 * `next build` and makes no build of its own.
 *
 *   const result = await withBuiltSite(async (base) => fetch(base + "/"));
 *
 * On a Ctrl-C, a kill or a closed terminal while it runs, it stops the server,
 * so no orphaned server holds the port; it raises the signal again only when
 * nothing else handles it, so the default then ends the process.
 */

import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {createServer} from "node:net";
import path from "node:path";
import {setTimeout as sleep} from "node:timers/promises";

const HOST = "127.0.0.1";
// The default distDir; a site that moves it is not supported.
const BUILD_ID = ".next/BUILD_ID";
// The site's own `next`, never one on the PATH nor one `npx` would offer to
// download; resolved against the site's root when a check starts.
const NEXT_BIN = "node_modules/.bin/next";
const READY_POLL_MS = 250;
/** One readiness probe's limit: a server that takes the connection but is
 *  slow to render the page is up. */
const PROBE_TIMEOUT_MS = 5000;
const READY_TIMEOUT_MS = 60_000;
// A page waiting on a dead upstream must fail the check, not hang it.
const REQUEST_TIMEOUT_MS = 30_000;
/** The signals that end a run, on which the server is stopped first.
 *  @type {NodeJS.Signals[]} */
const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];
/** Requests a check sends the served build at once: enough to keep a few
 *  hundred pages quick without starving the one `next start` process. */
export const SERVED_BUILD_CONCURRENCY = 8;

/**
 * Run `check(base)` against the build in the working directory, served at
 * `base`. The server is stopped however the run ends. With no build, or a
 * server that dies or never answers, it throws, with the server's output.
 * @template T
 * @param {(base: string) => Promise<T>} check a check of the build at
 *   `base`. If the server dies under it, this rejects at once and the check
 *   is left running; a caller that goes on should stop it, as the bins do by
 *   exiting.
 * @returns {Promise<T>}
 */
export const withBuiltSite = async (check) => {
  if (!existsSync(BUILD_ID)) {
    throw new Error(
      `no ${BUILD_ID}; run \`next build\` first (a custom distDir is not supported)`,
    );
  }
  const port = await freePort();
  const base = `http://${HOST}:${port}`;
  const {server, output, died} = startServer(port);
  // Reap the server even when the run is interrupted before `finally` (an
  // aborted agent, Ctrl-C): otherwise its workers orphan and hold the port.
  const stop = () => stopServer(server);
  // On a signal (Ctrl-C, a kill, a closed terminal, which the detached server
  // would not get), stop the server; the caller's own handler, or failing one
  // the default, decides what happens next.
  /** @param {NodeJS.Signals} signal */
  const onSignal = (signal) => {
    stop();
    process.off(signal, onSignal);
    // With no other handler, raise it again for the default (the process
    // ends); a caller with its own handler has already had it.
    if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
  };
  process.once("exit", stop);
  for (const signal of SIGNALS) process.on(signal, onSignal);
  const ready = new AbortController();
  try {
    await Promise.race([waitForServer(base, output, ready.signal), died]);
    return await Promise.race([check(base), died]);
  } finally {
    ready.abort();
    stop();
    process.off("exit", stop);
    for (const signal of SIGNALS) process.off(signal, onSignal);
  }
};

/** A request a page check makes, to the served build or a link it follows,
 *  that gives up after REQUEST_TIMEOUT_MS, so a dead upstream fails the
 *  check instead of hanging it.
 *  @param {string} url @param {RequestInit} [init] */
export const fetchFromBuild = (url, init = {}) => {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  // A caller's own signal still aborts it, beside the timeout.
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(url, {...init, signal});
};

/** A free local port, so a dev server already on 3000 is never in the way,
 *  and no orphaned server on a fixed port can answer in the build's place.
 *  @returns {Promise<number>} */
const freePort = () =>
  new Promise((resolve, reject) => {
    const listener = createServer();
    listener.on("error", reject);
    listener.listen(0, HOST, () => {
      const {port} = /** @type {import("node:net").AddressInfo} */ (listener.address());
      listener.close(() => resolve(port));
    });
  });

/** `next start` in its own process group, so the stop reaches `next-server`
 * and not only its launcher. `died` rejects the moment the server fails to
 * spawn or exits, so a dead server fails the check now, not at the timeout.
 * @param {number} port
 * @returns {{server: import("node:child_process").ChildProcess,
 *   output: string[], died: Promise<never>}} */
const startServer = (port) => {
  const args = ["start", "-p", String(port), "-H", HOST];
  const server = spawn(path.resolve(NEXT_BIN), args, {
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  /** @type {string[]} */
  const output = [];
  server.stdout?.on("data", (d) => output.push(String(d)));
  server.stderr?.on("data", (d) => output.push(String(d)));
  /** @type {Promise<never>} */
  const died = new Promise((_, reject) => {
    server.on("error", (err) => reject(new Error(`could not start next: ${err}`)));
    server.on("exit", (code) =>
      reject(new Error(`next start exited (${code})\n${output.join("")}`)),
    );
  });
  // The exit the stop itself causes is expected, so nothing awaits it then.
  died.catch(() => {});
  return {server, output, died};
};

/** Stop the server's process group; one that has already exited is fine.
 *  @param {import("node:child_process").ChildProcess} server */
const stopServer = (server) => {
  // Its pipes would keep node alive after the check; closing them lets the
  // caller's process end on its own.
  server.stdout?.destroy();
  server.stderr?.destroy();
  if (server.pid === undefined) return;
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch (err) {
    if (/** @type {NodeJS.ErrnoException} */ (err).code !== "ESRCH") throw err;
  }
};

/** Resolves once the server answers or takes the connection; keeps polling
 *  only while the connection is refused, until the deadline.
 *  Stops when `stopped` aborts, so a dead server leaves no poll running.
 *  @param {string} base @param {string[]} output @param {AbortSignal} stopped */
const waitForServer = async (base, output, stopped) => {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline && !stopped.aborted) {
    try {
      // Any answer proves the server is up, a redirect included: following
      // one could wait on a host that is not this server.
      const res = await fetch(`${base}/`, {
        redirect: "manual",
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      await res.arrayBuffer();
      return;
    } catch (err) {
      // A timeout means the server took the connection and is slow to render
      // the page, so it is up; only a refused connection means not yet.
      if (err instanceof DOMException && err.name === "TimeoutError") return;
      if (!(err instanceof TypeError)) throw err;
    }
    await sleep(READY_POLL_MS);
  }
  throw new Error(`the server never answered at ${base}\n${output.join("")}`);
};
