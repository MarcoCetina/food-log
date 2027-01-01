"use strict";
/* store.js: where everything is kept, and the backup that moves it to another phone, computer or app.

   There are two homes with exactly the same functions, so the rest of the app never needs to know which one it has:
     phoneStore()    the normal one: a database (IndexedDB) inside this browser, on this phone. Nothing is sent anywhere.
     claudeStore()   only for the copy that runs inside Claude: a private database on your Claude account.

   What is kept:
     foods/ID      {name, brand, serving, grams, liquid, spoon, kcal ... sodium, barcode, source, shop, start, startIn, used, at, over, gone}
                   Values are for ONE serving. grams is the size of one serving. It means ml when liquid is true or the
                   serving says ml. carbs are as the label prints them, and fibreIn says if the fibre is inside them: see carbsOf() in foods.js. spoon is what one level tablespoon weighs. start is the amount it opens on, in servings; startIn "g" shows it in g or ml. barcode is the last one scanned, only one for each food. shop is where
                   you buy it. used is when you last logged it or put it in a meal, at when it was made (older foods don't have it). over and gone are only for what comes from my-data.js and was changed or deleted here, for foods,
                   folders, meals and notes alike: see withMine() in foods.js
     folders/ID    {name, parent}                                  parent is another folder's ID, or missing at the top
     meals/ID      {name, folder, items: [{food, amount, unit, name, kcal ...}], used}
     days/DATE     {date, water, weight, entries: [{id, slot, amount, unit, at, food, group, groupName, name, kcal ...}]}
                   water is only what was tapped. Water logged as a food is an entry, and waterIn() in foods.js adds it to the day.
                   weight is always in kg, and missing on a day without one
     targets       {kcal, protein, carbs, fat, fibre, sodium, water, pour}  daily targets, any can be missing. pour is one tap of water
     tried         {list: [{id, name, brand, shop, barcode, food, again, why, note, at}]}   products you've tried. again is
                   "no", "maybe" or "yes"; why holds the ids of reasons, with spaces between; food is a food's ID
     slots         {list: [{id, name, gone}]}                      your own eating categories, in order. Nothing saved means
                   SLOTS below. gone marks a removed one, which past days still show
     reasons       {list: [{id, name, gone}]}                      the same for the reasons in Tried. Empty means REASONS in foods.js
     order         {list: [ids]}                                   folders and meals in the order you dragged them to, all in one list. One
                   that isn't in it comes after the others, by name. So dragging never touches a folder or a meal
     view          {folder, swipe, fibre, lb}                      the folder that was open last, which way to swipe a food off, whether fibre is beside the macros, and
                   whether your weight is shown in lb
     backup        {at, since}                                     when a backup was last saved, and when this phone started
     ai            {kind, which, key, model}                       the connected AI, if any (see ai.js). Never goes into a backup

   Diary entries and meal items copy the food's values, so editing a food later never rewrites past days.
   Entries added as one meal share a group, which is how the diary shows them under the meal's name.

   Changing what is kept: add new fields as optional and read old records without them, because phones out there hold
   years of diary. Add the field to FIELDS below as well, or backups will leave it out. */

// The eating categories everyone starts with. An entry keeps the id, so a new name never touches the diary.
const SLOTS = [{ id: "breakfast", name: "Breakfast" }, { id: "lunch", name: "Lunch" }, { id: "dinner", name: "Dinner" }, { id: "snacks", name: "Snacks" }];

// One day as the screens get it, from either home. Nothing saved means an empty day, and weight is only there when there is one
const dayFrom = (d) => ({ entries: d?.entries || [], water: d?.water || 0, ...(d?.weight ? { weight: d.weight } : {}) });

