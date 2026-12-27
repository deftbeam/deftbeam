// Whether a database is on this computer: the seed's accounts have a published password, so it
// asks before writing them anywhere else (scripts/seed.mjs, scripts/setup.mjs).

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * The hosts a postgres.js client connects to that aren't this computer; empty for a local
 * database. Reads the client's own options, so it can't disagree with where it connects.
 *
 * @param {{ options: { host: string[] } }} sql
 * @returns {string[]}
 */
export function remoteHosts(sql) {
  // A path is a Unix socket.
  return sql.options.host.filter(
    (host) => !LOCAL_HOSTS.has(host.toLowerCase()) && !host.startsWith("/"),
  );
}
