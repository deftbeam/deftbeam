// Generated hostile inputs for tests of code that reads what someone typed, pasted or crafted
// (the address bar, a path a browser reports). Built from the pieces that have broken URL handling
// elsewhere (slashes both ways, control characters, encodings, schemes), so a test checks what must
// hold for every input, not only for the examples it chose. Seeded, so a failure names an input
// that replays. Shared by the tests of several folders, so it imports nothing.

/** A seeded random generator (mulberry32). */
export function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const PIECES = [
  "/",
  "//",
  "\\",
  "/\\",
  "\t",
  "\n",
  "\r",
  " ",
  "\u0000",
  "　",
  ":",
  "@",
  "?",
  "#",
  "&",
  "=",
  "%",
  "%2F",
  "%5C",
  "%09",
  "%00",
  ".",
  "..",
  "-",
  "+",
  "0",
  "1",
  "9",
  "1e3",
  "0x10",
  "Infinity",
  "NaN",
  "evil.example",
  "localhost",
  "dashboard",
  "settings",
  "é",
  "设置",
  "http:",
  "https:",
  "javascript:",
  "data:",
  "mailto:",
];

function corpus(seed: number, size: number): string[] {
  const random = seeded(seed);
  const inputs: string[] = [];
  for (let i = 0; i < size; i++) {
    let value = "";
    for (let n = Math.floor(random() * 8); n > 0; n--) {
      value += PIECES[Math.floor(random() * PIECES.length)];
    }
    inputs.push(value);
  }
  return inputs;
}

/**
 * Every way of writing up to three separators before a host: the shapes ("//host", "/\t/host",
 * "/\\host", " /host") that browsers turn into another site, which random pieces rarely reach. Also
 * behind dots, which resolve away and leave the separators first.
 */
function separatorShapes(): string[] {
  const separators = ["", "/", "\\", "\t", "\n", "\r", " ", "%2F", "%09", "%5C"];
  const shapes: string[] = [];
  for (const a of separators)
    for (const b of separators)
      for (const c of separators) {
        shapes.push(`${a}${b}${c}evil.example/path`, `/${a}${b}${c}evil.example`);
        for (const dots of ["/.", "/a/..", "/%2e%2e"])
          shapes.push(`${dots}${a}${b}${c}evil.example`);
      }
  return shapes;
}

/** The separator shapes, then 3,000 random inputs; the same list on every run. */
export function untrustedInputs(): string[] {
  return [...separatorShapes(), ...corpus(7, 3_000)];
}
