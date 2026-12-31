// Measures the screen that's showing, for screens_test.py: contrast, tap areas, sizes, and words that overlap or are cut off. Gives back what's wrong
() => {
  const out = [], root = document.querySelector("dialog[open]") || document.body, vis = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1;
  const name = (e) => (e.id ? "#" + e.id : e.className?.baseVal ?? (e.className || e.tagName)) + " “" + (e.getAttribute("aria-label") || e.innerText || e.placeholder || "").trim().slice(0, 28).replace(/\n/g, "/") + "”";
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])), ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const behind = (e) => { const stack = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3]) stack.push(c); if (c[3] > 0.99) break; } let b = [255, 255, 255]; for (const c of stack.reverse()) b = over(c, b); return b; };
  // contrast of words, placeholders and icons
  const seen = new Set();
  for (const e of root.querySelectorAll("*")) {
    if (!vis(e) || e.closest("svg") && e.tagName !== "svg") continue;
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()), field = /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/radio|checkbox|date|file/.test(e.type), icon = e.matches("svg.i");
    if (!text && !field && !icon) continue;
    const cs = getComputedStyle(e), b = behind(e), size = parseFloat(cs.fontSize), big = size >= 24 || (size >= 18.6 && cs.fontWeight >= 700), need = icon || big ? 3 : 4.5;
    for (const [what, c] of [["", cs.color], ...(field && e.placeholder && !e.value ? [["placeholder ", getComputedStyle(e, "::placeholder").color]] : [])]) {
      const r = ratio(over(rgb(c), b), b), k = what + cs.color + b + need; if (r < need && !seen.has(k)) { seen.add(k); out.push(`CONTRAST ${r.toFixed(2)} < ${need} ${what}${name(icon ? e.parentElement : e)}`); }
    }
    if (size < 12 && !icon) out.push(`SMALL TEXT ${size}px ${name(e)}`);
    if (field && !e.closest(".pour,.find,.step,.sh")) { const edge = ratio(rgb(cs.borderTopColor), behind(e.parentElement)); if (edge < 3) out.push(`FAINT EDGE ${edge.toFixed(2)} ${name(e)}`); }
  }
  // only the sizes and corners at the top of index.html, so no screen drifts away from the others. 8 px is for something inside a box, 5 px for a bar
  const probe = document.body.appendChild(document.createElement("span")), px = (v) => { probe.style.fontSize = `var(--${v})`; return getComputedStyle(probe).fontSize; }, sizes = ["tiny", "small", "text", "strong", "title", "page", "big"].map(px); probe.remove();
  for (const e of root.querySelectorAll("*")) {
    if (!vis(e) || e.closest("svg") || /radio|checkbox|date/.test(e.type)) continue;
    const cs = getComputedStyle(e), words = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName);
    if (words && !sizes.includes(cs.fontSize)) out.push(`ANOTHER TEXT SIZE ${cs.fontSize} ${name(e)}`);
    if (![0, 5, 8, 12, 18].includes(parseFloat(cs.borderTopLeftRadius))) out.push(`ANOTHER CORNER ${cs.borderTopLeftRadius} ${name(e)}`);
  }
  const at = scrollY, inner = document.getElementById("sh-b").scrollTop; // put back at the end
  // the small line covers what scrolls under it on purpose, and hides a moment after the page is back at the top: too late for this. screens_test.py looks at it on its own
  const mini = document.getElementById("mini"); if (mini) mini.style.display = "none";
  // how much of the screen each control answers to
  const ctl = [...root.querySelectorAll("button, a, select, input, textarea, summary")].filter((e) => vis(e) && !e.disabled && !/file/.test(e.type) && !e.closest(".seg") && !e.matches(".tick input,.chk input")).concat([...root.querySelectorAll(".seg label, .tick label, .chk")].filter(vis));
  for (const e of ctl) {
    e.scrollIntoView({ block: "center" }); const r = e.tagName === "A" ? e.getClientRects()[0] : e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = (a, b) => { const h = document.elementFromPoint(a, b); return !!h && (e.contains(h) || (!!h.closest("#toast") && !e.closest("#toast")) || e === h.closest("label") || h.closest("label")?.contains(e)); };
    if (!hit(x, y)) { const h = document.elementFromPoint(x, y); if (e.type !== "date" && !h?.closest("#toast")) out.push(`COVERED ${name(e)} by ${h ? name(h) : "nothing"}`); continue; }
    let w = 1, h = 1; for (let i = 1; i < 60 && hit(x - i, y); i++) w++; for (let i = 1; i < 60 && hit(x + i, y); i++) w++; for (let i = 1; i < 60 && hit(x, y - i); i++) h++; for (let i = 1; i < 60 && hit(x, y + i); i++) h++;
    if (Math.min(w, h) < (e.tagName === "A" ? 24 : 43)) out.push(`TAP ${w}x${h} ${name(e)}`);
    if (e.scrollWidth > e.clientWidth + 1 && !e.closest(".pour") && !/INPUT|TEXTAREA/.test(e.tagName)) out.push(`CUT ${name(e)} ${e.scrollWidth}>${e.clientWidth}`);
    if (e.placeholder && !e.value) { const s = getComputedStyle(e); cv.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; const room = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); if (cv.measureText(e.placeholder).width > room + 1) out.push(`CUT PLACEHOLDER ${name(e)}`); }
  }
  // words over other words
  const boxes = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode, p = n.parentElement; if (!n.data.trim() || !vis(p) || p.closest("#toast,#tabs,#t-add,option,script,style,.sf,.sh")) continue; const g = document.createRange(); g.selectNodeContents(n); const list = p.closest("#c-list")?.getBoundingClientRect(); for (const r of g.getClientRects()) if (!list || (r.bottom > list.top + 1 && r.top < list.bottom - 1)) boxes.push([r, p, n.data.trim()]); } // a week scrolled out of the calendar is over nothing
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, p, s] = boxes[i], [b, q, t] = boxes[j]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 5) out.push(`OVERLAP “${s.slice(0, 24)}” / “${t.slice(0, 24)}”`); }
  const wide = root === document.body ? document.documentElement.scrollWidth - innerWidth : document.getElementById("sh-b").scrollWidth - document.getElementById("sh-b").clientWidth; if (wide > 0) out.push(`SIDEWAYS ${wide}`);
  if (mini) mini.style.display = "";
  scrollTo(0, at); document.getElementById("sh-b").scrollTop = inner;
  return [...new Set(out)];
}