/* ---------- On this phone ---------- */
async function phoneStore() {
  const TABLES = ["foods", "folders", "meals", "days", "one"]; // "one" holds the single records: targets, view, backup, ai
  const db = await new Promise((done, failed) => {
    const open = indexedDB.open("my-food-log", 1); // raise this number when a table is added
    open.onupgradeneeded = () => { for (const t of TABLES) if (!open.result.objectStoreNames.contains(t)) open.result.createObjectStore(t, { keyPath: "id" }); };
    open.onsuccess = () => done(open.result);
    open.onerror = () => failed(open.error);
  });
  db.onversionchange = () => db.close(); // lets a newer version of the app, open in another tab, upgrade the database
  navigator.storage?.persist?.().catch(() => {}); // asks the phone never to clear this to free up space

  // Runs one piece of work on a table and waits until it has been written
  const run = (table, mode, work) => new Promise((done, failed) => {
    const t = db.transaction(table, mode), asked = work(t.objectStore(table));
    t.oncomplete = () => done(asked?.result);
    t.onerror = t.onabort = () => failed(t.error);
  });

  // Screens watch a table and are told when it changes, also from another tab with the app open
  const watchers = new Set(), otherTabs = new BroadcastChannel("my-food-log");
  const tell = (table) => { for (const w of watchers) if (w.table === table) w.look(); };
  otherTabs.onmessage = (e) => tell(e.data);
  const watch = (table, read, next, fail) => {
    const w = { table, look: () => read().then((value) => { if (watchers.has(w)) next(value, true); }, fail) };
    watchers.add(w);
    w.look();
    return () => watchers.delete(w);
  };
  const write = async (table, work) => { await run(table, "readwrite", work); tell(table); otherTabs.postMessage(table); };

  const list = (name) => run(name, "readonly", (t) => t.getAll());
  const one = async (name) => (await run("one", "readonly", (t) => t.get(name)))?.data || {};
  const day = async (date) => dayFrom(await run("days", "readonly", (t) => t.get(date)));
  return {
    list, one, day,
    allDays: () => list("days"),
    watchList: (name, next, fail) => watch(name, () => list(name), next, fail),
    watchDay: (date, next, fail) => watch("days", () => day(date), next, fail),
    watchOne: (name, next, fail) => watch("one", () => one(name), next, fail),
    put: (name, id, data) => write(name, (t) => { t.put({ ...data, id }); }),
    putMany: (name, docs) => write(name, (t) => { for (const d of docs) t.put(d); }),
    remove: (name, id) => write(name, (t) => { t.delete(id); }),
    putOne: (name, data) => write("one", (t) => { t.put({ id: name, data }); }),
  };
}

// Saves a file to the phone's Downloads
const phoneFiles = {
  async save({ filename, data, type = "text/csv" }) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
};

/* ---------- Inside Claude ---------- */
// Follows your Claude account across devices. Nobody else can open data/users/<your id>.
function claudeStore(db, uid) {
  const root = `data/users/${uid}`;
  const table = (name) => db.collection(`${root}/lists/${name}`);
  const docs = (s) => s.docs.map((d) => ({ ...d.data(), id: d.id }));
  return {
    list: async (name) => docs(await table(name).get()),
    one: async (name) => (await db.doc(`${root}/${name}`).get()).data() || {},
    day: async (date) => dayFrom((await table("days").doc(date).get()).data()),
    async allDays() {
      const all = [];
      for (let after = ""; ;) { // this database hands out at most 1,000 days at a time
        const page = docs(await table("days").where("date", ">", after).orderBy("date").limit(1000).get());
        all.push(...page);
        if (page.length < 1000) return all;
        after = page.at(-1).date;
      }
    },
    watchList: (name, next, fail) => table(name).onSnapshot((s) => next(docs(s), !s.metadata.fromCache), fail),
    watchDay: (date, next, fail) => table("days").doc(date).onSnapshot((s) => next(dayFrom(s.data()), !s.metadata.fromCache), fail),
    watchOne: (name, next, fail) => db.doc(`${root}/${name}`).onSnapshot((s) => next(s.data() || {}, !s.metadata.fromCache), fail),
    put: (name, id, data) => table(name).doc(id).set(data),
    async putMany(name, list) { // a few at a time, so a big backup doesn't hit the limit on writes
      for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map(({ id, ...data }) => table(name).doc(id).set(data)));
    },
    remove: (name, id) => table(name).doc(id).delete(),
    putOne: (name, data) => db.doc(`${root}/${name}`).set(data),
  };
}

/* ---------- Backup ----------
   One ordinary JSON file that holds the whole log, so any app, spreadsheet or AI can read it:
     {app: "my-food-log", version: 1, saved, targets, foods: [...], folders: [...], meals: [...], days: [...], tried: [...], slots: [...], reasons: [...], order: [...]}
   Raise version only if an older app could no longer read the file properly. */
const BACKUP = { app: "my-food-log", version: 1 };

