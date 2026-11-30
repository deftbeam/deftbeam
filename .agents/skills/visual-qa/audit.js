// The same checks on every page: run this whole file in the page once it has loaded (SKILL.md,
// "Tools"; it is one expression). It reports facts; SKILL.md says what is a bug.
// Only what a visitor can see counts: Next.js keeps visited pages and streamed placeholders in the
// DOM, hidden, and those must not produce findings.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  await wait(1500);
  const root = document.documentElement;
  const visible = (el) =>
    el.getClientRects().length > 0 &&
    !el.closest("[hidden], [aria-hidden='true']") &&
    getComputedStyle(el).visibility !== "hidden";
  const describe = (el) =>
    `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} "${(el.textContent || "").trim().slice(0, 40)}" .${String(el.className).slice(0, 60)}`;
  const isCode = (el) =>
    !!el.closest("code, pre, kbd") || /mono/.test(getComputedStyle(el).fontFamily);
  // A box that scrolls or clips sideways may hold wider content; only overflow past it counts.
  const insideScroller = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true;
    }
    return false;
  };

  // 1. The Next.js dev overlay collects every error React and Next.js reported, including ones the
  // console tool misses because they were logged before it attached. Its badge is the "N Issues"
  // pill; open it, read each issue, and close it again.
  const overlay = document.querySelector("nextjs-portal")?.shadowRoot;
  const devIssues = [];
  const badge = overlay?.querySelector("[data-issues-open]");
  if (overlay && badge) {
    if (!overlay.querySelector("#nextjs__container_errors_desc")) {
      badge.click();
      await wait(500);
    }
    const total =
      Number(overlay.querySelector("[data-nextjs-dialog-header-total-count]")?.textContent) || 1;
    for (let i = 0; i < total; i++) {
      const label = overlay.querySelector("#nextjs__container_errors_label")?.textContent ?? "";
      const message = overlay.querySelector("#nextjs__container_errors_desc")?.textContent ?? "";
      devIssues.push(`${label}: ${message}`.trim().slice(0, 300));
      const next = overlay.querySelector("[data-nextjs-dialog-error-next]");
      if (!next || next.disabled) break;
      next.click();
      await wait(300);
    }
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  }

  // 2. Nothing wider than the screen.
  const overflow = {
    page:
      root.scrollWidth > root.clientWidth ? `${root.scrollWidth}px > ${root.clientWidth}px` : null,
    elements: [...document.body.querySelectorAll("*")]
      .filter((el) => visible(el) && el.getBoundingClientRect().right > root.clientWidth + 1)
      .filter((el) => !insideScroller(el))
      .slice(0, 5)
      .map(describe),
  };

  // 3. Every control has an accessible name (a placeholder doesn't count).
  const unnamedControls = [
    ...document.querySelectorAll(
      "a[href], button, input:not([type=hidden]), select, textarea, [role=button]",
    ),
  ]
    .filter(visible)
    .filter(
      (el) =>
        !(
          el.getAttribute("aria-label") ||
          el.getAttribute("aria-labelledby") ||
          el.labels?.length ||
          el.getAttribute("title") ||
          el.textContent.trim() ||
          el.querySelector("img[alt]:not([alt=''])")
        ),
    )
    .map((el) => el.outerHTML.slice(0, 120));

  // 4. Text a visitor reads: raw message keys, and in another language, English left behind.
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    const text = node.textContent.trim();
    if (text && el && visible(el) && !isCode(el) && !el.closest("script, style, nextjs-portal")) {
      texts.push(text);
    }
  }
  const rawMessageKeys = [
    ...new Set(texts.flatMap((t) => t.match(/\b[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+\b/g) ?? [])),
  ].filter((key) => !/\.(com|net|org|io|dev|app|cn|md|ts|tsx|js|json|svg|png|csv)$/.test(key));
  const lang = root.lang || "";
  const brand = document.title.split("|").pop()?.trim() ?? "";
  const englishLeft = lang.startsWith("en")
    ? []
    : [
        ...new Set(
          texts.filter(
            (t) =>
              /[A-Za-z]{4,}/.test(t.replace(brand, "")) &&
              !/^[\w.+-]+@[\w.-]+$/.test(t) &&
              !/^https?:\/\//.test(t),
          ),
        ),
      ].slice(0, 10);

  // 5. One primary button per view.
  const primaryButtons = [
    ...document.querySelectorAll(
      "[data-slot=button].bg-cta, a.bg-cta, [data-slot=button].bg-primary, a.bg-primary",
    ),
  ]
    .filter(visible)
    .map((el) => el.textContent.trim());

  // 6. Text that runs out of its own box: a button or badge whose words don't fit (they never
  // wrap, so a long label in one language spills over its card), or a card's figure (a stat
  // card's "US$5,651.83" five cards to a row). Text cut off on purpose, with an ellipsis, is fine.
  const clippedText = [
    ...document.querySelectorAll("button, a, [data-slot=badge], th, label, [data-slot=card-title]"),
  ]
    .filter(visible)
    .filter((el) => {
      const style = getComputedStyle(el);
      return el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== "ellipsis";
    })
    .slice(0, 5)
    .map(describe);

  // 7. Every open dialog can be closed with a visible, named button (Escape and a click outside
  // aren't obvious to everyone). Alert dialogs, which ask for a decision, keep their two buttons.
  const dialogsWithoutClose = [...document.querySelectorAll("[role=dialog]")]
    .filter(visible)
    .filter(
      (dialog) =>
        ![...dialog.querySelectorAll("button")].some(
          (button) =>
            visible(button) &&
            (button.dataset.slot === "dialog-close" ||
              /close|关闭/i.test(
                `${button.getAttribute("aria-label") ?? ""} ${button.textContent ?? ""}`,
              )),
        ),
    )
    .map(describe);

  return {
    url: location.pathname + location.search.replace(/(token|code)=[^&]+/g, "$1=…"),
    title: document.title,
    lang,
    width: root.clientWidth,
    devIssues,
    overflow,
    unnamedControls,
    rawMessageKeys,
    englishLeft,
    primaryButtons,
    clippedText,
    dialogsWithoutClose,
  };
})();
