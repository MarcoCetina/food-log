// Stands in for Claude's page services while testing. Strict about the rules the real ones have.
(() => {
  const KEY = "__mock", docs = new Map(JSON.parse(sessionStorage.getItem(KEY) || "[]")), subs = new Set();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const keep = () => sessionStorage.setItem(KEY, JSON.stringify([...docs]));
  const check = (path, even) => {
    const s = path.split("/");
    if (s.some((x) => !/^[A-Za-z0-9_\-.~:@+]+$/.test(x))) throw new TypeError("bad characters in path " + path);
    if ((s.length % 2 === 0) !== even) throw new TypeError("wrong number of segments: " + path);
    if (!path.startsWith("data/users/u_test")) throw new TypeError("left the private area: " + path);
  };
  const plain = (v, at = "") => { // the real database takes plain JSON only
    if (v === undefined || (typeof v === "number" && !Number.isFinite(v)) || typeof v === "function") throw { code: "transform_error", message: "not JSON at " + at };
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) plain(x, at + "/" + k);
  };
  const freeze = (o) => { if (o && typeof o === "object") { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
  const snap = (path) => ({ id: path.split("/").pop(), exists: docs.has(path), data: () => (docs.has(path) ? freeze(structuredClone(docs.get(path))) : undefined), metadata: { fromCache: false, hasPendingWrites: false } });
  const tell = () => subs.forEach((s) => s());
  const listen = (read, next) => { let last; const s = () => { const now = read(); const key = JSON.stringify(now.docs ? now.docs.map((d) => [d.id, d.data()]) : now.data() ?? null); if (key !== last) { last = key; next(now); } }; subs.add(s); setTimeout(s, window.__slowReads || 60); return () => subs.delete(s); };
  window.__writes = [];
  const doc = (path) => (check(path, true), {
    id: path.split("/").pop(), path,
    async get() { await wait(window.__slowReads || 40); return snap(path); },
    async set(data) { plain(data, path); if (JSON.stringify(data).length > 256 * 1024) throw { code: "invalid_argument" }; if (window.__failWrites) { await wait(30); throw { code: "unavailable" }; } window.__writes.push(path); docs.set(path, structuredClone(data)); keep(); tell(); await wait(80); },
    async delete() { docs.delete(path); keep(); tell(); await wait(60); },
    onSnapshot: (next) => listen(() => snap(path), next),
  });
  const query = (path, f = {}) => {
    const read = () => {
      let list = [...docs.keys()].filter((p) => p.startsWith(path + "/") && !p.slice(path.length + 1).includes("/")).map(snap);
      if (f.where) list = list.filter((d) => (d.data()[f.where[0]] ?? "") > f.where[2]);
      if (f.order) list.sort((a, b) => String(a.data()[f.order]).localeCompare(String(b.data()[f.order])));
      list = list.slice(0, f.limit || 1000);
      return { docs: list, size: list.length, empty: !list.length, metadata: { fromCache: false } };
    };
    return { where: (...w) => query(path, { ...f, where: w }), orderBy: (o) => query(path, { ...f, order: o }), limit: (n) => query(path, { ...f, limit: n }), async get() { await wait(40); return read(); }, onSnapshot: (next) => listen(read, next) };
  };
  const db = { doc, collection: (path) => (check(path, false), { ...query(path), doc: (id) => doc(path + "/" + id) }) };
  const sample = () => {};
  sample.limits = async () => ({ maxPromptBytes: 262144, images: window.__noImages ? undefined : { maxCount: 5, mediaTypes: ["image/jpeg"] }, webSearch: { maxSearches: 3 } });
  window.__asked = [];
  sample.json = (prompt, o = {}) => new Promise((ok, no) => {
    window.__asked.push({ prompt, images: o.images?.length || 0, imageTypes: (o.images || []).map((b) => [b.type, b.size]), webSearch: !!o.webSearch });
    o.signal?.addEventListener("abort", () => { window.__aborted = (window.__aborted || 0) + 1; no({ code: "cancelled" }); });
    setTimeout(() => (window.__error ? no(window.__error) : ok(structuredClone(window.__reply))), window.__slow || 250);
  });
  const user = { id: async () => "u_test", isOwner: async () => true };
  window.__saved = [];
  const downloads = { save: async (f) => { window.__saved.push(f); return { status: "saved" }; } };
  window.claude = { use: async (name) => (await wait(20), { db, user, sample, downloads }[name] ?? null) };
  window.__docs = docs;
})();