// The fields each record may hold, and their type. Anything else in a file is left out, so a damaged or
// tampered backup can't put surprises in the database.
const FOOD_FIELDS = { name: "string", brand: "string", serving: "string", grams: "number", liquid: "boolean", spoon: "number", ...Object.fromEntries(NUTRIENTS.map((k) => [k, "number"])), fibreIn: "boolean" };
const FIELDS = {
  targets: { kcal: "number", protein: "number", carbs: "number", fat: "number", fibre: "number", sodium: "number", water: "number", pour: "number", over: "string" },
  foods: { id: "string", ...FOOD_FIELDS, barcode: "string", source: "string", shop: "string", start: "number", startIn: "string", used: "number", at: "string", over: "string", gone: "boolean" },
  tried: { id: "string", name: "string", brand: "string", shop: "string", barcode: "string", food: "string", again: "string", why: "string", note: "string", at: "string", over: "string", gone: "boolean" },
  slots: { id: "string", name: "string", gone: "boolean" },
  reasons: { id: "string", name: "string", gone: "boolean" },
  folders: { id: "string", name: "string", parent: "string", over: "string", gone: "boolean" },
  meals: { id: "string", name: "string", folder: "string", used: "number", over: "string", gone: "boolean" },
  items: { food: "string", amount: "number", unit: "string", ...FOOD_FIELDS },
  days: { date: "string", water: "number", weight: "number" }, // and its entries
  entries: { id: "string", slot: "string", at: "string", food: "string", group: "string", groupName: "string", amount: "number", unit: "string", ...FOOD_FIELDS },
};
const only = (o, kind) => Object.fromEntries(Object.entries(FIELDS[kind]).filter(([k, type]) => typeof o?.[k] === type && (type !== "number" || Number.isFinite(o[k]))).map(([k]) => [k, o[k]]));
const goodId = (id) => typeof id === "string" && /^[\w.~:@+-]{1,100}$/.test(id);

// shown: also what comes from my-data.js, so the file is complete anywhere, even in a copy of the app without that data
async function makeBackup(store, shown = false) {
  const [targets, foods, folders, meals, days, tried, slots, reasons, saved] = await Promise.all([store.one("targets"), store.list("foods"), store.list("folders"), store.list("meals"), store.allDays(), store.one("tried"), store.one("slots"), store.one("reasons"), store.one("order")]), order = ownOrder(saved);
  if (!shown) return tidyBackup({ targets, foods, folders, meals, days, tried: tried.list || [], slots: slots.list || [], reasons: reasons.list || [], order });
  const all = (kind, list) => withMine(kind, list, { gone: true });
  return tidyBackup({ targets: ownTargets(targets), foods: all("foods", foods), folders: all("folders", folders), meals: all("meals", meals), days,
    tried: all("tried", tried.list || []), slots: ownNames(slots, SLOTS, MINE.slots), reasons: ownNames(reasons, REASONS, MINE.reasons), order });
}
function tidyBackup({ saved, targets, foods, folders, meals, days, tried, slots, reasons, order }) {
  const records = (list, kind) => (Array.isArray(list) ? list : []).map((o) => ({ from: o, o: only(o, kind) }));
  const kept = (list, kind) => records(list, kind).filter(({ o }) => goodId(o.id) && o.name);
  const eaten = (list, kind) => records(list, kind).map(({ o }) => o).filter((o) => o.name && o.amount > 0).map((o) => ({ ...o, unit: /^(g|tsp|tbsp)$/.test(o.unit) ? o.unit : "serving" }));
  const categories = kept(slots, "slots").map(({ o }) => o), known = new Set([...SLOTS, ...MINE.slots, ...categories].map((s) => s.id));
  return {
    ...BACKUP, saved: typeof saved === "string" ? saved : new Date().toISOString(),
    targets: only(targets, "targets"),
    foods: kept(foods, "foods").map(({ o }) => o),
    folders: kept(folders, "folders").map(({ o }) => o),
    meals: kept(meals, "meals").map(({ from, o }) => ({ ...o, items: eaten(from.items, "items") })),
    days: (Array.isArray(days) ? days : []).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d?.date)).sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({
      date: d.date, water: d.water > 0 ? Number(d.water) : 0, ...(only(d, "days").weight > 0 ? { weight: d.weight } : {}),
      entries: eaten(d.entries, "entries").filter((e) => goodId(e.id)).map((e) => ({ ...e, slot: known.has(e.slot) ? e.slot : "snacks" })),
    })),
    // a backup from before these lists existed says nothing about them, so restoring one leaves yours alone
    ...(Array.isArray(slots) ? { slots: categories } : {}),
    ...(Array.isArray(reasons) ? { reasons: kept(reasons, "reasons").map(({ o }) => o) } : {}),
    ...(Array.isArray(order) ? { order: [...new Set(order.filter(goodId))] } : {}),
    ...(Array.isArray(tried) ? { tried: kept(tried, "tried").map(({ o }) => ({ ...o, again: /^(no|yes)$/.test(o.again) ? o.again : "maybe" })) } : {}),
  };
}

// The text of a backup file -> {data}, or {error} saying why it can't be used: "damaged", "other" (not from this app) or "newer"
function readBackup(text) {
  let raw;
  try { raw = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch { return { error: "damaged" }; }
  if (raw?.app !== BACKUP.app) return { error: "other" };
  return raw.version <= BACKUP.version ? { data: tidyBackup(raw) } : { error: "newer" };
}

/* Puts a backup into the store and says how many foods, meals and days it brought in.
   replace false: fills in what's missing and never changes what's already here.
   replace true: makes this phone match the backup exactly. Old records go last, so stopping half way loses nothing. */
async function restoreBackup(store, data, replace) {
  const now = await makeBackup(store), has = (list, key) => new Set(list.map(key)), id = (o) => o.id;
  const brought = {}, foodHere = (o) => now.foods.some((f) => sameFood(f, o));
  for (const name of ["folders", "foods", "meals"]) {
    const here = has(now[name], id);
    const list = replace ? data[name] : data[name].filter((o) => !here.has(o.id) && !(name === "foods" && foodHere(o)));
    await store.putMany(name, list);
    brought[name] = list.length;
  }
  if (data.order) await store.putOne("order", { list: replace ? data.order : [...now.order, ...data.order.filter((x) => !now.order.includes(x))], ...overMine("order") });
  // eating categories and reasons come before the days and notes that use them. One with the same name as yours becomes yours
  const become = {};
  for (const name of ["slots", "reasons"]) {
    if (!data[name]) continue;
    const mine = now[name], list = replace || !mine.length ? data[name] : [...mine];
    if (!replace && mine.length) for (const s of data[name].filter((o) => !mine.some((m) => m.id === o.id))) {
      const same = mine.find((m) => fold(m.name) === fold(s.name));
      if (same) become[s.id] = same.id; else list.push(s);
    }
    if (replace || list.length) await store.putOne(name, { list, ...overMine(name) });
  }
  const daysHere = new Map(now.days.map((d) => [d.date, d])), days = [];
  for (const day of data.days) {
    const d = { ...day, entries: day.entries.map((e) => (become[e.slot] ? { ...e, slot: become[e.slot] } : e)) };
    const old = replace ? null : daysHere.get(d.date);
    if (!old) { days.push({ id: d.date, ...d }); continue; }
    const mine = has(old.entries, id), missing = d.entries.filter((e) => !mine.has(e.id)), weight = old.weight || d.weight;
    if (missing.length || (!old.water && d.water) || (!old.weight && weight)) days.push({ id: d.date, date: d.date, water: old.water || d.water, ...(weight ? { weight } : {}), entries: [...old.entries, ...missing] });
  }
  await store.putMany("days", days);
  brought.days = days.length;
  if (data.tried) {
    const list = replace ? data.tried : data.tried.filter((t) => !now.tried.some((o) => o.id === t.id) && !triedOf(now.tried, { ...t, id: t.food }))
      .map((t) => (t.why ? { ...t, why: t.why.split(" ").map((id) => become[id] || id).join(" ") } : t));
    if (replace || list.length) await store.putOne("tried", { list: replace ? list : [...now.tried, ...list] });
    brought.tried = list.length;
  }
  if (replace || !Object.keys(now.targets).length) await store.putOne("targets", data.targets);
  if (replace) {
    for (const name of ["folders", "foods", "meals"]) { const wanted = has(data[name], id); for (const o of now[name]) if (!wanted.has(o.id)) await store.remove(name, o.id); }
    const wanted = has(data.days, (d) => d.date);
    for (const d of now.days) if (!wanted.has(d.date)) await store.remove("days", d.date);
  }
  return brought;
}
