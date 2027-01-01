"use strict";
/* app.js: the screens of the food log.
     foods.js    reads and adds up food data (no screen code)
     basics.js   everyday starter foods from USDA
     my-data.js  the owner's own foods, meals, notes and targets
     share.js    a food or a meal as a short code or a link
     store.js    where everything is kept, what each record holds, and backups
     online.js   barcodes and Open Food Facts
     ai.js       the optional AI helper

   Two jobs that are kept apart, on screen and here:
     log       records that you ate something, on a day. Starts from the Diary: openList() then openAmount()
     create    makes a food for your list and records nothing. Starts from Create food: openNew() then openForm()

   Words used in this file: a "slot" is an eating category: Breakfast, Lunch, or one of your own. A "meal" is a saved set of foods with your own name.

   Where to make common changes:
     the amount a food opens on       startOf()
     the eating categories            SLOTS in store.js, S.slots and slotNow()
     where logging a food opens       openList()
     what the AI is asked to return   SHAPE and RULES
     whether AI buttons show          S.ai, which is null until one is connected. Check it before drawing any AI button
     what a button does               data-do="x" in the HTML runs act.x() */
{
// true for the normal app, which keeps everything on this phone. false for the copy that runs inside Claude, which has
// Claude's private database and Claude itself built in, but no camera and no access to other websites.
const ON_PHONE = !window.claude?.use;
const HERE = /Android|iPhone/i.test(navigator.userAgent) ? "phone" : "device"; // it runs on a computer or tablet too
// Safari clears what a website keeps once it goes unused for a week, unless it was opened from the home screen, which has a diary of its own
const IN_SAFARI = ON_PHONE && /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;

const MACROS = [["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"]];
const WITH_FIBRE_TOO = [...MACROS, ["fibre", "Fibre"]]; // fibre isn't a macro, but it can stand beside them at the top of the Diary, and has its own list of foods
const TARGETS = [["kcal", "Calories"], ["protein", "Protein, g"], ["carbs", "Carbs, g"], ["fat", "Fat, g"], ["fibre", "Fibre, g"], ["sodium", "Sodium, mg"], ["water", "Water, ml"], ["pour", "One tap of water, ml"]];

// Always 1, unless you typed your own number in the food's details.
// It never learns from last time: having two of something once must not change the next time.
// It's kept in servings, so it stays right whatever it's shown in; startIn "g" says to open in grams or ml instead.
const startOf = (food) => (food.grams && (isWeighed(food) || food.startIn === "g") ? { amount: (food.start || 1) * food.grams, unit: "g" } : { amount: food.start || 1, unit: "serving" });

// The slot a new entry goes to when you haven't picked one
const slotNow = (h = new Date().getHours()) => {
  const id = h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 17 || h >= 22 ? "snacks" : "dinner", live = liveSlots();
  return (live.find((s) => s.id === id) || live.at(h < 15 ? 0 : -1)).id; // when you've removed that one: the first, or later in the day the last
};

/* ---------- What the AI is asked for: the same answer whether the connected AI reads it or you paste it in ---------- */
const SHAPE = '{"foods":[{"name":"Wholemeal toast","brand":"Bakery name or null","serving":"1 slice","grams":40,"liquid":false,"tablespoon":null,"kcal":95,"protein":3.4,"carbs":17.1,"fat":0.9,"fibre":2.4,"fibre_in_carbs":null,"sugar":1.1,"satfat":0.2,"sodium":180,"barcode":null,"estimated":false}]}';
const RULES = `Rules:
- Every value is for ONE serving. Use the label's per-serving column. If it only has per 100 g or 100 ml, use "100 g" or "100 ml" as the serving.
- serving is the label's own words, such as "2 biscuits". grams is what that serving weighs (or its ml), or null.
- liquid is true for drinks, milk, oil and anything else measured in ml, and grams then holds ml.
- tablespoon is the grams in one level tablespoon, for anything you would spoon: spreads, sauces, powders, seeds, yoghurt. Use a typical weight if it isn't shown, and null for other foods.
- Write teaspoon and tablespoon in full, never tsp or tbsp.
- If only kJ is shown, divide by 4.184 to get kcal. sodium is in mg; 1 g of salt is 394 mg of sodium.
- Write carbs and fibre exactly as the label prints them. fibre_in_carbs is true when the label counts the fibre in its carbohydrate figure, as in America, Canada and Japan (炭水化物). It is false when it doesn't, as in New Zealand, Australia, the UK, Europe and Mexico, or for 糖質 and net carbs. A label that shows kJ is nearly always one of those. It is null if you can't tell.
- Use null for anything that isn't shown. Never guess a number on a label.
- If there is no label, only food on a plate, estimate the portion you can see and set estimated to true.
- A screenshot from another food app can hold several foods. List each one, with the amount shown as its serving.
- Several photos of one product make one food.
- If the name isn't in English, translate it and put the original in brackets.`;
const ASK_PHOTO = `You fill in a personal food log. Read the nutrition in the attached image or images. Labels can be in any language.\nReply with only JSON in exactly this shape:\n${SHAPE}\n\n${RULES}`;
const ASK_ELSEWHERE = `Read the nutrition in the photo I've attached. Reply with one code block that holds only JSON in exactly this shape:\n${SHAPE}\n\n${RULES}`;
const askFind = (name) => `Find the nutrition for this food: ${JSON.stringify(name)}\nFor a branded or restaurant item, look for the maker's own figures. Otherwise use typical values for one normal serving and set estimated to true.\nReply with only JSON holding one food in this shape, plus "source": the address of the page you used, or null.\n${SHAPE}\n\n${RULES}`;
const askSpoonSize = (name) => `How much does one level tablespoon (15 ml) of this food weigh? ${JSON.stringify(name)}\nUse the maker's own figure if there is one, otherwise a standard kitchen weight.\nReply with only JSON in this shape: {"grams":14,"source":null}\ngrams is null if this food can't be measured with a spoon. source is the address of the page the figure came from, or null for a typical value.`;
const askText = (text) => `This was pasted into a personal food log:\n${JSON.stringify(text.slice(0, 8000))}\nTurn it into foods. Where it gives no figures, use typical values and set estimated to true.\nReply with only JSON in exactly this shape:\n${SHAPE}\n\n${RULES}`;

// What to say when the AI can't help. {ai} and {company} become the connected AI's names.
const AI_ERRORS = {
  offline: "You're offline, so {ai} can't be reached. Everything else still works.",
  busy: "{ai} is busy just now. Try again in a minute.",
  rate_limited: "You've reached your {ai} limit for now. Try again later.",
  no_credit: "Your credit with {company} has run out. Top it up there, then try again.",
  bad_key: "{company} no longer accepts your key. Connect {ai} again in Settings.",
  image_rejected: "That type of image can't be read. Use the camera, or take a screenshot of it.",
  refused: "{ai} couldn't help with that one. Try a photo of just the label.",
  not_granted: "{ai} needs your OK before it can read things here. Close and reopen this page to be asked again.",
  session_expired: "You've been signed out of Claude. Sign in, then try again.",
};
const aiError = (e, other) => (AI_ERRORS[e?.code] || other).replaceAll("{ai}", S.ai?.name || "the AI").replaceAll("{company}", S.ai?.company || "the AI company");
const AI_NOTHING = "There were no nutrition values to read. Try a closer, sharper photo of the label.";
const CONNECT_ERRORS = {
  bad_key: "That key wasn't accepted. Copy the whole key again and paste it here.",
  no_credit: "The key works, but the account has no credit yet. Add some there, then connect again.",
  offline: "You're offline, or that site can't be reached. Try again when you're connected.",
  login_failed: "The login didn't finish. Try it once more.",
};
const RESTORE_ERRORS = {
  damaged: "That isn't a complete backup. Choose the file again, or copy all of its text.",
  other: "That isn't a backup from this food log.",
  newer: "That backup is from a newer version of this app. Close the app and open it again to update it, then try once more.",
};
const SAVE_ERRORS = {
  quota_exceeded: "Your food log is full, so that didn't save. Delete some old foods and try again.",
  QuotaExceededError: "Your phone is out of space, so that didn't save. Free some up and try again.",
};
const SAVE_FAILED = ON_PHONE ? "That didn't save. Try again." : "That didn't save. Check your connection and try again.";

/* ---------- Small helpers ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // everything saved or read is shown as text, never as HTML
const newId = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const liveSlots = () => S.slots.filter((s) => !s.gone);
const slotOf = (e) => (S.slots.some((s) => s.id === e.slot) ? e.slot : liveSlots().at(-1).id); // nothing you ate is ever left out
const slotName = (id) => S.slots.find((s) => s.id === slotOf({ slot: id })).name;
const plural = (n, word) => `${show(n)} ${word}${n === 1 ? "" : "s"}`;
const byName = (a, b) => a.name.localeCompare(b.name);
const byUsed = (list) => [...list].sort((a, b) => (b.used || 0) - (a.used || 0) || byName(a, b));
// The last one made comes first. One from my-data.js without a date counts by its place in that file, where new ones go at the end
function byNewest(list) {
  const place = new Map(MINE.foods.map((f, i) => [f.id, i + 1])), at = (f) => place.get(f.id) || 0;
  return [...list].sort((a, b) => (b.at || "").localeCompare(a.at || "") || at(b) - at(a) || byName(a, b));
}

// Days are "2026-12-29" in the phone's own time zone
const dayKey = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const toDate = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
const shiftDay = (key, by) => { const d = toDate(key); d.setDate(d.getDate() + by); return dayKey(d); };

// "2 tablespoons (32 g)". Never shortened, because the short forms are easy to mix up.
const spoonText = (f, unit, n) => `${showAmount(n)} ${unit === "tsp" ? "teaspoon" : "tablespoon"}${n > 1 ? "s" : ""} (${showAmount(round(n * unitSize(f, unit), 1))} ${weightUnit(f)})`;
const amountText = (e) => (/^t/.test(e.unit) ? spoonText(e, e.unit, e.amount) : e.unit === "g" ? `${showAmount(e.amount)} ${weightUnit(e)}` : isWeighed(e) ? `${showAmount(e.amount * e.grams)} ${weightUnit(e)}` : servingTimes(e, e.amount));
// The small line under a food you ate, or that's in a meal: "Acme · 5 g". Two brands of the same thing can have different measures
const brandAnd = (e, amount = amountText(e)) => (e.brand ? `${esc(e.brand)} · <span class="much">${esc(amount)}</span>` : esc(amount)); // after a long brand the amount goes to the next line in one piece
const macroText = (t) => MACROS.filter(([k]) => t[k] != null).map(([k, name]) => `${name} ${show(t[k])} g`).join(", "); // said in full to someone who listens to the screen
// "P 21g C 10g F 53g" with bold letters, small under the calories of a food or a meal, and under a category. Nothing for water or a capsule, where all are 0,
// and an unknown one is left out. The top of the diary has the full words
const macroShort = (t) => (MACROS.some(([k]) => round(t[k] || 0, 1) > 0) ? `<small class="pcf" role="img" aria-label="${macroText(t)}">${MACROS.filter(([k]) => t[k] != null).map(([k, name]) => `<i>${name[0]}</i> ${show(t[k])}g`).join(" ")}</small>` : "");
// What an entry comes to, where an unknown value stays unknown instead of 0
const sumOf = (e) => { const t = total([e]); for (const [k] of WITH_FIBRE_TOO) if (e[k] == null) t[k] = null; return t; };
// The macros of a food or a meal, with the fibre when it's beside them in the Diary too. Fibre that none of the labels say is a dash, and not 0
const macroCells = (items) => {
  const t = total(items), unknown = (k) => k === "fibre" && items.every((e) => e.fibre == null);
  return (fibreOnTop() ? WITH_FIBRE_TOO : MACROS).map(([k, name]) => `<div><dt>${name}</dt><dd>${unknown(k) ? "–" : `${show(t[k])} g`}</dd></div>`).join("");
};

const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  order: svg('<path d="M8 20V4M4.5 7.5L8 4l3.5 3.5M16 4v16M12.5 16.5L16 20l3.5-3.5"/>'), grip: svg('<path d="M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01"/>'), cross: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'), minus: svg('<path d="M5 12h14"/>'),
  left: svg('<path d="M14.5 5l-7 7 7 7"/>'), right: svg('<path d="M9.5 5l7 7-7 7"/>'), down: svg('<path d="M5 9l7 7 7-7"/>'),
  camera: svg('<path d="M4 8h3.5l1.5-3h6l1.5 3H20v11H4z"/><circle cx="12" cy="13" r="3.4"/>'),
  paste: svg('<path d="M8 5H5v16h14V5h-3"/><path d="M8 3h8v4H8zM9 12h6M9 16h4"/>'),
  pencil: svg('<path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19z"/>'),
  scan: svg('<path d="M3 8V5h3M18 5h3v3M21 16v3h-3M6 19H3v-3M7.5 8.5v7M10.5 8.5v7M13.5 8.5v7M16.5 8.5v7"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  folder: svg('<path d="M3 6h6l2 2.5h10V19H3z"/>'),
  drop: svg('<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>'),
  scale: svg('<path d="M6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11A2.5 2.5 0 0 1 6.5 4z"/><path d="M8 10.5a4.6 4.6 0 0 1 8 0zM12 10.2l1-2"/>'),
  bin: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'),
};

/* ---------- What the page knows right now ---------- */
const S = {
  tab: "diary", date: dayKey(), today: dayKey(),
  foods: null, meals: [], folders: [], tried: [], slots: SLOTS, reasons: REASONS, day: null, targets: {}, // foods and day are null until the first answer arrives
  pour: "",               // your own amount of water for one tap. Empty means the one from Settings, and it's empty again next time you open the app
  own: 0,                 // how many foods are saved here, without counting the ones that came with the app
  mealsKept: [],          // the meals as they were saved. S.meals has the same ones with today's numbers
  sort: "used",           // the order of your foods: "used", "new" or "name" (see SORTS). Back to the last used next time you open the app
  sortTried: "new",       // the same for Tried, which has no "used"
  sortMacro: "most",      // the same for the foods behind the day's protein, carbs or fat: "most", "used" or "name"
  macro: "protein",       // which of the three that screen shows
  kind: "food",           // "meal" or "food": which list the search screen shows
  fibre: null,            // true or false: fibre beside the macros at the top of the Diary. Until you choose, it's there when it has a target: see fibreOnTop()
  lb: false,              // true: your weight is shown, and typed, in lb. It's kept in kg either way
  swipe: "left",          // which way to swipe a food in the diary or in a meal to remove it: "left", "right", "both" or "off"
  folder: "",             // the folder open in the meals list. Saved, so logging a food opens where you left off
  order: [],              // the ids of folders and meals in the order you dragged them to: see inOrder()
  picked: null,           // while choosing foods in the diary, to save as a meal or remove: the ids of the ones ticked. A meal is ticked when all its foods are.
                          // In the Foods tab: the folders and meals ticked, to remove
  peeked: new Set(),      // meals that opened because you ticked them, so you can untick some of their foods. They close again when you stop choosing
  opened: new Set(),      // meals opened up in the diary to show their foods
  lit: "",                // the food or meal in the diary you tapped once: highlighted, to read its numbers. A meal opens with the same tap, a food with a second one
  sure: false,            // true once the list of foods is confirmed, so "nothing saved yet" is never shown by mistake
  late: false, broken: "",
  store: null, files: null,
  ai: null,               // the connected AI (see ai.js), or null. Everything works without one
  backup: {},             // when the last backup was saved. Only used on the phone
  install: null,          // the browser's offer to put the app on the home screen
};
let limit = 60; // rows shown in a list before "Show more"
const STARTERS = [WATER, ...BASICS.map(basicFood)];
// Starter foods gained ml and spoon weights later. A saved copy whose numbers you haven't changed gets the new version.
const OLD_SERVINGS = ["100 g", "1 cup", "2 tablespoons", "1 tablespoon (15 ml)"];
function refresh(f) {
  const now = STARTERS.find((s) => s.id === f.id), per = (x, k) => ((x[k] || 0) / x.grams) * 100;
  const like = (x) => ["kcal", "protein", "carbs", "fat"].every((k) => Math.abs(per(f, k) - per(x, k)) <= 1 + per(x, k) * 0.12);
  const same = now && f.grams && f.name === now.name && [...OLD_SERVINGS, now.serving].includes(f.serving) && (like(now) || like({ ...now, carbs: now.carbs + (now.fibre || 0) })); // an older copy still has the fibre in its carbs
  if (!same) return { ...f, serving: spellSpoons(f.serving) };
  return { ...f, ...pick(now, VALUES), start: f.serving === now.serving ? f.start : null };
}
const findFood = (id) => S.foods?.find((f) => f.id === id) || STARTERS.find((f) => f.id === id);

/* flow: what the open sheet is working on. null when no sheet is open.
     from    "diary" adding to a day, "meal" adding foods to a meal being made, "foods" tidying the Foods tab
     slot    where diary entries go
     chosen  true when you came from that category's own plus, so the list doesn't ask for it again
     draft   the meal being made or edited: {id, name, folder, items}
     picked  what's ticked while choosing several: foods in that meal, to remove, or the ids of foods in the list, to add to it
     code    a scanned barcode nobody knows yet, so the food you save next remembers it
     got     scanning from a Barcode box: what to do with the number. Every way out of that screen goes back to the form
     ask     the question which of your foods a barcode belongs to: see openMatch()
     origin  "diary" if the meal was started while adding to the diary, so saving it goes back there */
let flow = null;
let goBack = null; // what the sheet's Back button does
// Every screen in the sheet starts here: it keeps what the task is and drops the last screen's leftovers
function screen(extra) {
  flow?.stop?.();
  if ($("m-name") && flow?.draft) flow.draft.at = $("sh-b").scrollTop; // your place in the meal, to come back to
  const { from = /foods|tried/.test(S.tab) ? S.tab : "diary", slot = slotNow(), chosen, draft, was, origin, q, code = "" } = flow || {};
  flow = { from, slot, chosen, draft, was, origin, code, q: $("add-q")?.value ?? q ?? "", ...extra };
}

/* ---------- Folders ---------- */
const folderById = (id) => S.folders.find((f) => f.id === id);
// From the top folder down to this one. The limit of 10 stops a damaged link from looping for ever.
function pathTo(id) {
  const path = [];
  for (let f = folderById(id); f && path.length < 10; f = folderById(f.parent)) path.unshift(f);
  return path;
}
const pathName = (id) => pathTo(id).map((f) => f.name).join(" › ");
const isInside = (id, folder) => pathTo(id).some((f) => f.id === folder);
const folderOf = (item, key) => (folderById(item[key]) ? item[key] : ""); // a missing folder counts as the top level
const folderOptions = (now, not) => S.folders.filter((f) => !not || !isInside(f.id, not)).map((f) => [f.id, pathName(f.id)]).sort((a, b) => a[1].localeCompare(b[1]))
  .map(([id, name]) => `<option value="${esc(id)}"${id === now ? " selected" : ""}>${esc(name)}</option>`).join("");
// In the order you dragged them to. One that you never dragged comes after the others, by name
function inOrder(list) {
  const at = new Map(S.order.map((id, i) => [id, i])), place = (o) => at.get(o.id) ?? at.size;
  return [...list].sort((a, b) => place(a) - place(b) || byName(a, b));
}
const foldersIn = (id) => inOrder(S.folders.filter((f) => folderOf(f, "parent") === id)), mealsIn = (id) => inOrder(S.meals.filter((m) => folderOf(m, "folder") === id));
let ordering = 0; // orders still being saved. What the database says meanwhile is older than what's on the screen
async function putOrder(list) {
  S.order = list;
  draw();
  ordering++;
  await save(() => S.store.putOne("order", { list, ...overMine("order") }));
  ordering--;
}
// One that goes to another folder leaves its place, so it comes last there
const leavePlace = (ids) => { if (S.order.some((id) => ids.includes(id))) putOrder(S.order.filter((id) => !ids.includes(id))); };
/* Takes away folders that sit side by side. What was inside moves up one level first, so nothing is lost if this stops half way.
   Gives back what Undo does, or null when it couldn't be saved */
async function takeFolders(list) {
  const ids = list.map((f) => f.id), up = folderOf(list[0], "parent"), folders = S.folders.filter((f) => ids.includes(f.parent)), meals = S.mealsKept.filter((m) => ids.includes(m.folder)), before = S.order;
  const put = (f) => S.store.put("folders", f.id, pick(f, ["id", "name", "parent", "over"])), putMeal = (m) => S.store.put("meals", m.id, mealDoc(m));
  const ok = await save(async () => {
    for (const f of folders) await put(changed("folders", { ...f, parent: up }));
    for (const m of meals) await putMeal(changed("meals", { ...m, folder: up }));
    for (const f of list) await discard("folders", { id: f.id, name: f.name });
  });
  if (!ok) return null;
  leavePlace([...folders, ...meals].map((o) => o.id));
  return async () => { if (await save(async () => { for (const f of [...list, ...folders]) await put(f); for (const m of meals) await putMeal(m); })) putOrder(before); };
}
const mealsInside = (list) => S.meals.some((m) => list.some((f) => isInside(m.folder, f.id)));
const theirMeals = (list) => (mealsInside(list) ? `. ${list.length === 1 ? "Its" : "Their"} meals are still here.` : "");
// "Keto", "3 folders" or "2 meals and 1 folder"
const named = (folders, meals) => (folders.length + meals.length === 1 ? [...folders, ...meals][0].name : [[meals, "meal"], [folders, "folder"]].filter(([list]) => list.length).map(([list, word]) => plural(list.length, word)).join(" and "));
let placed = false; // true once the remembered folder has arrived, or another one has been opened
function openFolder(id) {
  placed = true;
  S.folder = folderById(id) ? id : "";
  saveView();
}
const saveView = () => S.store.putOne("view", { folder: S.folder, swipe: S.swipe, ...(S.fibre == null ? {} : { fibre: S.fibre }), ...(S.lb ? { lb: true } : {}) }).catch(() => {}); // only a convenience, so a failure isn't worth a message

/* ---------- Saving ---------- */

// Every save goes through here, so a failure is never silent
async function save(job) {
  try { await job(); return true; } catch (e) {
    toast(SAVE_ERRORS[e?.code] || SAVE_ERRORS[e?.name] || SAVE_FAILED);
    return false;
  }
}

/* Changes one day: change(day) edits {entries, water, weight} in place. Changes to a day wait their turn, and each one starts
   from the latest saved copy, so two quick taps can't overwrite each other. */
const queue = {};
function changeDay(date, change) {
  queue[date] = (queue[date] || Promise.resolve()).then(() => save(async () => {
    const ready = S.day?.date === date && S.day.sure;
    const day = structuredClone(ready ? dayFrom(S.day) : await S.store.day(date));
    change(day);
    await S.store.put("days", date, { date, ...day });
    if (S.day?.date === date) S.day = { date, ...day, sure: S.day.sure }; // the next one waiting starts from this, even before the store has told the screen. An Undo straight after a removal would bring back the day from before both
  }));
  return queue[date];
}

const foodDoc = (f) => pick(f, [...VALUES, "barcode", "source", "shop", "start", "startIn", "used", "at", "over"]);
const mealDoc = (m) => ({ ...pick(m, ["name", "folder", "used", "over"]), items: m.items });
const itemOf = (food, amount, unit) => ({ ...(food.id ? { food: food.id } : {}), amount, unit, ...pick(food, VALUES) });

// Something from my-data.js that you change in the app remembers which version of it you changed, and one you delete is marked instead
const fromFile = (kind, id) => MINE[kind].find((o) => o.id === id);
const changed = (kind, doc) => { const mine = fromFile(kind, doc.id); return mine ? { ...doc, over: stamp(kind, mine) } : doc; };
const discard = (kind, doc) => (fromFile(kind, doc.id) ? S.store.put(kind, doc.id, { ...doc, gone: true }) : S.store.remove(kind, doc.id));
// Scans and online results must never take the normal shortcut of updating a matching food.
const wouldReplace = (food) => S.foods.some((f) => sameFood(f, food));
const ALREADY_SAVED = "You already have this food. Give it a different name to save it separately.";
// Saves a food. The same name, brand and serving updates the one you have instead of making a copy.
async function keepFood(food, id) {
  const old = (S.foods || []).find((f) => (id ? f.id === id : sameFood(f, food)));
  const saved = { ...old, ...food, id: id || old?.id || newId() };
  if (!id && !food.barcode) saved.barcode = old?.barcode; // reading the same food again doesn't forget its barcode or its shop
  if (!id && !food.shop) saved.shop = old?.shop;
  if (!old) saved.at = new Date().toISOString();
  return (await save(() => S.store.put("foods", saved.id, changed("foods", { ...foodDoc(saved), id: saved.id })))) && saved;
}

function addEntries(entries, slot) {
  const date = S.date, at = new Date().toISOString();
  const added = entries.map((e) => ({ id: newId(), slot, at, ...e })), ids = new Set(added.map((e) => e.id));
  changeDay(date, (day) => day.entries.push(...added));
  toast(`Logged to ${slotName(slot)}`, "Undo", () => changeDay(date, (day) => { day.entries = day.entries.filter((e) => !ids.has(e.id)); }));
}
function logFood(food, amount, unit, slot) {
  const item = itemOf(food, amount, unit);
  addEntries([item], slot);
  // moves it to the top of your foods. A starter food is copied into them the first time you eat it.
  save(() => S.store.put("foods", food.id, foodDoc({ ...food, used: Date.now(), ...(food.basic ? { at: new Date().toISOString() } : {}) })));
}
/* Gives a barcode to one of your foods, and changes nothing else. Saved like logFood() does, not with keepFood(): the food isn't marked as edited, so its line in my-data.js
   still decides its numbers. Only a line with a barcode of its own has to be told that this one is newer. An everyday food is copied into yours, as when you log it.
   Gives back {food, undo}, or null when it couldn't be saved. Go on with that food: logging the one from before would save it without its barcode */
async function linkCode({ basic, ...food }, code) {
  const now = { ...food, barcode: code, ...(basic ? { at: new Date().toISOString() } : {}) }, linked = fromFile("foods", food.id)?.barcode ? changed("foods", now) : now;
  let before;
  const ok = await save(async () => { before = (await S.store.list("foods")).find((f) => f.id === food.id); await S.store.put("foods", food.id, foodDoc(linked)); });
  if (!ok) return null;
  S.foods = [...S.foods.filter((f) => f.id !== food.id), linked]; // it may not have come back from the database yet
  return { food: linked, undo: () => save(() => (before ? S.store.put("foods", food.id, before) : S.store.remove("foods", food.id))) };
}
const timesMeal = (meal, times) => meal.items.map((i) => ({ ...i, amount: scaledBy(i.amount, times) }));
function logMeal(meal, times, slot) {
  const group = newId(), groupName = meal.name + (times === 1 ? "" : ` × ${showAmount(times)}`);
  addEntries(timesMeal(meal, times).map((i) => ({ ...i, group, groupName })), slot);
  save(() => S.store.put("meals", meal.id, mealDoc({ ...meal, used: Date.now() })));
}

/* ---------- Drawing ---------- */

// Redraws only when something changed, and puts the keyboard focus back where it was
function paint(el, html) {
  if (!el || el.drawn === html) return;
  const focused = el.contains(document.activeElement) ? document.activeElement.id : "";
  el.innerHTML = el.drawn = html;
  if (focused) $(focused)?.focus({ preventScroll: true });
}

let shownTab = "";
function draw() {
  const want = S.targets;
  if (shownTab !== S.tab) { // each tab is laid out once, so typing in its boxes is never interrupted
    shownTab = S.tab;
    $("t-add").hidden = S.tab !== "diary"; // you only log to the diary
    $("view").innerHTML = S.tab === "diary" ? '<div id="diary"></div>' : S.tab === "foods" ? `<div style="padding-top:16px">${finderHtml("lib")}</div>` : S.tab === "tried" ? triedPage() : settingsHtml();
    for (const b of document.querySelectorAll("#tabs [data-tab]")) b.toggleAttribute("aria-current", b.dataset.tab === S.tab);
  }
  paint($("top"), topHtml()); // after the page, because its button depends on what the page shows
  if (S.picked) S.lit = ""; else S.peeked.clear();
  if (S.tab !== "diary") coming.clear();
  else if ([...held].some((li) => $("diary").contains(li))) late = true; // never under a finger that's swiping: it's drawn once the row is let go
  else { const waited = late; late = false; redraw($("diary"), () => paint($("diary"), diaryHtml()), waited); }
  const n = S.picked?.size;
  document.body.classList.toggle("picking", !!S.picked);
  paint($("picks"), S.picked ? `<button data-do="unpick" aria-label="Stop choosing">${ICON.cross}</button><span role="status">${n ? `${n} <i>chosen</i>` : "Tap the foods you want"}</span>${n && S.tab === "foods" ? `<button class="txt bad" data-do="dropSaved" id="p-drop">${S.meals.some((m) => S.picked.has(m.id)) ? "Delete" : "Remove"}</button>` : n ? `<button class="txt bad" data-do="dropPicked" id="p-drop">Remove</button><button class="pri" data-do="keepPicked" id="p-save">Save as meal</button>` : ""}` : "");
  if (S.tab === "foods") paint($("lib-found"), listHtml($("lib-q").value, false));
  if (S.tab === "tried") paint($("tr-found"), triedHtml($("tr-q").value));
  if (S.tab === "settings") {
    for (const [k] of TARGETS) if (document.activeElement !== $("g-" + k)) $("g-" + k).value = S.targets[k] ?? "";
    $("g-swipe").value = S.swipe;
    document.querySelector(`[name="g-top"][value="${fibreOnTop() ? 4 : 3}"]`).checked = true;
    document.querySelector(`[name="g-weight"][value="${kgOrLb()}"]`).checked = true;
    suggest();
    paint($("slots-box"), `<p>${esc(liveSlots().map((s) => s.name).join(", "))}.</p><div class="acts"><button class="sec" data-do="editSlots" id="s-slots">Add or rename</button></div>`);
    paint($("data-box"), dataHtml());
    paint($("ai-box"), aiHtml());
  }
  if (!$("sh-s").hidden) paint($("sh-s"), `${esc(dayName())} · ${want.kcal ? leftText() : `${show(eatenNow())} calories`}`);
  if ($("add-found")) paint($("add-found"), listHtml($("add-q").value, true));
  if ($("k-found")) paint($("k-found"), macroHtml());
  if ($("is-found")) paint($("is-found"), matchHtml($("is-q").value));
  if ($("kg-weeks")) paint($("kg-weeks"), weeksHtml());
  if (S.tab === "diary") paint($("mini"), miniHtml());
  if (atEnd && S.day && S.tab === "diary") { if (atEnd === S.date) scrollTo(0, document.documentElement.scrollHeight); atEnd = ""; }
  small(); // the page may have become shorter
  turning();
}

/* Suggests a calorie target from the macros typed in Settings. It never changes your calories by itself.
   4 kcal per g of protein and carbs, 9 per g of fat and 2 per g of fibre are the general factors food labels use. NZ and Australian
   labels use 17, 17, 37 and 8 kJ, which lands within about 1%. Finer factors depend on which foods you eat. */
function suggestion() {
  const typed = MACROS.map(([k, name]) => ({ k, name, g: num($("g-" + k).value) })).filter((m) => m.g != null);
  const fibre = num($("g-fibre").value) || 0; // your carbs target is without it, like the carbs you see
  return { typed, fibre, kcal: round(caloriesFromMacros({ ...Object.fromEntries(typed.map((m) => [m.k, m.g])), fibre, fibreIn: false })) };
}
function suggest() {
  const { typed, fibre, kcal } = suggestion(), now = num($("g-kcal").value);
  const names = [...typed.map((m) => m.name.toLowerCase()), ...(fibre ? ["fibre"] : [])].join(", ").replace(/, (\w+)$/, " and $1"), all = names.charAt(0).toUpperCase() + names.slice(1); // the names of the boxes above it
  const text = !typed.length || !kcal ? "" : typed.length < 3 ? `Just ${names}: ${show(kcal)} calories so far` : now === kcal ? `${all} match: ${show(kcal)} calories` : `${all} add up to ${show(kcal)} calories`;
  paint($("g-sum"), text && `<span>${esc(text)}</span>${now === kcal ? "" : `<button class="sec" data-do="useSum" id="g-use">Use ${show(kcal)}</button>`}`);
}
const putTargets = (values) => save(() => S.store.putOne("targets", { ...pick(values, TARGETS.map(([k]) => k)), ...overMine("targets") }));
function saveTargets() {
  const keys = TARGETS.map(([k]) => k);
  return putTargets(Object.fromEntries(keys.map((k) => [k, num($("g-" + k).value) || null])));
}

const fibreOnTop = () => S.fibre ?? !!S.targets.fibre;
const bar = (part) => `<span class="bar"><i style="width:${Math.min(100, Math.max(0, part * 100)).toFixed(1)}%"></i></span>`;
const POUR = 200; // ml of water that one tap adds or takes away. Settings can change it, and so can the box between the buttons, for now
// A page's title, with the button that makes something for its list beside it: far from + Log, because it isn't about what you ate
const titled = (title, about, job, words) => `<div class="titled"><div><h1>${title}</h1><p>${about}</p></div><button data-do="${job}" id="top-add">${words}</button></div>`;
const dayName = (date = S.date) => ({ [S.today]: "Today", [shiftDay(S.today, -1)]: "Yesterday", [shiftDay(S.today, 1)]: "Tomorrow" })[date] || toDate(date).toLocaleDateString("en-NZ", { weekday: "long" });
// A day as the top of the Diary says it. Today, yesterday and tomorrow have no year
function dayLabel(date) {
  const near = Math.abs(toDate(S.today) - toDate(date)) < 1.5 * 86400000;
  return `<b>${dayName(date)}</b> <small>${toDate(date).toLocaleDateString("en-NZ", near ? { weekday: "short", day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" })}</small>`;
}
const daily = (opts) => { const f = new Intl.DateTimeFormat("en-NZ", opts); return (date) => f.format(toDate(date)).replace(",", ""); }; // "Tue 22 Dec", without the comma
const eatenNow = () => total(S.day?.entries || []).kcal;
// Worked out from the number that's shown, so what's eaten and what's left always make up the target
function leftText(unit = " calories") { const left = round(S.targets.kcal - eatenNow(), 1); return `${show(Math.abs(left))}${unit} ${left < 0 ? "over" : "left"}`; }
function topHtml() {
  if (S.tab === "settings") return "<h1>Settings</h1>";
  if (S.tab === "tried") return titled("Tried", "Would you buy it again?", "newTried", "Add note");
  // a meal or a food, whichever the switch shows. A search that finds nothing is about a food
  if (S.tab === "foods") return titled("Foods", "Save and organise", ...(S.kind === "meal" && !$("lib-q")?.value.trim() ? ["newMeal", "Create meal"] : ["newFood", "Create food"]));
  return `<div class="date">
      <button data-do="day" data-by="-1" id="d-prev" aria-label="Previous day">${ICON.left}</button>
      <div class="where"><div id="d-strip"><button class="pick" data-do="calendar" id="d-pick" data-date="${S.date}" aria-haspopup="dialog">${dayLabel(S.date)}</button></div></div>
      <button data-do="day" data-by="1" id="d-next" aria-label="Next day">${ICON.right}</button>
    </div>
    <div id="d-page">${dayTop()}</div>`;
}
// What's in the purple below the date: everything there that belongs to the day
function dayTop() {
  const want = S.targets, four = fibreOnTop(), sum = total(S.day?.entries || []), eaten = sum.kcal, water = (S.day?.water || 0) + waterIn(S.day?.entries || []), kg = S.day?.weight;
  return `<div class="now"><div><div class="big"><button data-do="dayMore" id="d-more" aria-label="${S.day ? show(eaten) : "–"} calories. Open fibre, sodium and the last 7 days"><b>${S.day ? show(eaten) : "–"}</b><span>calories</span></button>
      ${want.kcal ? `<p>${leftText("")}<small>of ${show(want.kcal)}</small></p>` : `<button class="sec" data-do="tab" data-tab="settings" id="d-target">Set your targets</button>`}</div>
    ${want.kcal ? bar(eaten / want.kcal) : ""}</div>
    <dl class="macros${four ? " four" : ""}">${(four ? WITH_FIBRE_TOO : MACROS).map(([k, name]) => { const over = want[k] && k !== "fibre" ? round(sum[k] - want[k], 1) : 0; /* more fibre than the target is fine */ return `<div><dt><button data-do="macro" data-kind="${k}" id="d-${k}" aria-label="${name}, ${show(sum[k])} g. See which foods it came from">${name}</button></dt><dd>${show(sum[k])} <small>${want[k] ? `${four ? "of" : "/"} ${show(want[k])} g` : "g"}</small>${want[k] ? bar(sum[k] / want[k]) : ""}${over > 0 ? `<small class="over">${show(over)} g over</small>` : ""}</dd></div>`; }).join("")}</dl></div>
    <div class="water"><button class="kg" data-do="weight" id="kg-set"${kg ? ` aria-label="Weight, ${weightText(kg)}"` : ""}>${ICON.scale}<span>${kg ? `<b>${show(inKgOrLb(kg))}</b> <small>${kgOrLb()}</small>` : "<small>Weight</small>"}</span></button>
      <button data-do="water" id="w-set" aria-label="${show(water)}${want.water ? ` of ${show(want.water)}` : ""} ml water">${ICON.drop}<span><b>${show(water)}</b> <small${want.water ? ' class="goal"' : ""}>${want.water ? `of ${show(want.water)} ` : ""}ml<i> water</i></small>${want.water ? bar(water / want.water) : ""}</span></button>
      <div class="pour"><button data-do="pour" data-by="-1" id="w-less" aria-label="Take away this much water">${ICON.minus}</button><label><input id="w-by" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="${want.pour || POUR}" value="${esc(S.pour)}" aria-label="How much water one tap adds, in ml">ml</label><button data-do="pour" data-by="1" id="w-more" aria-label="Add this much water">${ICON.plus}</button></div></div>`;
}

// The small line that stays at the top while you scroll. The only place that says "cal": the whole word has no room beside a date
const onDay = daily({ day: "numeric", month: "short" }), onWeekday = daily({ weekday: "short" });
function miniHtml() {
  const name = dayName(), near = /^(Today|Yesterday|Tomorrow)$/.test(name);
  return `<span class="wrap"><span>${near ? name : `<span class="wd">${onWeekday(S.date)} </span>${onDay(S.date)}`} <b>${S.day ? show(eatenNow()) : "–"}</b> <small class="cal">cal</small></span>${macroShort(total(S.day?.entries || []))}</span>`;
}
// Each part of it comes when the big one it stands for has gone under it. mini and page: those of a day beside this one, see turning()
function small(mini = $("mini"), page = document) {
  const big = S.tab === "diary" && page.querySelector(".big b"), macro = big && page.querySelector(".macros dd"), under = mini.offsetHeight + 4;
  const bar = macro && macro.querySelector(".bar"); // the numbers end 6 px above their bar
  mini.classList.toggle("on", !!big && big.getBoundingClientRect().bottom <= under);
  mini.classList.toggle("full", !!macro && (bar ? bar.getBoundingClientRect().top - 6 : macro.getBoundingClientRect().bottom) <= under);
}

/* The calendar, one long list of weeks. logged: the days with food. It ends with this week, or with the month if that's sooner, so today is always in the last row. It starts
   at your first day, or 3 months ago if that's earlier, and never more than 3 years back, because every day in it takes a phone time to draw. Any other day can be typed. One that's later makes the list longer,
   up to a year ahead */
const monthName = daily({ month: "long", year: "numeric" }), dayInFull = daily({ weekday: "long", day: "numeric", month: "long", year: "numeric" }), dayOnTop = daily({ day: "numeric", month: "short", year: "numeric" });
function calendarHtml(logged) {
  const all = [...logged, S.date, S.today].sort(), within = (d) => [shiftDay(S.today, -1096), d, shiftDay(S.today, 366)].sort()[1];
  const last = within(all.at(-1)), sunday = shiftDay(last, (7 - toDate(last).getDay()) % 7), end = sunday.slice(0, 7) === last.slice(0, 7) ? sunday : shiftDay(sunday, -Number(sunday.slice(8))), from = [within(all[0]), shiftDay(S.today, -90)].sort()[0];
  let html = "", month = "";
  for (let d = from.slice(0, 8) + "01"; d <= end; d = shiftDay(d, 1)) {
    const after = (toDate(d).getDay() + 6) % 7, food = logged.has(d), here = d === S.date, today = d === S.today; // after: how many days after Monday
    if (d.slice(0, 7) !== month) {
      html += `${month && "</div></section>"}<section><h3>${monthName(d)}</h3><div class="days">${after ? `<i style="grid-column:span ${after}"></i>` : ""}`;
      month = d.slice(0, 7);
    }
    html += `<button data-do="toDay" data-date="${d}" class="${[food && "on", here && "sel", d > S.today && "late"].filter(Boolean).join(" ")}" aria-label="${dayInFull(d)}${food ? ", food logged" : ""}${here ? ", the day you're on" : ""}"${today ? ' aria-current="date"' : ""} tabindex="${here ? 0 : -1}"><span>${toDate(d).getDate()}</span>${today ? "<small>Today</small>" : ""}</button>`;
  }
  return `<p class="err" id="c-err" role="alert" hidden>There's no such day.</p><div class="wk" aria-hidden="true">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<span>${d}</span>`).join("")}</div><div id="c-list">${html}</div></section></div>`;
}
// The date on top, typed: 22122026, 22/12/2026 or, with Enter, 22/12/26. Empty when there's no such day
function typedDay(text) {
  const n = text.replace(/\D/g, ""), [d, m, y] = [n.slice(0, 2), n.slice(2, 4), n.length === 6 ? "20" + n.slice(4) : n.slice(4)], date = `${y}-${m}-${d}`;
  return /^20\d\d-\d\d-\d\d$/.test(date) && dayKey(toDate(date)) === date ? date : "";
}
function goTyped() { const date = typedDay($("c-type").value); if (date) goToDay(date); else $("c-err").hidden = false; }
function goToDay(date) { S.picked = null; closeSheet(); showDay(date); scrollTo(0, 0); }

/* What opens under the day's total: what the top has no room for, and the week. week: 7 days in a row, the last one is the day you're on */
const MORE = [["fibre", "Fibre", "g"], ["sodium", "Sodium", "mg"], ["sugar", "Sugar", "g"], ["satfat", "Saturated fat", "g"]];
function moreHtml(week) {
  const { entries } = S.day, sum = total(entries), want = S.targets;
  const lines = MORE.map(([k, name, unit]) => {
    const over = k === "sodium" && want[k] ? round(sum[k] - want[k], 1) : 0; // more fibre than the target isn't something to point out
    return `<div><dt>${name}</dt><dd>${entries.some((e) => e[k] != null) ? `${show(sum[k])} ${unit}` : "–"}${want[k] ? ` <small>of ${show(want[k])} ${unit}</small>` : ""}${over > 0 ? `<small>${show(over)} ${unit} over</small>` : ""}</dd></div>`;
  }).join("");
  return `<dl class="extra">${lines}</dl><p><small>Only from foods whose label says it, so the real number can be higher.</small></p>${week ? weekHtml(week) : ""}`;
}
/* What opens when you tap Protein, Carbs, Fat or Fibre: the foods it came from, never the meals. A food you had twice is one line, with both amounts.
   One with none of it is left out, and one whose label doesn't say comes last, with a dash */
const macroSorts = [["most", "Most first"], ["used", "Last used"], ["name", "A to Z"]];
function foodsWith(kind, entries) {
  const foods = new Map();
  entries.forEach((e, i) => {
    const key = e.food || `${fold(e.name)}|${fold(e.brand)}`, f = foods.get(key) || { name: e.name, brand: e.brand, had: [], much: null, last: "" }, g = sumOf(e)[kind];
    const same = f.had.find((h) => h.unit === e.unit && h.serving === e.serving && h.grams === e.grams); // two of the same kind of amount make one: 100 g and 150 g is 250 g
    if (same) same.amount += e.amount; else f.had.push({ ...e });
    if (g != null) f.much = (f.much || 0) + g;
    foods.set(key, { ...f, last: [f.last, `${e.at || ""} ${String(i).padStart(4, "0")}`].sort()[1] });
  });
  return [...foods.values()].filter((f) => f.much == null || round(f.much, 1) > 0);
}
function macroHtml() {
  const kind = S.macro, entries = S.day?.entries || [], sum = total(entries)[kind], want = S.targets[kind], name = WITH_FIBRE_TOO.find(([k]) => k === kind)[1].toLowerCase(), { fibre } = total(entries);
  // for someone with an American or a Japanese label in mind. Not on a day where some carbs may still have the fibre in them: it would be counted twice
  const all = kind === "carbs" && fibre > 0 && !entries.some(noFibreYet) ? `<p class="hint all-carbs">+ ${show(fibre)} g of fibre = ${show(round(sum + fibre, 1))} g in total</p>` : "";
  const most = (a, b) => (b.much ?? -1) - (a.much ?? -1) || byName(a, b), sorts = { most, name: byName, used: (a, b) => b.last.localeCompare(a.last) };
  const list = foodsWith(kind, entries).sort((a, b) => (a.much == null) - (b.much == null) || sorts[S.sortMacro](a, b)), part = (f) => (100 * f.much) / sum;
  return `<div class="stay"><div class="seg" style="--n:4" role="radiogroup" aria-label="Show">${WITH_FIBRE_TOO.map(([k, word]) => `<label><input type="radio" name="macro" value="${k}"${k === kind ? " checked" : ""}>${word}</label>`).join("")}</div>
      <h3 class="lab cols">${list.length ? sortHtml("k", S.sortMacro, macroSorts) : "<span></span>"}<span>${show(sum)} g${want ? ` <small>of ${show(want)} g</small>` : ""}</span></h3>${all}</div>
    ${list.length ? `<ul>${list.map((f) => `<li class="row"><span>${esc(f.name)}<small>${brandAnd(f, f.had.map(amountText).join(" + "))}</small></span><b>${f.much == null ? "–" : `${show(f.much)} g`}<small>${f.much == null ? "" : part(f) < 1 ? "under 1%" : `${round(part(f))}%`}</small></b></li>`).join("")}</ul>` : `<p class="note">${entries.length ? `Nothing you logged has ${name}.` : "Nothing logged on this day yet."}</p>`}`;
}
// Only days you logged count for the average, and today doesn't yet: half a day would pull it down. Over the bars there's no room for a decimal: seven of them touch on a closed Fold
function weekHtml(week) {
  const days = week.map(({ date, entries }) => ({ date, sum: total(entries) })), eaten = days.filter((d) => d.sum.kcal > 0), counted = eaten.filter((d) => d.date < S.today), n = counted.length;
  const chart = ([k, name, unit]) => {
    const top = Math.max(S.targets[k] || 0, ...days.map((d) => d.sum[k]), 1);
    return `<div class="cols"><b>${name}</b>${n ? `<span><b>${show(counted.reduce((all, d) => all + d.sum[k], 0) / n)}${unit}</b> <small>a day${S.targets[k] ? `, target ${show(S.targets[k])}${unit}` : ""}</small></span>` : ""}</div>
      <ol class="week">${days.map((d) => `<li>${d.sum.kcal > 0 ? `<span>${show(round(d.sum[k]))}</span><i style="height:${Math.round((64 * d.sum[k]) / top)}px"></i>` : "<span>–</span>"}<small>${toDate(d.date).toLocaleDateString("en-NZ", { weekday: "short" })}</small></li>`).join("")}</ol>`;
  };
  return `<h3 class="lab">${S.date === S.today ? "Last 7 days" : `7 days, up to ${toDate(S.date).toLocaleDateString("en-NZ", { day: "numeric", month: "long" })}`}</h3>
    ${[["kcal", "Calories", ""], ["protein", "Protein", " g"]].map(chart).join("")}
    <p><small>${n ? `The average counts the ${n === 1 ? "one day" : `${n} days`} you logged${eaten.length > n ? ", not today" : ""}.` : "The average starts after your first whole day."}</small></p>`;
}

/* ---------- Weight ---------- */
const kgOrLb = () => (S.lb ? "lb" : "kg"), inKgOrLb = (kg) => (S.lb ? kg / KG_PER_LB : kg), weightText = (kg) => `${show(inKgOrLb(kg))} ${kgOrLb()}`;
// "This week", "Last week", "21 to 27 December" or "28 December to 3 January". With the year only when it's nearly a year ago, or more
const dayAndMonth = daily({ day: "numeric", month: "long" });
const dayInWords = (date) => { const name = dayName(date); return /^(Today|Yesterday|Tomorrow)$/.test(name) ? name : `${name} ${dayAndMonth(date)}`; }; // "Today", or "Tuesday 22 December"
function weekName(from) {
  const to = shiftDay(from, 6), now = mondayOf(S.today), first = from.slice(0, 7) === to.slice(0, 7) ? toDate(from).getDate() : dayAndMonth(from);
  return from === now ? "This week" : from === shiftDay(now, -7) ? "Last week" : `${first} to ${dayAndMonth(to)}${from < shiftDay(now, -330) ? ` ${to.slice(0, 4)}` : ""}`;
}
// Under the box for today's weight: each week's average, beside what you ate that week
function weeksHtml() {
  const weeks = weeksOf(flow.days || [], S.today, limit + 1); // one more than it shows, to know if there are more
  return !weeks.length ? "" : `<h3 class="lab">Average for each week</h3><ul>${weeks.slice(0, limit).map((w) => `<li class="row"><span>${weekName(w.from)}${w.kcal ? `<small>${show(w.kcal)} calories a day</small>` : ""}</span><b>${weightText(w.weight)}</b></li>`).join("")}</ul>
    ${weeks.length > limit ? `<button class="txt" data-do="showMore" id="kg-more">Show more</button>` : ""}<p class="hint">Your weight goes up and down from one day to the next, mostly from water. The average shows what's really happening.</p>`;
}

// The first thing a new person sees: how to save a first food, or bring back a backup
function helloHtml() {
  const ways = new Intl.ListFormat("en-NZ", { type: "disjunction" }).format([ON_PHONE && "scan its barcode", S.ai?.photos && "photograph the label", "type in what the label says"].filter(Boolean));
  return `<section class="hello"><svg viewBox="0 0 320 190" role="img" aria-label="A nutrition label in a camera frame">
  <g transform="rotate(-4 160 95)"><rect x="106" y="22" width="108" height="146" rx="5" fill="#fff"/><g fill="#1d1020"><path d="M116 34h70v11h-70zM116 52h88v7h-88zM116 66h36v6h-36zM172 64h32v11h-32zM116 82h88v4h-88z"/>
  <path d="M116 93h44v4h-44zM190 93h14v4h-14zM116 104h36v4h-36zM190 104h14v4h-14zM116 115h50v4h-50zM190 115h14v4h-14zM116 126h30v4h-30zM190 126h14v4h-14zM116 137h88v7h-88zM116 151h56v4h-56z"/></g></g>
  <g fill="none" stroke="#ff8a2a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M74 50V24h26M220 24h26v26M246 140v26h-26M100 166H74v-26"/></g></svg>
  <h2>Save your first food</h2><p>${ways.replace(/^./, (c) => c.toUpperCase())}. It stays in your list, ready to log whenever you eat it.</p>
  ${IN_SAFARI ? `<p id="hello-home"><b>On an iPhone, do this first:</b> tap Share, then Add to Home Screen, and open it from there. Safari can clear a website you haven't opened for a week.</p>` : ""}
  <button class="pri" data-do="newFood" id="hello-new">Create food</button>
  <button class="txt" data-do="restore" id="hello-restore">I have a backup to restore</button></section>`;
}

const daysSince = (time) => Math.floor((Date.now() - time) / 86400000);
// A quiet line under the diary once the phone holds something worth keeping and there's been no backup for two weeks
function nudgeHtml() {
  const { at, since } = S.backup, last = at || since;
  if (!ON_PHONE || !last || daysSince(last) < 14 || !(S.own || S.tried.length)) return "";
  return `<p class="note">Your diary is only on this ${HERE}, and ${at ? `its last backup was ${daysSince(at)} days ago` : "it has no backup yet"}. <button class="txt" data-do="backup" id="nudge">Save a backup</button></p>`;
}

function diaryHtml() {
  if (S.broken) return `<p class="note" role="alert">${esc(S.broken)}</p>`;
  if (!S.day) return `<p class="note" role="status">${S.late && !ON_PHONE ? "Still trying to reach your diary. Check your connection." : "Opening your diary…"}</p>`;
  // while choosing, a tap ticks a row instead of opening it. A meal with only some of its foods ticked is "mixed"
  const ticks = (list, usual) => { const n = S.picked && list.filter((e) => S.picked.has(e.id)).length; return S.picked ? `data-do="pick" aria-pressed="${n === list.length ? "true" : n ? "mixed" : "false"}"` : `data-do="${usual}"`; };
  const lit = (id) => (S.lit === id ? ' aria-current="true"' : "");
  // alone: the only thing in its category, whose heading already says its numbers. Saying them twice made the day harder to read
  const row = (e, alone) => `<li><button class="row" id="e-${esc(e.id)}" ${ticks([e], "entry")}${lit(e.id)} data-id="${esc(e.id)}"><span>${esc(e.name)}<small>${brandAnd(e)}</small></span>${alone === true ? "" : `<b>${show(total([e]).kcal)}${macroShort(sumOf(e))}</b>`}</button></li>`;
  // foods added as one meal sit under its name, closed until you tap it
  const group = (id, list, alone) => {
    const open = S.opened.has(id) || S.peeked.has(id);
    return `<li><button class="row" id="o-${esc(id)}" ${ticks(list, "unfold")}${lit(id)} data-id="${esc(id)}" aria-expanded="${open}"><span>${esc(list[0].groupName)}<small class="tog">${plural(list.length, "food")}${ICON.down}</small></span>${alone ? "" : `<b>${show(total(list).kcal)}${macroShort(total(list))}</b>`}</button>
      ${open ? `<ul class="in">${list.map(row).join("")}</ul>` : ""}</li>`;
  };
  const first = S.sure && !S.own && !S.meals.length && !S.day.entries.length;
  // one tap for all the meals of the day. With a single meal, tapping that one does the same
  const meals = mealsToday(), all = S.picked || meals.length < 2 ? "" : `<button class="all" id="d-all" data-do="allMeals">${meals.every((id) => S.opened.has(id)) ? "Collapse all" : "Expand all"}</button>`;
  // a removed category is still shown on the days that used it
  return (first ? helloHtml() : "") + all + S.slots.filter((s) => !s.gone || S.day.entries.some((e) => e.slot === s.id)).map(({ id, name, gone }) => {
    const list = S.day.entries.filter((e) => slotOf(e) === id), groups = Map.groupBy ? Map.groupBy(list, (e) => e.group || e.id) : grouped(list);
    return `<section class="meal cat" data-cat="${esc(id)}"><h2>${gone ? `<span>${esc(name)}</span>` : `<button class="put" id="add-${esc(id)}" data-do="add" data-slot="${esc(id)}" aria-label="Log to ${esc(name)}">${esc(name)}<span>${ICON.plus}</span></button>`}${list.length ? `<b>${show(total(list).kcal)}</b>` : ""}</h2>${list.length ? macroShort(total(list)) : ""}
      <ul>${[...groups].map(([key, items]) => (items[0].group ? group(key, items, groups.size === 1) : row(items[0], groups.size === 1))).join("")}</ul></section>`;
  }).join("") + nudgeHtml();
}
const mealsToday = () => [...new Set(S.day.entries.map((e) => e.group).filter(Boolean))];
// The same as Map.groupBy, for phones that don't have it yet
function grouped(list) { const m = new Map(); for (const e of list) { const k = e.group || e.id; m.set(k, [...(m.get(k) || []), e]); } return m; }

// The search box, and the choice of meals or foods. id keeps the two copies (sheet and Foods tab) apart.
const finderHtml = (id, foodsOnly) => `<div class="find">${ICON.search}<input id="${id}-q" type="search" placeholder="Search foods and meals" aria-label="Search foods and meals" autocomplete="off" enterkeyhint="search">${ON_PHONE ? `<button data-do="scan" id="${id}-scan" aria-label="Scan a barcode">${ICON.scan}</button>` : ""}</div>
  ${foodsOnly ? "" : `<div class="seg" role="radiogroup" aria-label="Show">${[["meal", "Meals"], ["food", "Foods"]].map(([k, name]) => `<label><input type="radio" name="${id}-kind" value="${k}"${k === S.kind ? " checked" : ""}>${name}</label>`).join("")}</div>`}
  <div id="${id}-found"></div>`;

// A box for a barcode, with the camera beside it. pre: "f" in the food form, "y" in Tried
const codeBox = (key, pre, label, value) => `<div class="f"><label for="${pre}-${key}">${label}</label><div class="find"><input id="${pre}-${key}" value="${esc(value)}" autocomplete="off" inputmode="numeric">${ON_PHONE ? `<button data-do="scanInto" id="${pre}-scan" aria-label="Scan the barcode">${ICON.scan}</button>` : ""}</div></div>`;

// The dots a row is dragged by. data: what moveRow() needs to know which one it is
const gripHtml = (id, name, data) => `<button class="grip" ${data} id="${id}" aria-label="Move ${name}: drag it, or use the arrow keys">${ICON.grip}</button>`;
// A list's heading, saying what the numbers down its right side are
const headed = (title, adding) => `<h3 class="lab cols${adding ? " by-add" : ""}"><span>${title}</span><span>Calories</span></h3>`;
// Says how a list is ordered. Each tap changes to the next way. Used: you logged it, or put it in a meal. Newest: when it was made
const SORTS = [["used", "Last used"], ["new", "Newest"], ["name", "A to Z"]];
const sortHtml = (pre, now, ways = SORTS) => `<button class="order" data-do="order" id="${pre}-order">${ways.find(([k]) => k === now)[1]}${ICON.order}</button>`;
function listHtml(typed, adding) {
  if (!S.foods) return `<p class="note" role="status">${S.broken ? esc(S.broken) : "Opening your foods…"}</p>`;
  const q = typed.trim(), pre = adding ? "a" : "l", foodsOnly = adding && flow?.from === "meal"; // a meal only takes foods. The list behind it stays as it was
  const sorts = !adding && !q && S.kind === "meal", picked = adding ? foodsOnly && flow.picked : sorts && S.picked; // sorts: your meals in the Foods tab, to put in order. picked: choosing several, to add or to remove
  const row = (f, i, list) => {
    const about = f.items ? [pathName(f.folder), plural(f.items.length, "food")] : [f.brand, f.shop, servingText(f), cameFrom(f)], sum = f.items ? total(f.items) : sumOf({ ...f, amount: 1, unit: "serving" });
    return `<li${adding && !picked ? ' class="food"' : ""}>${sorts && !picked && list.length > 1 ? gripHtml(`l-grip-${esc(f.id)}`, esc(f.name), `data-saved="${esc(f.id)}"`) : ""}<button class="row" id="${pre}-${esc(f.id)}" ${picked ? `data-do="${adding ? "pickFood" : "pickSaved"}" aria-pressed="${picked.has(f.id)}"` : `data-do="${f.items ? "meal" : "food"}"`} data-id="${esc(f.id)}"><span>${esc(f.name)}<small>${esc(about.filter(Boolean).join(" · "))}</small>${!f.items && triedOf(S.tried, f)?.again === "no" ? `<small class="no">${AGAIN[0][1]}</small>` : ""}</span><b>${show(sum.kcal)}${macroShort(sum)}</b></button>
      ${adding && !picked ? `<button class="plus" id="q-${esc(f.id)}" data-do="quick" data-id="${esc(f.id)}" aria-label="${foodsOnly ? "Add" : "Log"} ${esc(f.name)}">${foodsOnly ? "Add" : "Log"}</button>` : ""}</li>`;
  };
  const rows = (list) => `<ul${sorts ? ' class="sorts"' : ""}>${list.slice(0, limit).map(row).join("")}</ul>${list.length > limit ? `<button class="txt" data-do="showMore" id="${pre}-more">Show more</button>` : ""}`;

  // one quiet way out for something that isn't in the list, under it: your own foods come first
  const missing = (word) => (adding && !picked ? `<p class="miss">Not in the list? <button class="txt" data-do="new${word}" id="a-new${word.toLowerCase()}">Create ${word.toLowerCase()}</button></p>` : "");

  if (q) { // a search looks through everything, whichever list is showing
    const mine = new Set(S.foods.map((f) => f.id));
    const yours = search([...(foodsOnly ? [] : S.meals), ...S.foods], q), starters = search(STARTERS.filter((f) => !mine.has(f.id)), q).slice(0, 15);
    return (yours.length ? headed("Yours", adding && !picked) + rows(yours) : "") + (starters.length ? headed("Everyday foods", adding && !picked) + rows(starters) : "")
      + (yours.length || starters.length ? "" : `<p class="note">Nothing matches “${esc(q)}”.</p>`) + missing("Food")
      + (q.length < 3 || picked ? "" : `<div class="more">${ON_PHONE ? `<button class="sec" data-do="searchOnline" id="${pre}-online">Search online for “${esc(q)}”</button>` : ""}${S.ai ? `<button class="sec" data-do="lookUp" id="${pre}-ask">Ask ${S.ai.name} to find “${esc(q)}”</button>` : ""}</div>`);
  }
  if (!foodsOnly && S.kind === "meal") return mealsHtml(pre, rows) + missing("Meal");
  return (S.foods.length ? headed(sortHtml(pre, S.sort), adding && !picked) + rows(S.sort === "name" ? [...S.foods].sort(byName) : (S.sort === "new" ? byNewest : byUsed)(S.foods))
    : `<p class="note">No foods saved yet. ${adding ? "Search" : "Tap Create food, or search"} for something like “egg” or “banana”.</p>`) + missing("Food");
}

// Folders work like the ones on a computer: tap to go in, tap a name in the path to go back out
function mealsHtml(pre, rows) {
  const here = folderOf({ folder: S.folder }, "folder"), path = pathTo(here);
  const folders = foldersIn(here), meals = mealsIn(here), sorts = pre === "l", picked = sorts && S.picked;
  const count = (f) => S.meals.filter((m) => isInside(m.folder, f.id)).length;
  const crumbs = here ? `<nav class="path" aria-label="Folder"><button data-do="folder" data-id="" id="${pre}-top">All meals</button>${path.map((f) => `${ICON.right}<button data-do="folder" data-id="${esc(f.id)}" id="${pre}-at-${esc(f.id)}"${f.id === here ? ' aria-current="true"' : ""}>${esc(f.name)}</button>`).join("")}</nav>` : "";
  return `${crumbs}<ul class="${here ? "" : "first"}${sorts ? " sorts" : ""}">${folders.map((f) => `<li>${sorts && !picked && folders.length > 1 ? gripHtml(`l-grip-${esc(f.id)}`, esc(f.name), `data-saved="${esc(f.id)}"`) : ""}<button class="row fold" id="${pre}-f-${esc(f.id)}" ${picked ? `data-do="pickSaved" aria-pressed="${picked.has(f.id)}"` : 'data-do="folder"'} data-id="${esc(f.id)}">${ICON.folder}<span><strong>${esc(f.name)}</strong><small>${plural(count(f), "meal")}</small></span>${picked ? "" : ICON.right}</button></li>`).join("")}</ul>
    ${meals.length || folders.length ? "" : `<p class="note">${here ? "This folder is empty." : "Group foods you eat together under your own name, such as “Quick lunch” or “Wednesday lunch”. Folders are optional."}</p>`}
    ${!sorts || picked ? "" : `<div class="acts"><button class="txt" data-do="newFolder" id="l-newfolder">Create folder</button>${here ? `<button class="txt" data-do="editFolder" id="l-editfolder">Edit this folder</button>` : ""}</div>`}
    ${meals.length ? headed("Meals", pre === "a") + rows(meals.map((m) => ({ ...m, folder: undefined }))) : ""}
    ${!sorts || picked ? "" : `<div class="acts"><button class="txt" data-do="newMeal" id="l-newmeal">Create meal</button></div>`}`; // each Create is at the end of its own list
}

const settingsHtml = () => `<div class="set">
  <section class="meal"><h2>Daily targets</h2><p>Leave a box empty for no target.</p><div class="goals">${TARGETS.map(([k, label]) => `${k === "water" ? '<div class="sum" id="g-sum" role="status"></div>' : ""}<label class="f">${label}<input id="g-${k}" inputmode="decimal" autocomplete="off"${k === "pour" ? ` placeholder="${POUR}"` : ""}></label>`).join("")}</div></section>
  <section class="meal"><h2>Top of the Diary</h2><div class="seg" role="radiogroup" aria-label="Top of the Diary">${[[3, "3 macros"], [4, "Macros and fibre"]].map(([n, words]) => `<label><input type="radio" name="g-top" value="${n}">${words}</label>`).join("")}</div></section>
  <section class="meal"><h2>Weight</h2><div class="seg" role="radiogroup" aria-label="Weight">${[["kg", "Kilograms (kg)"], ["lb", "Pounds (lb)"]].map(([k, words]) => `<label><input type="radio" name="g-weight" value="${k}">${words}</label>`).join("")}</div></section>
  <section class="meal"><h2>Eating categories</h2><div id="slots-box"></div></section>
  <section class="meal"><h2>Swipe to remove</h2><label class="f" style="padding:0">Swipe a food in your diary or in a meal<select id="g-swipe"><option value="left">Right to left</option><option value="right">Left to right</option><option value="both">Both ways</option><option value="off">Off</option></select></label></section>
  <section class="meal"><h2>Your data</h2><div id="data-box"></div></section>
  <section class="meal"><h2>AI helper</h2><div id="ai-box"></div></section>
  <section class="meal"><h2>Change this app</h2><p>${ON_PHONE ? `The whole app is ${PROJECT ? `<a href="${PROJECT}" target="_blank" rel="noopener">one small project</a>` : "one small project"}. Open it in ChatGPT or Claude and say what you'd like changed.` : "Tell Claude what annoys you, in the chat where this page was made."} Your foods and diary stay as they are when the app changes.</p>
    <p><small>Everyday foods come from USDA FoodData Central.${ON_PHONE ? ' Barcodes and online search use <a href="https://openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, a free database anyone can add to.' : ""}</small></p></section></div>`;
// The app's project page on GitHub, worked out from the web address it's published at
const PROJECT = /^([\w-]+)\.github\.io$/.test(location.host) ? `https://github.com/${location.host.split(".")[0]}/${location.pathname.split("/")[1]}` : "";

// Two parts of Settings that change while it's open
function dataHtml() {
  const { at } = S.backup, last = !at ? "never" : daysSince(at) < 1 ? "today" : daysSince(at) === 1 ? "yesterday" : `${daysSince(at)} days ago`;
  return `<p>${ON_PHONE ? `Everything is kept on this ${HERE} and nowhere else. Save a backup now and then, and use it to move to another phone or computer.` : "Your foods and diary are private to you, even if you share this page. A backup moves them to another app or phone."}</p>
    ${ON_PHONE ? `<p><b>Last backup: ${last}</b></p>` : ""}
    <div class="acts"><button class="sec" data-do="backup" id="d-backup">Save a backup</button><button class="sec" data-do="restore" id="d-restore">Restore a backup</button></div>
    ${S.files ? `<p style="padding-top:14px">For a spreadsheet or Power BI:</p><div class="acts" id="exports"><button class="sec" data-do="csvDiary">Diary</button><button class="sec" data-do="csvFoods">Foods</button><button class="sec" data-do="csvMeals">Meals</button></div>` : ""}
    ${IN_SAFARI ? `<p style="padding-top:14px" id="d-home">Safari can clear a website you haven't opened for a week. To keep your diary safe: save a backup, tap Share, then Add to Home Screen, and restore the backup there.</p>` : ""}
    ${S.install ? `<p style="padding-top:14px">Put it on your home screen, and it opens like any other app.</p><div class="acts"><button class="sec" data-do="install" id="d-install">Install</button></div>` : ""}`;
}
function aiHtml() {
  const does = "read photos of labels and meals, find foods by name and check what a spoonful weighs";
  if (!ON_PHONE) return `<p>${S.ai ? `Claude is built in here, on your own Claude account. It can ${does}.` : "Claude isn't available here just now. Everything else works without it."}</p>`;
  return S.ai ? `<p><b>${S.ai.name} is connected${S.ai.kind === "app" ? ", through its app on this " + HERE : ""}.</b> It can ${does}, and only sees what you send it by tapping one of its buttons.</p><div class="acts"><button class="sec" data-do="disconnect" id="ai-off">Disconnect</button></div>`
    : `<p>Optional: the app does everything without one. Connect ChatGPT or Claude and it can also ${does}.</p><div class="acts"><button class="sec" data-do="connect" id="ai-on">Connect an AI</button></div>`;
}

/* ---------- The sheet ---------- */

const calm = matchMedia("(prefers-reduced-motion: reduce)");
// Something new slides up into place, so you can see it came from the screen you were on
const rise = (el) => calm.matches || el.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: "ease-out" });

/* foot: the buttons at the bottom, with the main one there and nowhere else. back: what the Back arrow does.
   kind: "short" is a small panel for a small task. "page" is for logging to a day: it keeps the purple top and the menu. */
function sheet(title, body, foot = "", back = null, kind = "") {
  const box = $("sheet"), other = $("sh-t").textContent !== title;
  box.className = kind;
  if (kind === "page") box.append($("tabs")); else box.before($("tabs")); // an open sheet covers the page, so the menu comes along
  $("sh-s").hidden = kind !== "page";
  $("sh-t").textContent = title;
  $("sh-b").innerHTML = body;
  $("sh-f").innerHTML = foot;
  $("sh-f").drawn = null; // so paint() doesn't take it for what it drew there before
  $("sh-f").hidden = !foot;
  $("sh-back").hidden = !back;
  $("sh-back").setAttribute("aria-label", kind === "page" ? "Back to your diary" : "Back");
  $("sh-x").hidden = kind === "page"; // a page inside the diary has the arrow back to it. The cross is for closing a panel
  goBack = back;
  $("toast").hidden = true; // the last screen's message would cover this one's buttons
  $("sh-b").scrollTop = 0;
  if (box.open) { if (other) rise($("sh-b")); } else {
    box.showModal();
    rise(kind === "page" ? $("sh-b") : box); // the purple top and the menu were there already
    $("sh-t").focus({ preventScroll: true }); // on the title: Safari would draw a box around the cross instead
  }
}
// Asks once more before a food or a meal goes. more: what else to say. job: what Delete runs. back: what No goes back to. Two equal buttons, neither orange: the app has no opinion
function askDelete(name, job, back, extra, more = "") {
  screen(extra);
  sheet(`Delete ${name}?`, `<p>Days you've already logged stay as they are.${more}</p>`, `<button class="sec" data-do="back" id="unsure">No, keep</button><button class="sec bad" data-do="${job}" id="sure">Yes, delete</button>`, back, "short");
  notATap(500); // a second tap by accident isn't an answer
}
/* Leaving with the cross, Escape or the phone's back gesture. Whatever you opened from a meal, such as the list to add from, goes back to
   that meal, so you see what you added. Scanning from a Barcode box goes back to that form, with what you typed. Anywhere else it closes. The arrow goes back one screen */
const insideMeal = () => flow?.from === "meal" && !$("m-name");
const wayBack = () => (flow?.got ? goBack : insideMeal() ? openMeal : null);
function leave() { const back = wayBack(); if (back) back(); else closeSheet(); }
function closeSheet() {
  $("sheet").close();
  tidyUp();
}
// Ends the task the sheet was open for. Done straight away, because the browser's own "close" event arrives late
// and could wipe a sheet that has already been opened again.
function tidyUp() {
  flow?.stop?.();
  const unsaved = flow?.from === "meal" && !flow.kept && flow.draft.items.length && mealNow(flow.draft) !== flow.was ? flow : null;
  flow = goBack = null;
  $("sh-b").innerHTML = $("sh-f").innerHTML = "";
  $("sheet").before($("tabs"));
  $("sh-s").hidden = $("toast").hidden = true;
  document.body.append($("toast"));
  if (unsaved) toast("That meal isn't saved yet.", "Go back", () => { flow = unsaved; openMeal(); });
  draw();
}
const slotOptions = (now) => S.slots.filter((s) => !s.gone || s.id === now).map(({ id, name }) => `<option value="${esc(id)}"${id === now ? " selected" : ""}>${esc(name)}</option>`).join("");
const goToBox = (id) => { const details = $(id).closest("details"); if (details) details.open = true; $(id).focus(); }; // one under "More details" has to be in sight first
const fail = (id, text) => { $(id).textContent = text; $(id).hidden = false; $(id).scrollIntoView({ block: "nearest" }); };

let toastTimer;
function toast(text, label, action) {
  const t = $("toast"), home = $("sheet").open ? $("sheet") : document.body; // a message outside an open sheet couldn't be tapped
  if (t.parentNode !== home) home.append(t);
  t.innerHTML = `<span>${esc(text)}</span>${label ? `<button>${label}</button>` : ""}`;
  if (label) t.lastChild.onclick = () => { t.hidden = true; action(); };
  t.hidden = false;
  rise(t); // the same words twice in a row still show that something happened
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, label ? 7000 : 4500);
}

// The meal being made, by its own name as soon as it has one
const thisMeal = () => flow.draft.name.trim() || "this meal";
// Logging a food: opens on your meals, at the folder you had open last. With no meals yet, it opens on your foods.
function openList(q = "") {
  screen({ q, code: "" });
  limit = 60;
  const making = flow.from === "meal";
  if (making) sheet(`Add to ${thisMeal()}`, finderHtml("add", true), "", openMeal);
  else sheet(flow.chosen ? `Log to ${slotName(flow.slot)}` : "Log to", finderHtml("add"), "", closeSheet, "page");
  if (!making && !flow.chosen) $("sh-t").insertAdjacentHTML("beforeend", ` <select id="to" aria-label="Log to">${slotOptions(flow.slot)}</select>`);
  $("add-q").value = q;
  draw();
}
// Choosing several foods to add to the meal. What's ticked stays ticked while you search for the next one
function pickFoods(picked) {
  flow.picked = picked?.size ? picked : null;
  if ($("add-scan")) $("add-scan").hidden = !!flow.picked; // scanning goes to another screen, and would lose the ticks
  $("sh-f").hidden = !flow.picked;
  paint($("sh-f"), flow.picked ? `<button class="pri" data-do="addPicked" id="a-picked">Add ${plural(picked.size, "food")}</button><button class="txt" data-do="unpickFoods" id="a-unpick">Cancel</button>` : "");
  draw();
}
// Back to the list a food was picked from. The Foods tab has its list behind the sheet, so there is nothing to go back to.
const toList = () => {
  if (!flow || /foods|tried/.test(flow.from)) return null;
  const { q } = flow;
  return () => openList(q);
};

// A food was picked: ask how much, unless we're only tidying the Foods tab.
// fresh is true when it was made a moment ago while logging. It's saved by then, so logging it is a separate choice. note: what else to say on top
const chooseNew = (food) => choose(food, true);
function choose(food, fresh = false, back = toList(), note = "") {
  if (flow.from === "foods") { closeSheet(); return toast(`${food.name} saved to your foods`); }
  const making = flow.from === "meal";
  openAmount(food, {
    slot: making ? "" : flow.slot, button: making ? `Add to ${esc(thisMeal())}` : "", back, note, fresh: fresh && !making,
    done(amount, unit, slot) {
      if (making) { flow.draft.items.push(itemOf(food, amount, unit)); openMeal(); } else { closeSheet(); logFood(food, amount, unit, slot); }
    },
    edited: S.foods.some((f) => f.id === food.id) && ((f) => choose(f)),
  });
}

/* How much of something. done(amount, unit, slot) runs when it's confirmed.
   button: its words, or empty for "Log to Breakfast". note: words on top. fresh: the food is new, so say it's saved and offer to stop there. remove() adds a Remove button. edited(food) adds a link to the food's details. */
function openAmount(food, options) {
  const { amount, unit = "serving" } = options.amount == null ? startOf(food) : options;
  const { slot = "", button = "", back = null, more = "", note = "", fresh, done, remove, edited, meal, foodId = food.id } = options;
  // Ways to count it. Foods whose serving is just a weight are simply weighed, and "1 tablespoon" is a spoon rather than a serving.
  const weighed = isWeighed(food), own = servingSpoon(food);
  const units = [
    ...(weighed || own ? [] : [["serving", esc(servingName(food))]]),
    ...(spoonOf(food) ? [["tsp", "teaspoon"], ["tbsp", "tablespoon"]].map(([u, word]) => [u, `${word} <i>(${showAmount(round(unitSize(food, u), 1))} ${weightUnit(food)})</i>`]) : []),
    ...(food.grams ? [["g", weightUnit(food) === "ml" ? "ml" : "grams"]] : []),
  ];
  const chosen = unit !== "serving" ? unit : weighed ? "g" : own || "serving", first = unit === "serving" && weighed ? amount * food.grams : amount;
  screen({ food, done, remove, edited, foodId, meal, reopen: () => openAmount(food, options) });
  sheet(food.name, `${fresh ? `<p class="flag">Saved to your foods. Did you eat some? Log it here.</p>` : ""}${note ? `<p class="flag">${esc(note)}</p>` : ""}${food.brand || food.shop || cameFrom(food) ? `<p>${esc([food.brand, food.shop, cameFrom(food)].filter(Boolean).join(" · "))}</p>` : ""}${meal ? "" : triedFlag({ ...food, id: foodId })}
    <p class="live"><b id="n-kcal"></b>calories</p><dl class="mini" id="n-rest"></dl>
    <div class="step"><button data-do="less" aria-label="Less">${ICON.minus}</button><input id="amt" inputmode="decimal" autocomplete="off" value="${round(first, 2)}" aria-label="How much"><button data-do="more" aria-label="More">${ICON.plus}</button></div>
    ${units.length === 1 ? `<input type="radio" name="unit" value="${units[0][0]}" checked hidden><p class="lab" style="text-align:center">${units[0][1]}</p>`
    : `<div class="seg" style="--n:${units.length === 3 ? 3 : 2}" role="radiogroup" aria-label="Counted in">${units.map(([u, label]) => `<label><input type="radio" name="unit" value="${u}"${u === chosen ? " checked" : ""}><span>${label}</span></label>`).join("")}</div>`}
    <p class="lab" id="n-size" style="text-align:center" hidden></p>
    ${slot ? `<label class="f">${remove ? "Logged to" : "Log it to"}<select id="a-slot">${slotOptions(slot)}</select></label>` : ""}
    <p class="err" id="a-err" role="alert" hidden></p>${more}
    ${edited ? `<p style="padding-top:16px"><button class="txt" data-do="editFood">Edit this food's details</button></p>${spoonOf(food) || food.basic || String(foodId).startsWith("usda-") ? "" : `<p><button class="txt" data-do="editFood" data-spoon="1">Measure in teaspoons or tablespoons</button></p>`}` : ""}`,
  `${remove ? `<button class="txt bad" data-do="amountRemove" id="a-remove">Remove</button>` : ""}<button class="pri" data-do="amountDone" id="a-go">${button || `Log to ${esc(slotName(slot))}`}</button>${fresh ? `<button class="sec" data-do="close" id="a-not">Not now</button>` : ""}`, back);
  if (!button) $("a-go").dataset.follows = "slot";
  flow.unit = unitNow();
  setAmount(first);
  live();
}
// The box shows 2 decimals, but the full amount is kept until you type another: 50 g of a 300 g serving is 0.1667, not 0.17
function setAmount(n) { $("amt").value = round(n, 2); flow.exact = { shown: $("amt").value, n }; }
const amountNow = () => (flow.exact?.shown === $("amt").value ? flow.exact.n : num($("amt").value)) || 0;
const unitNow = () => document.querySelector("[name=unit]:checked")?.value || "serving";
function live() {
  const items = flow.meal ? timesMeal(flow.meal, amountNow()) : [{ ...flow.food, amount: amountNow(), unit: unitNow() }];
  $("n-kcal").textContent = show(total(items).kcal);
  $("n-rest").innerHTML = macroCells(items);
  // what it comes to, so nobody has to work it out: "2 tablespoons (32 g)", "0.25 scoop (7.5 g)". Not when the number and the word under it already say so
  const unit = unitNow(), n = amountNow(), spoons = /^t/.test(unit), more = unit === "serving" && n !== 1 && (flow.food.grams || servingName(flow.food).startsWith("×"));
  $("n-size").hidden = !n || !(spoons || more);
  $("n-size").textContent = $("n-size").hidden ? "" : spoons ? spoonText(flow.food, unit, n) : servingTimes(flow.food, n);
}

/* The food form: for typing in, checking what an AI read, and editing.
   onSave(food) decides what happens next. Without it, the food is saved and then after(food) runs.
   product: creating from a scan or Search online. missed: nothing looked like it, so there's a quiet way to say that it is one of yours. */
function openForm(food, { title = "Create food", id, photo, back = null, onSave, after = chooseNew, note = "", missed = false, product = !!flow?.code } = {}) {
  screen({ base: food, id, onSave, after, product, again: (now) => openForm(now, { title, id, photo, back, onSave, after, note, missed, product }) });
  const text = (key, label, value, more = "") => `<label class="f">${label}<input id="f-${key}" value="${esc(value)}" autocomplete="off" ${more}></label>`;
  const number = (key, label, value) => text(key, label, value, 'inputmode="decimal"');
  const site = siteOf(food.source), opens = startOf(food);
  // once it's known that the carbs are right as they are, there's nothing to ask: it only waits under More details, to be changed
  const asked = `<div id="f-inside" hidden>${kjHtml("f-in", food.fibreIn)}<div class="sum" id="f-counts" role="status"></div></div>`;
  sheet(title, `${photo ? `<img class="thumb" src="${photo}" alt="The photo you chose">` : ""}
    ${note ? `<p class="flag">${esc(note)}</p>` : ""}${triedFlag({ ...food, id })}${food.estimated ? `<p class="flag">These numbers are estimates. Check them before you save.</p>` : ""}
    ${site ? `<p class="flag">Found on <a href="${esc(food.source)}" target="_blank" rel="noopener">${esc(site.replace(/^world\./, ""))}</a>. Check it against the label. <button class="txt" data-do="editSource" id="f-relink">Change link</button></p>` : ""}
    ${missed ? `<p><button class="txt" data-do="oneOfMine" id="f-mine">It's one of my foods</button></p>` : ""}
    ${text("name", "Name", food.name)}${text("brand", "Brand, if any", food.brand)}${text("shop", "Bought at, if you like", food.shop, 'placeholder="Supermarket"')}
    ${text("serving", "One serving is", food.serving, 'placeholder="1 slice"')}
    <div class="two">${number("grams", "Size of that serving", food.grams)}<label class="f">In<select id="f-measure"><option value="g">grams</option><option value="ml"${weightUnit({ serving: "", ...food }) === "ml" ? " selected" : ""}>ml</option></select></label></div>
    <div class="two">${number("start", "Opens at", opens.amount)}<label class="f">In<select id="f-startin"><option value="${opens.unit}"></option></select></label></div>
    <div class="two">${number("kcal", "Calories", food.kcal)}<label class="f">In<select id="f-unit"><option value="kcal">calories</option><option>kJ</option></select></label></div>
    ${food.suggested != null && food.kcal == null ? `<div class="sum" id="f-estimate">From macros <button class="sec" data-do="useCalories">Use ${show(food.suggested)} calories</button></div>` : ""}
    <div class="two">${number("protein", "Protein, g", food.protein)}${number("fat", "Fat, g", food.fat)}${number("carbs", "Carbs, g", food.carbs)}${number("fibre", "Fibre, g", food.fibre)}</div>
    ${food.fibreIn === false ? "" : asked}
    <h3 class="lab">Teaspoons and tablespoons</h3>
    <div class="two">${number("tea", '1 teaspoon, <span class="u">g</span>', food.spoon && round(food.spoon / 3, 1))}${number("spoon", '1 tablespoon, <span class="u">g</span>', food.spoon)}</div>
    <div class="sum" id="f-size" role="status"></div>
    <button class="sec" data-do="askSpoon" id="f-ask">Check with ${S.ai?.name || "AI"}</button>
    <details><summary>More details</summary><div class="two">${number("sugar", "Sugar, g", food.sugar)}${number("satfat", "Saturated fat, g", food.satfat)}${number("sodium", "Sodium, mg", food.sodium)}</div>${food.fibreIn === false ? asked : ""}
      ${codeBox("barcode", "f", "Barcode", food.barcode)}${text("source", "Web link, where the numbers are from", food.source, 'inputmode="url" placeholder="https://"')}</details>
    ${id || food.basic ? `<p style="padding-top:12px"><button class="txt" data-do="shareFood" id="f-share">Share this food</button></p>${flow.from === "foods" ? `<p><button class="txt" data-do="noteFood" id="f-note">${triedOf(S.tried, { ...food, id: id || food.id }) ? "Change your note" : "Add a note"}</button></p>` : ""}` : ""}
    <p class="err" id="f-err" role="alert" hidden></p>`,
  `${id ? `<button class="txt bad" data-do="askDeleteFood" id="f-delete">Delete</button>` : ""}<button class="pri" data-do="saveForm">${onSave ? "Done" : "Save"}</button>`, back);
  $("f-start").dataset.auto = food.start ? "" : "1";
  fibreBox();
  startBox();
  spoonBoxes();
}

/* Whether the label counts the fibre in its carbs, asked as something anyone can see: see carbsOf() in foods.js. Only when there's fibre and the app can't tell by itself.
   It can be skipped: then the carbs count as typed, which can be too high but never too low. The boxes keep what the label prints; only what's counted changes */
const kjHtml = (name, fibreIn) => `<h3 class="lab">Can you see “kJ” on the label?</h3>
  <div class="seg" role="radiogroup" aria-label="Can you see kJ on the label?">${[["yes", "Yes", false], ["no", "No", true]].map(([value, words, is]) => `<label><input type="radio" name="${name}" value="${value}"${fibreIn === is ? " checked" : ""}>${words}</label>`).join("")}</div>`;
const fibreInNow = (name) => ({ yes: false, no: true })[document.querySelector(`[name="${name}"]:checked`)?.value] ?? null;
// What the form says so far. Whoever types the energy in kJ has seen it on the label
function fibreTyped() {
  const number = (key) => num($("f-" + key).value), food = { carbs: number("carbs"), fibre: number("fibre"), sugar: number("sugar") }, said = fibreInNow("f-in"), inKj = $("f-unit").value === "kJ";
  return { ...food, asks: asksFibre(food) && (said != null || !inKj), fibreIn: asksFibre(food) ? said ?? (inKj ? false : null) : null };
}
function fibreBox() {
  const food = fibreTyped();
  $("f-inside").hidden = !food.asks;
  paint($("f-counts"), food.fibreIn ? `<span>The app counts ${show(carbsOf(food))} g of carbs<small>The other ${show(food.fibre)} g is fibre. Your body uses very little of it as fuel.</small></span>` : "");
}

/* "Opens at": the amount already filled in when you log this food, in grams, ml or servings. The choices come from what the form
   says: servings unless the serving is just a weight, and g or ml once the size is known. Another unit keeps the same quantity.
   Until you type your own ("auto"), it's one serving. */
const formServing = () => { const serving = $("f-serving").value.trim(); return { serving, grams: num($("f-grams").value) || gramsIn(serving), liquid: $("f-measure").value === "ml" }; };
function startBox() {
  const box = $("f-start"), select = $("f-startin"), f = formServing(), was = select.dataset.unit || select.value;
  const units = [...(isWeighed(f) ? [] : [["serving", "servings"]]), ...(f.grams ? [["g", weightUnit(f) === "ml" ? "ml" : "grams"]] : [])];
  const now = units.some(([u]) => u === select.value) ? select.value : units[0][0];
  select.innerHTML = units.map(([u, word]) => `<option value="${u}"${u === now ? " selected" : ""}>${word}</option>`).join("");
  if (now !== was && !f.grams) box.dataset.auto = "1"; // the size was taken away, so grams mean nothing any more
  if (box.dataset.auto) box.value = now === "g" ? f.grams : 1;
  else if (now !== was && num(box.value)) box.value = now === "g" ? num(box.value) * f.grams : num(box.value) / f.grams;
  select.dataset.unit = now;
}
// The serving's words and its size say the same weight: changing one changes the other
function matchSize(from) {
  const f = formServing(), said = gramsIn(f.serving);
  if (from === "serving" && said) $("f-grams").value = said;
  else if (from === "grams" && num($("f-grams").value) && /^[\d.,]+\s*[a-z]+$/i.test(f.serving) && said) $("f-serving").value = `${num($("f-grams").value)} ${weightUnit({ ...f, liquid: false })}`;
}

/* The two spoon boxes in the food form. A tablespoon is always three teaspoons, so typing in one fills in the other.
   They fill themselves in when the answer is already known: 5 ml and 15 ml for anything in ml, or a serving that is
   itself a spoon. "auto" marks those, so they follow the form and are never saved as your own numbers.
   from: the box being changed ("tea", "spoon" or "measure"), or nothing when only the serving changed. */
function spoonBoxes(from) {
  const tea = $("f-tea"), table = $("f-spoon"), serving = $("f-serving").value, ml = $("f-measure").value === "ml";
  const set = (size) => { table.value = size ? round(size, 1) : ""; tea.value = size ? round(size / 3, 1) : ""; };
  const fixed = spoonInServing({ serving, grams: num($("f-grams").value) || gramsIn(serving) }), known = fixed || (ml ? 15 : 0);
  if (from === "tea") table.value = num(tea.value) ? scaledBy(num(tea.value), 3) : "";
  else if (from === "spoon") tea.value = num(table.value) ? round(num(table.value) / 3, 1) : "";
  else if (fixed || from === "measure" || table.dataset.auto || !table.value) { set(known); table.dataset.auto = known ? "1" : ""; }
  if (from === "tea" || from === "spoon") table.dataset.auto = "";
  tea.readOnly = table.readOnly = !!fixed;
  for (const u of document.querySelectorAll("#sh-b .u")) u.textContent = ml ? "ml" : "g";

  // the line under the boxes: what is already known, or what the AI found. Using its figure is up to you.
  const { found, note } = flow.size || {}, auto = table.dataset.auto;
  $("f-ask").hidden = !S.ai || ml || !!fixed;
  const text = fixed ? "Worked out from your serving." : ml ? (auto ? "1 teaspoon is 5 ml and 1 tablespoon is 15 ml." : "")
    : found ? `1 tablespoon (15 ml) of ${found.name} weighs about ${showAmount(found.grams)} g. 1 teaspoon (5 ml) is about ${showAmount(round(found.grams / 3, 1))} g.` : note || "";
  const about = !found || fixed || ml ? "" : `<small>${found.site ? `From <a href="${esc(found.source)}" target="_blank" rel="noopener">${esc(found.site)}</a>` : "A typical weight, for a level spoon"}</small>`;
  paint($("f-size"), text && `<span>${esc(text)}${about}</span>${about && num(table.value) !== found.grams ? `<button class="sec" data-do="useSpoon" id="f-use">Use ${showAmount(found.grams)} g</button>` : ""}`);
}
function spoonStatus(size, busy = false) {
  flow.size = size;
  $("f-ask").disabled = busy;
  $("f-ask").textContent = busy ? "Checking…" : `Check with ${S.ai.name}`;
  spoonBoxes();
}
// "example.com" from a web address, or empty when it isn't one
const siteOf = (address) => { try { return /^https?:/.test(address) ? new URL(address).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };
// A food's details as typed so far, to come back to after another screen
const formNow = () => ({ ...pick(flow.base, ["id", "basic"]), ...readForm() });
// Keep the actual controls while the scanner or food list is open. Reading them for saving would convert kJ and lose unfinished numbers.
function keepForm() {
  const form = { ...flow, stop: null }, back = goBack, title = $("sh-t").textContent, foot = $("sh-f").innerHTML;
  const body = [...$("sh-b").childNodes], top = $("sh-b").scrollTop;
  return () => {
    screen(form);
    sheet(title, "", foot, back);
    $("sh-b").replaceChildren(...body);
    if ($("f-ask")?.disabled) spoonStatus({}); // leaving the form cancelled the check
    $("sh-b").scrollTop = top;
  };
}
function readForm() {
  const text = (key) => $("f-" + key).value.trim(), number = (key) => num(text(key));
  const link = text("source"), energy = number("kcal"), serving = text("serving") || "1 serving", size = formServing(), inGrams = $("f-startin").value === "g", start = $("f-start").dataset.auto ? null : (number("start") || 0) / (inGrams ? size.grams : 1);
  return {
    source: link && !/^https?:\/\//i.test(link) ? "https://" + link : link, barcode: text("barcode").replace(/\D/g, ""), name: text("name"), brand: text("brand"), shop: text("shop"), serving: spellSpoons(serving),
    grams: number("grams") || gramsIn(serving), liquid: $("f-measure").value === "ml" || null, spoon: ($("f-spoon").dataset.auto ? null : number("spoon")) || null,
    kcal: energy == null ? null : $("f-unit").value === "kJ" ? energy / KJ_PER_KCAL : energy,
    ...Object.fromEntries(NUTRIENTS.slice(1).map((k) => [k, number(k)])), fibreIn: fibreTyped().fibreIn,
    start: start > 0 && start !== 1 ? start : null, startIn: inGrams && !isWeighed(size) ? "g" : null,
  };
}

/* The meal being made or edited: your own name for it, an optional folder, and its foods */
// The top of the sheet never scrolls away, so it says which meal this is: similar ones are easy to mix up
const mealTitle = ({ id, name }) => `${id ? "Edit" : "Create"} ${name.trim() || "meal"}`;
// Save makes way while you choose foods. Delete is on the left, as in every sheet: Cancel and "Yes, delete" are on the right, so it's never where they are
const mealFoot = ({ picked, draft }) => (picked ? `<button class="pri" data-do="dropItems" id="m-drop">Remove ${plural(picked.size, "food")}</button><button class="txt" data-do="unpickItems" id="m-unpick">Cancel</button>`
  : `${draft.id ? `<button class="txt bad" data-do="askDeleteMeal" id="m-delete">Delete</button>` : ""}<button class="pri" data-do="saveMeal">Save meal</button>`);
// side: which way a food was swiped off, -1 for the left. Undo then brings it back from there
function dropItems(gone, side) {
  const { draft } = flow, { items } = draft, before = [...items], again = () => redraw($("sh-b"), () => openMeal());
  items.splice(0, items.length, ...items.filter((e) => !gone.has(e)));
  again();
  toast(`${gone.size === 1 ? [...gone][0].name : plural(gone.size, "food")} removed`, "Undo", () => {
    items.splice(0, items.length, ...before);
    draft.seen = before; // the last one coming back isn't new, so the list stays where you are
    if (flow?.draft !== draft || !$("m-name")) return;
    if (side) for (const e of gone) coming.set(e, side);
    again();
  });
}
function openMeal(picked = null) {
  screen({ picked });
  const { draft } = flow, { seen } = draft, last = draft.items.at(-1), sum = total(draft.items), origin = flow.origin === "diary" ? () => { flow = { from: "diary", slot: flow.slot, chosen: flow.chosen }; openList(); } : null;
  sheet(mealTitle(draft), `<label class="f" style="padding:0">Meal name<input id="m-name" value="${esc(draft.name)}" autocomplete="off" placeholder="Quick lunch"></label>
    <label class="f">Folder<select id="m-folder"><option value="">No folder</option>${folderOptions(draft.folder)}<option value="+">Create folder…</option></select></label>
    ${draft.items.length ? `<p class="live" style="padding-top:20px"><b>${show(sum.kcal)}</b>calories</p><dl class="mini" style="padding:0">${macroCells(draft.items)}</dl>` : ""}
    <h3 class="lab">Foods</h3>${draft.items.length ? "" : `<p style="padding-bottom:12px">Add everything that goes into this meal.</p>`}
    <ul class="inmeal">${draft.items.map((e, i) => `<li>${draft.items.length > 1 && !picked ? gripHtml(`m-grip-${i}`, esc(e.name), `data-i="${i}"`) : ""}<button class="row" ${picked ? `data-do="pickItem" aria-pressed="${picked.has(e)}"` : 'data-do="item"'} data-i="${i}"><span>${esc(e.name)}<small>${brandAnd(e)}</small></span><b>${show(total([e]).kcal)}</b></button></li>`).join("")}</ul>
    <div class="acts"><button class="sec" data-do="addItem">${ICON.plus}Add a food</button>${!draft.items.length && S.day?.entries.length ? `<button class="sec" data-do="fromDiary" id="m-diary">Choose from your diary</button>` : ""}${draft.items.length ? `<button class="txt" data-do="shareMeal" id="m-share">Share this meal</button>` : ""}</div>
    <p class="err" id="m-err" role="alert" hidden></p>`, mealFoot(flow), origin);
  document.querySelectorAll(".inmeal > li").forEach((li, i) => { li.item = draft.items[i]; }); // which food it is, whatever its place becomes
  draft.seen = [...draft.items];
  $("sh-b").scrollTop = seen && last && !seen.includes(last) ? 1e6 : draft.at || 0; // what you just added is at the end. Otherwise you're back where you were
}
// Puts one food in another place in the meal
function moveFood(i, to) {
  const { items } = flow.draft;
  to = Math.max(0, Math.min(items.length - 1, to));
  if (to === i) return;
  items.splice(to, 0, ...items.splice(i, 1));
  openMeal();
  $(`m-grip-${to}`).focus({ preventScroll: true });
}
// Everything about a meal that can be changed, as one text, to tell whether anything was
const mealNow = ({ name, folder, items }) => JSON.stringify([name, folder || "", items.map((i) => [i.food, i.name, i.amount, i.unit])]);
function makeMeal(draft) {
  const origin = flow?.from === "diary" ? "diary" : "";
  flow = { from: "meal", slot: flow?.slot || slotNow(), chosen: flow?.chosen, origin, draft: { name: "", folder: "", items: [], ...draft } };
  if (draft.id) flow.was = mealNow(flow.draft); // a saved meal, closed as it was, needs no warning
  openMeal();
}

/* The lists of names you can change: eating categories, and the reasons in Tried. Rename, add, drag or remove, and nothing
   changes until Save. A name keeps its id, and a removed one is only marked as gone, so what already uses it stays as it was. */
const LISTS = {
  slots: { title: "Eating categories", first: SLOTS, hint: "Protein snack", add: "Add a category", note: "A new name also shows on past days. Removing a category keeps everything you've logged in it." },
  reasons: { title: "Reasons", first: REASONS, hint: "Too sweet", add: "Add a reason", note: "A new name also shows in your earlier notes. Removing a reason keeps it on the notes that have it." },
};
const namesFor = (kind, saved) => { const list = ownNames(saved, LISTS[kind].first, MINE[kind]); return list.some((s) => !s.gone) ? list : LISTS[kind].first; };
function openNames(kind, names, back = null) {
  screen({ names, kind });
  const live = names.filter((s) => !s.gone), { title, hint, add, note } = LISTS[kind];
  sheet(title, `<ul class="names">${live.map((s) => { const i = names.indexOf(s), name = esc(s.name || "this one"); return `<li>${live.length > 1 ? gripHtml(`e-grip-${i}`, name, `data-i="${i}"`) : "<span></span>"}<input class="box" data-name-at="${i}" id="e-name-${i}" value="${esc(s.name)}" maxlength="30" autocomplete="off" aria-label="Name" placeholder="${hint}">
      ${live.length > 1 ? `<button data-do="nameDrop" data-i="${i}" aria-label="Remove ${name}">${ICON.cross}</button>` : ""}</li>`; }).join("")}</ul>
    <button class="sec" data-do="addName" id="s-add" style="margin-top:10px">${ICON.plus}${add}</button>
    <p style="padding-top:14px"><small>${note}</small></p>
    <p class="err" id="s-err" role="alert" hidden></p>`, `<button class="pri" data-do="saveNames">Save</button>`, back);
}

// Puts one name in another place among the ones that show. Removed ones stay where they are in the list
function moveName(i, to) {
  const { kind, names } = flow, spots = names.flatMap((s, n) => (s.gone ? [] : [n])), live = spots.map((n) => names[n]), at = spots.indexOf(i);
  to = Math.max(0, Math.min(live.length - 1, to));
  if (to === at) return;
  const [one] = live.splice(at, 1), top = $("sh-b").scrollTop;
  live.splice(to, 0, one);
  spots.forEach((n, k) => { names[n] = live[k]; });
  openNames(kind, names, goBack);
  $("sh-b").scrollTop = top;
  $(`e-grip-${spots[to]}`).focus({ preventScroll: true });
}
// Puts a folder or a meal in another place among the ones beside it
function moveSaved(id, to) {
  const here = folderOf({ folder: S.folder }, "folder"), ids = (folderById(id) ? foldersIn : mealsIn)(here).map((o) => o.id), at = ids.indexOf(id);
  to = Math.max(0, Math.min(ids.length - 1, to));
  if (at < 0 || to === at) return;
  ids.splice(to, 0, ...ids.splice(at, 1));
  putOrder([...S.order.filter((x) => !ids.includes(x)), ...ids]);
  $(`l-grip-${id}`)?.focus({ preventScroll: true });
}
const moveRow = (grip, to) => (grip.dataset.saved ? moveSaved(grip.dataset.saved, to) : (grip.closest(".inmeal") ? moveFood : moveName)(Number(grip.dataset.i), to));
/* Dragging by the dots, for names, for the foods in a meal, and for folders and meals in the Foods tab. The row follows the finger and the others make room. Letting go puts it there.
   A long name makes a taller row, so each one makes room once the dragged row has covered half of it */
function dragRow(grip, e) {
  const li = grip.closest("li"), rows = [...li.parentNode.children], from = rows.indexOf(li), inSheet = grip.closest("#sh-b"), view = inSheet || document.scrollingElement, scrolled = view.scrollTop, start = e.clientY;
  const places = rows.map((row) => row.getBoundingClientRect()), mine = places[from], middle = ({ top, bottom }) => (top + bottom) / 2;
  let y = start, to = from, frame;
  const follow = () => {
    const { top, bottom } = inSheet ? view.getBoundingClientRect() : { top: 0, bottom: $("tabs").getBoundingClientRect().top };
    if (y < top + 40) view.scrollTop -= 6; else if (y > bottom - 40) view.scrollTop += 6; // a long list moves along
    const by = Math.max(places[0].top - mine.top, Math.min(places.at(-1).bottom - mine.bottom, y - start + view.scrollTop - scrolled));
    to = from + places.filter((p, n) => n > from && mine.bottom + by > middle(p)).length - places.filter((p, n) => n < from && mine.top + by < middle(p)).length;
    rows.forEach((row, n) => { row.style.transform = `translateY(${row === li ? by : n > from && n <= to ? -mine.height : n < from && n >= to ? mine.height : 0}px)`; });
    frame = requestAnimationFrame(follow);
  };
  const stop = new AbortController(), listen = (name, run) => grip.addEventListener(name, run, { signal: stop.signal });
  const end = (keep) => { stop.abort(); cancelAnimationFrame(frame); li.classList.remove("held"); rows.forEach((row) => { row.style.transform = ""; }); if (keep && li.isConnected) moveRow(grip, to); };
  e.preventDefault();
  grip.setPointerCapture(e.pointerId);
  li.classList.add("held");
  listen("pointermove", (m) => { y = m.clientY; });
  listen("pointerup", () => end(true));
  listen("pointercancel", () => end(false));
  follow();
}

// A folder's name and what it sits inside. saved(id) runs after it's saved.
function openFolderForm(folder, saved, back) {
  screen({ folder, saved });
  sheet(folder.id ? "Edit folder" : "Create folder", `<label class="f" style="padding:0">Folder name<input id="d-name" value="${esc(folder.name)}" autocomplete="off" placeholder="Keto meals"></label>
    ${S.folders.length > (folder.id ? 1 : 0) ? `<label class="f">Inside<select id="d-parent"><option value="">Nothing, it's a main folder</option>${folderOptions(folder.parent, folder.id)}</select></label>` : ""}
    ${folder.id ? `<p style="padding-top:12px">If you remove it, its meals stay.</p>` : ""}<p class="err" id="d-err" role="alert" hidden></p>`, `${folder.id ? `<button class="txt bad" data-do="removeFolder" id="d-remove">Remove</button>` : ""}<button class="pri" data-do="saveFolder">Save folder</button>`, back, "short");
  $("d-name").focus();
}

/* ---------- Making a new food ---------- */

// Every way to make one, on one screen. The photo buttons only show when an AI that can read them is connected.
// note says why a scanned barcode ended up here.
function openNew(note = "") {
  screen({ ways: true, here: () => openNew(note) });
  const { code } = flow, camera = !!S.ai?.photos, scan = ON_PHONE && !code;
  const input = (id, more) => `<input class="file" type="file" id="${id}" ${more}>`;
  // the first way there is becomes the main button
  const [main, ...others] = [scan && ((look) => `<button class="${look}" data-do="scan" id="new-scan">${ICON.scan}Scan a barcode</button>`),
    camera && ((look) => `<label class="${look}">${ICON.camera}Take a photo${input("shoot", 'accept="image/*" capture="environment"')}</label>`),
    camera && (() => `<label class="sec">Choose from your photos${input("choose", `accept="image/jpeg,image/png,image/webp,image/gif"${S.ai.photos > 1 ? " multiple" : ""}`)}</label><small>A nutrition label, your plate, or a screenshot from another food app. ${S.ai.name} fills in the form.</small>`),
    (look) => `<button class="${look}" data-do="typeIn" id="new-type">${ICON.pencil}Type it in</button>`,
    () => `<button class="sec" data-do="paste" id="new-paste">${ICON.paste}Paste text</button>`].filter(Boolean);
  sheet("Create food", `${code ? `<p class="flag">${note} Save the food here once, and next time its barcode finds it.</p>` : ""}
    <p>This keeps a food in your list. Log it when you eat it.</p>
    <div class="new">${code && S.foods?.length ? `<button class="sec" data-do="oneOfMine" id="new-mine">${ICON.search}It's one of my foods</button>` : ""}${others.map((way) => way("sec")).join("")}</div>
    <p class="err" id="p-err" role="alert" hidden></p>`, main("pri"), toList(), "short");
}

/* Scanning: looks in your own foods first, then in Open Food Facts. A barcode can also be typed. */
function openScan() { openCamera(flow?.ways ? openNew : toList()); }
// got(code): for a Barcode box, which only wants the number
function openCamera(back, got) {
  screen(got ? { got } : { code: "" });
  sheet("Scan a barcode", `<div class="cam" id="cam-box"><video id="cam" playsinline muted></video></div><p id="cam-note" role="status">Point the camera at the barcode.</p>
    <label class="f">Or type the number under it<input id="code" inputmode="numeric" autocomplete="off"></label>
    <p class="err" id="c-err" role="alert" hidden></p>`, `<button class="pri" data-do="typedCode">${got ? "Use barcode" : "Find it"}</button>`, back);
  const mine = flow, stopper = new AbortController();
  mine.stop = () => stopper.abort(); // leaving this screen turns the camera off
  watchForBarcode($("cam"), stopper.signal).then((code) => { navigator.vibrate?.(60); if (flow === mine) findCode(code); }, (e) => {
    if (flow !== mine) return;
    $("cam-box").hidden = true;
    $("cam-note").textContent = e?.code === "unsupported" ? "This browser can't scan barcodes. Type the number instead." : "The camera isn't available. Allow it for this app in your settings, or type the number instead.";
  });
}
const withCode = (code) => byUsed(S.foods).find((f) => sameBarcode(f.barcode, code)); // two shops can sell the same one: the last used
async function findCode(code) {
  if (flow.got) return flow.got(code);
  if (flow.from === "tried") return findTried(code);
  const own = withCode(code);
  if (own) return known(own);
  const food = await online("Looking it up", openScan, (signal) => foodByBarcode(code, signal), { code });
  if (food !== undefined) meet(code, food, openScan, true); // undefined: you left, or it couldn't be reached
}
// One of your foods. What comes next depends on where you are: how much, to log it or for a meal, or its details in Foods
const known = (food, back, note) => (flow.from === "foods" ? openForm(food, { title: "Edit food", id: food.id, back, note }) : choose(food, false, back, note));
/* A product with a barcode that none of your foods has. food: what Open Food Facts knows, or null. When one of yours looks like it, it asks first, because saving it again
   would make a second one. scanned: the barcode was read from your pack, and not only found in a search */
function meet(code, food, back, scanned = false) {
  const likely = food ? lookAlikes(food, S.foods) : [];
  const create = (from, missed) => {
    if (food?.kcal != null || food?.suggested != null) return openForm(food, { title: "Check the details", back: from, missed, product: true });
    if (food) flow.q = food.name; // "Type it in" starts from this name
    openNew(food ? "Open Food Facts knows this product, but not its nutrition." : "That barcode isn't in Open Food Facts yet.");
  };
  const ask = { code, scanned, likely, back, none: () => create(() => openMatch(ask)) };
  if (likely.length) openMatch(ask); else create(back, scanned && S.foods.length > 0);
}
/* Which of your foods is it? Tapping one gives it the barcode and nothing else, so what Open Food Facts says never replaces your numbers.
   ask: {code, scanned, likely, back, none}, as in meet(). Without none() you said yourself that it's one of yours, so it only asks which */
function openMatch(ask) {
  const { scanned, back, none } = ask;
  screen({ ask });
  limit = 60;
  sheet(none ? "Is it one of your foods?" : "Which food is it?", `<p>${!none ? "Tap it, and next time scanning finds it." : scanned ? "This barcode is new here. Tap the food, and next time scanning finds it." : "You may have this one already. Tap it to use yours."}</p>
    <div class="find" style="margin-top:12px">${ICON.search}<input id="is-q" type="search" placeholder="Search your foods" aria-label="Search your foods" autocomplete="off" enterkeyhint="search"></div>
    <div id="is-found"></div>`, none ? `<button class="sec" data-do="noneOfMine" id="is-none">No, create food</button>` : "", back);
  draw();
}
function matchHtml(typed) {
  const q = typed.trim(), { likely } = flow.ask, looks = new Set(likely.map((f) => f.id)), mine = new Set(S.foods.map((f) => f.id));
  const row = (f) => `<li><button class="row" data-do="thisOne" data-id="${esc(f.id)}" id="is-${esc(f.id)}"><span>${esc(f.name)}<small>${esc([f.brand, f.shop, servingText(f), cameFrom(f)].filter(Boolean).join(" · "))}</small></span><b>${show(f.kcal)}${macroShort(f)}</b></button></li>`;
  const part = (title, list) => (list.length ? `${headed(title)}<ul>${list.slice(0, limit).map(row).join("")}</ul>${list.length > limit ? `<button class="txt" data-do="showMore" id="is-more">Show more</button>` : ""}` : "");
  if (!q) return part("Looks like", likely) + part(likely.length ? "Your other foods" : "Your foods", byUsed(S.foods).filter((f) => !looks.has(f.id)));
  return part("Yours", search(S.foods, q)) + part("Everyday foods", search(STARTERS.filter((f) => !mine.has(f.id)), q).slice(0, 15)) || `<p class="note">Nothing matches “${esc(q)}”.</p>`;
}
// Asks Open Food Facts, with a waiting screen meanwhile. Gives back undefined when you left, or when it couldn't be reached.
async function online(title, back, work, extra) {
  waiting(title, "", back, "Asking Open Food Facts.");
  Object.assign(flow, extra);
  const mine = flow, stopper = new AbortController();
  mine.stop = () => stopper.abort();
  try {
    const found = await work(stopper.signal);
    if (flow === mine) return (mine.stop = null), found;
  } catch (e) {
    if (flow !== mine || e?.code === "cancelled") return;
    const why = e?.code === "offline" ? "You're offline, so it can't be looked up online." : "Open Food Facts isn't answering just now.";
    if (flow.code) openNew(why); else { back(); toast(why); }
  }
}
function openFound(q, found) {
  screen({ q, found });
  const row = (f) => `<li><button class="row" data-do="onlineFood" data-code="${esc(f.code)}"><span>${esc(f.name)}<small>${esc(f.about)}</small></span>${ICON.right}</button></li>`;
  sheet(`“${q}” online`, `<p>From Open Food Facts, a free database anyone can add to.</p><ul style="padding-top:12px">${found.map(row).join("")}</ul>`, "", toList());
}

/* ---------- Sharing a food or a meal: see share.js ---------- */
const ON_WEB = /^https?:$/.test(location.protocol); // opened from a folder, there is no address to send
function openShare(title, items, meal, back) {
  const code = makeCode(items, meal), sum = total(items.map(({ food, ...at }) => ({ ...food, ...at }))), link = ON_WEB ? `${location.origin}${location.pathname}#${code}` : "";
  const text = `${title}: ${show(sum.kcal)} calories, protein ${show(sum.protein)} g, carbs ${show(sum.carbs)} g, fat ${show(sum.fat)} g${meal ? "" : ` in ${servingText(items[0].food)}`}\n${link || code}`;
  const copy = (look) => `<button class="${look}" data-do="copyShare" data-what="code" id="s-code">Copy the code</button>`;
  screen({ code: "", share: { text, link, code } });
  sheet(`Share ${title}`, `<p>Whoever opens the link, or pastes the code into their own food log, gets ${meal ? "this meal and its foods" : "all its details"}. Nothing else of yours is in it.</p>
    ${link || navigator.share ? `<div class="new">${link ? `<button class="sec" data-do="copyShare" data-what="link" id="s-link">Copy the link</button>` : ""}${navigator.share ? copy("sec") : ""}</div>` : ""}
    <label class="f">The code<textarea id="s-text" rows="4" readonly>${esc(code)}</textarea></label>`, navigator.share ? `<button class="pri" data-do="sendShare">Send it to someone</button>` : copy("pri"), back, "short");
}
const SHARE_ERRORS = { damaged: "That code isn't complete. Copy the whole of it and try again.", newer: "That code is from a newer version of the app. Update yours first." };
// A code or link from someone else. Nothing is saved until you say so. False when the text has no code in it
function openShared(text, back = null) {
  const got = readCode(text);
  if (!got) return false;
  if (got.error) return toast(SHARE_ERRORS[got.error]), true;
  if (got.meal) openReview({ found: got.items.map((item) => ({ ...item, on: true })), together: flow?.from !== "meal", name: got.meal, back });
  else {
    const { food } = got.items[0], mine = S.foods?.find((f) => sameFood(f, food));
    const same = mine && NUTRIENTS.every((k) => (mine[k] ?? null) === (food[k] ?? null));
    openForm(food, { title: "Shared with you", back, note: !mine ? "" : same ? "You already have this one, with the same numbers." : "You already have this one with other numbers. Saving replaces yours." });
  }
  return true;
}
// The app was opened from a link: the code is after the #. It's taken off the address, so a reload doesn't ask again
function openLink() {
  if (!/#FL\d+-/.test(location.hash)) return;
  const { hash } = location;
  history.replaceState(null, "", location.pathname + location.search);
  if ($("sheet").open) closeSheet();
  S.tab = "foods";
  flow = { from: "foods" };
  draw();
  openShared(hash);
}

/* ---------- Tried: products and whether to buy them again. Never leaves this phone, except in your own backup ---------- */

const triedPage = () => `<div style="padding-top:16px"><div class="find">${ICON.search}<input id="tr-q" type="search" placeholder="Search your notes" aria-label="Search what you've tried" autocomplete="off" enterkeyhint="search">${ON_PHONE ? `<button data-do="scan" id="tr-scan" aria-label="Scan a barcode">${ICON.scan}</button>` : ""}</div><div id="tr-found"></div></div>`;
function triedHtml(typed) {
  const q = typed.trim(), list = searchTried(S.tried, q, S.reasons);
  const row = (t) => `<li><button class="row" data-do="editTried" data-id="${esc(t.id)}" id="tr-${esc(t.id)}"><span>${esc(t.name)}<small>${esc([t.brand, t.shop].filter(Boolean).join(" · "))}</small><small class="${t.again}">${esc([againText(t), whyText(t, S.reasons)].filter(Boolean).join(" · "))}</small>${t.note ? `<small>${esc(t.note)}</small>` : ""}</span>${ICON.right}</button></li>`;
  if (!q) return list.length ? `<h3 class="lab">${sortHtml("tr", S.sortTried)}</h3><ul>${(S.sortTried === "name" ? [...list].sort(byName) : list).map(row).join("")}</ul>` : `<p class="note">Note a product that didn't suit you, such as “makes me bloated”. Next time you're in the shop, search${ON_PHONE ? " or scan" : ""} it here first.</p>`;
  // one of your foods can be noted without typing it again
  const foods = search(S.foods || [], q).filter((f) => !triedOf(S.tried, f)).slice(0, 10);
  return `<p class="miss">Not here yet? <button class="txt" data-do="newTried" id="tr-new">Add “${esc(q)}”</button></p>${list.length ? `<ul>${list.map(row).join("")}</ul>` : `<p class="note">You have no note about “${esc(q)}”.</p>`}
    ${foods.length ? `<h3 class="lab">Add a note to one of your foods</h3><ul>${foods.map((f) => `<li><button class="row" data-do="noteFood" data-id="${esc(f.id)}"><span>${esc(f.name)}<small>${esc([f.brand, f.shop].filter(Boolean).join(" · "))}</small></span>${ICON.plus}</button></li>`).join("")}</ul>` : ""}`;
}
// What you noted about a food, shown where you log or edit it
function triedFlag(food) {
  const t = food.name || food.barcode ? triedOf(S.tried, food) : null;
  return t ? `<p class="flag"><b class="${t.again}">${againText(t)}</b>${esc([whyText(t, S.reasons), t.note].filter(Boolean).map((s) => ` · ${s}`).join(""))}</p>` : "";
}
function openTried(t, back = null) {
  screen({ tried: t });
  const text = (key, label, value, more = "") => `<label class="f">${label}<input id="y-${key}" value="${esc(value)}" autocomplete="off" ${more}></label>`;
  sheet(t.id ? "Your note" : "A product you tried", `${text("name", "Product and flavour", t.name, 'placeholder="Protein bar, Vanilla"')}<ul id="y-found"></ul>${text("brand", "Brand, if any", t.brand)}
    <div class="seg" style="--n:3" role="radiogroup" aria-label="Buy it again?">${AGAIN.map(([k, words]) => `<label><input type="radio" name="again" value="${k}"${k === t.again ? " checked" : ""}>${words}</label>`).join("")}</div>
    <h3 class="lab">Why? Tick any</h3><div class="seg any" role="group" aria-label="Why">${S.reasons.map(({ id, name, gone }) => { const on = (t.why || "").split(" ").includes(id); return gone && !on ? "" : `<label><input type="checkbox" name="why" value="${esc(id)}"${on ? " checked" : ""}>${esc(name)}</label>`; }).join("")}</div>
    <p class="miss"><button class="txt" data-do="editReasons" id="y-reasons">Add or rename reasons</button></p>
    <label class="f">Note<textarea id="y-note" rows="2">${esc(t.note)}</textarea></label>${text("shop", "Bought at, if you like", t.shop)}${codeBox("barcode", "y", "Barcode, if you like", t.barcode)}
    <p class="err" id="y-err" role="alert" hidden></p>`, `${t.id ? `<button class="txt bad" data-do="deleteTried" id="y-delete">Delete</button>` : ""}<button class="pri" data-do="saveTried">Save note</button>`, back);
}
function readTried() {
  const text = (key) => $("y-" + key).value.trim();
  return { ...pick({ ...flow.tried, name: text("name"), brand: text("brand"), shop: text("shop"), barcode: text("barcode").replace(/\D/g, ""), note: text("note"), why: [...document.querySelectorAll("[name=why]:checked")].map((x) => x.value).join(" ") },
    ["id", "name", "brand", "shop", "barcode", "food", "why", "note"]), again: document.querySelector("[name=again]:checked")?.value };
}
// While you type the name of a new one, your own foods are offered, so the brand and shop fill themselves in
function offerFoods() {
  const q = $("y-name").value.trim(), list = flow.tried.id || q.length < 2 ? [] : search(S.foods || [], q).slice(0, 4);
  paint($("y-found"), list.map((f) => `<li><button class="row" data-do="pickTried" data-id="${esc(f.id)}"><span>${esc(f.name)}<small>${esc([f.brand, f.shop].filter(Boolean).join(" · "))}</small></span>${ICON.plus}</button></li>`).join(""));
}
const noteAbout = (food, back) => openTried(triedOf(S.tried, food) || { ...pick(food, ["name", "brand", "shop", "barcode"]), food: food.id }, back);
// A barcode scanned in Tried: your note about it, or a new one with its name filled in
async function findTried(code) {
  const known = S.tried.find((t) => sameBarcode(t.barcode, code)), own = withCode(code);
  if (known || own) return known ? openTried(known, openScan) : noteAbout(own, openScan);
  const blank = () => openTried({ barcode: code }, openScan);
  const found = await online("Looking it up", blank, (signal) => foodByBarcode(code, signal)); // with no connection you type the name
  if (found !== undefined) noteAbout({ ...pick(found || {}, ["name", "brand"]), barcode: code }, openScan);
}
// Changes to the list wait their turn and start from the latest saved copy, like changeDay()
let triedQueue = Promise.resolve();
const changeTried = (change) => (triedQueue = triedQueue.then(() => save(async () => S.store.putOne("tried", { list: change((await S.store.one("tried")).list || []) }))));

/* ---------- Reading food with AI: only reached when one is connected ---------- */

// Phone photos are 5 to 10 MB. 1,600 pixels is plenty to read a label and uploads in a moment.
async function shrink(file) {
  try {
    const image = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * k);
    canvas.height = Math.round(image.height * k);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((done) => canvas.toBlob((blob) => done(blob || file), "image/jpeg", 0.85));
  } catch { return file; } // an image this browser can't open goes as it is, and the AI says if it can't read it
}

async function readPhotos(files) {
  if (!files.length) return;
  const photo = URL.createObjectURL(files[0]);
  waiting("Reading your photo", photo, openNew);
  const mine = flow, images = await Promise.all(files.slice(0, S.ai.photos).map(shrink));
  if (flow !== mine) return; // the sheet was closed while waiting
  ask(ASK_PHOTO, { images }, { photo, back: openNew, failed: (why) => { openNew(); fail("p-err", why); } });
}

function waiting(title, photo, back, who = `${S.ai?.name} is working on it. This can take up to a minute.`) {
  screen();
  sheet(title, `${photo ? `<img class="thumb" src="${photo}" alt="The photo you chose">` : ""}<div class="wait" role="status"><i></i><p>${who}</p></div>`, `<button class="sec" data-do="back">Stop</button>`, back);
}

// Asks the AI, then opens the form with what came back. Leaving the screen or pressing Stop cancels the request.
async function ask(prompt, options, { photo, back, failed }) {
  const stopper = new AbortController(), mine = flow;
  mine.stop = () => stopper.abort();
  let list = [], why = AI_NOTHING;
  try {
    const reply = await S.ai.json(prompt, { ...options, signal: stopper.signal });
    list = (Array.isArray(reply) ? reply : Array.isArray(reply?.foods) ? reply.foods : [reply]).map(tidyFood).filter(Boolean);
  } catch (e) {
    if (e?.code === "cancelled" && flow === mine) return back();
    if (e?.code === "invalid_json") list = parseFoods(e.text || ""); // it answered in words or a table instead
    else why = aiError(e, "Something went wrong while reading it. Try again.");
  }
  if (flow !== mine || stopper.signal.aborted) return;
  mine.stop = null;
  if (list.length) review(list, { photo, back }); else failed(why);
}

// One food opens the form. Several open a list you can untick, fix, and save together as a meal.
function review(list, { photo, back }) {
  if (list.length === 1 && flow.code) list[0].barcode = flow.code; // it was made for a barcode nobody knew
  if (list.length === 1) openForm(list[0], { title: "Check the details", photo, back });
  else openReview({ found: list.map((food) => ({ food, on: true })), together: false, name: "", back });
}
function openReview(r) {
  screen({ review: r });
  sheet(`${plural(r.found.length, "food")} found`, `<p>Untick any you don't want.</p><ul style="padding-top:10px">${r.found.map(({ food, on, amount, unit }, i) =>
    `<li class="tick"><input type="checkbox" id="r-${i}" data-i="${i}"${on ? " checked" : ""}><label for="r-${i}">${esc(food.name || "No name yet")}<small>${esc(amount ? amountText({ ...food, amount, unit }) : servingText(food))} · ${show(amount ? total([{ ...food, amount, unit }]).kcal : food.kcal)} calories</small></label><button class="txt" data-do="fix" data-i="${i}">Edit</button></li>`).join("")}</ul>
    ${flow.from === "meal" ? "" : `<label class="chk"><input type="checkbox" id="together"${r.together ? " checked" : ""}>Also save them together as a meal</label>
    <label class="f" id="r-wrap"${r.together ? "" : " hidden"}>Meal name<input id="r-name" value="${esc(r.name)}" autocomplete="off" placeholder="Wednesday lunch"></label>`}
    ${r.found.some(({ food }) => noFibreYet(food)) ? kjHtml("r-in", r.fibreIn) : ""}
    <p class="err" id="r-err" role="alert" hidden></p>`, `<button class="pri" data-do="keepAll" id="r-go"></button>`, r.back);
  countReview();
}
// Several foods come from one place, so one answer is for all those that don't say it themselves
const noFibreYet = (food) => asksFibre(food) && food.fibreIn == null;
const countReview = () => { const n = flow.review.found.filter((f) => f.on).length; $("r-go").textContent = `Save ${plural(n, "food")}`; $("r-go").disabled = !n; };

let pasteLength = 0;
function openPaste({ text = "" } = {}) {
  screen();
  sheet("Paste text", `<label class="f" style="padding:0" for="paste">Paste a code or link someone shared, a table, a list or the words from a label, and the form fills itself in.</label><textarea class="box" id="paste" rows="7">${esc(text)}</textarea>
    <p class="err" id="paste-err" role="alert" hidden></p>${S.ai ? `<button class="sec" data-do="letAi" id="let" hidden>Let ${S.ai.name} read it</button>` : ""}
    <h3 class="lab">Using ChatGPT, Claude or Gemini?</h3><p>Send it a photo of the label or your plate with these instructions, then paste its whole reply above.</p>
    <button class="sec" data-do="copy" id="copy" style="margin-top:12px">Copy instructions</button><textarea class="box" id="ins" rows="5" readonly hidden aria-label="Instructions to copy"></textarea>`,
  `<button class="pri" data-do="readPaste">Fill in the form</button>`, openNew);
  pasteLength = text.length;
}

/* ---------- Connecting an AI ---------- */
function openConnect(which = "ChatGPT", problem = "") {
  screen({ which });
  const { company, keys } = which === "Claude" ? COMPANIES.anthropic : COMPANIES.openai;
  sheet("Connect an AI", `<p>Which one would you like to use?</p>
    <div class="seg" role="radiogroup" aria-label="Which AI">${["ChatGPT", "Claude"].map((n) => `<label><input type="radio" name="which" value="${n}"${n === which ? " checked" : ""}>${n}</label>`).join("")}</div>
    <h3 class="lab">Free: through your ${which} app</h3><p>Uses the account you already have. The food log hands ${which} your photo or question, you copy the answer, and it fills in the form.</p>
    <h3 class="lab">Paid: straight into the form</h3><p>No copying. Log in at OpenRouter, a service that links apps to ${which}, and add a little credit there. Each photo or question costs about a cent or less.</p>
    <button class="sec" data-do="login" id="ai-login" style="margin-top:12px">Log in with OpenRouter</button>
    <details${problem ? " open" : ""}><summary>Use an ${company} key instead</summary><p><a href="${keys}" target="_blank" rel="noopener">Make a key at ${company}</a> and paste it here. ${company} charges you for what you use.</p>
      <label class="f">Your ${company} key<input id="ai-key" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${which === "Claude" ? "sk-ant-…" : "sk-…"}"></label>
      <p class="err" id="ai-err" role="alert" hidden></p><button class="sec" data-do="useKey" id="ai-use" style="margin-top:12px">Connect</button></details>
    <p style="padding-top:14px"><small>The paid ways aren't part of a ChatGPT or Claude subscription. A key stays on this ${HERE} and never goes into a backup.</small></p>`, `<button class="pri" data-do="useApp" id="ai-app">Use my ${which} app</button>`);
  if (problem) fail("ai-err", problem);
}
async function keepAi(connection) {
  if (!(await save(() => S.store.putOne("ai", connection)))) return;
  S.ai = useAi(connection, askApp);
  closeSheet();
  toast(`${S.ai.name} is connected`);
}

/* Asking through the ChatGPT or Claude app on this phone. It opens its own sheet on top of the one you're in: send the
   question with the phone's Share button, copy the answer, come back, paste. Once you've allowed pasting, coming back
   is enough. Works like any other AI's json(): gives back the answer's JSON, or throws {code: "cancelled"} if you close it. */
function askApp(name, prompt, { images = [], signal } = {}) {
  const question = `${prompt}\nPut the JSON in one code block, so it's easy to copy.`, box = $("hand"), photo = images.length > 0;
  const files = images.map((image, i) => new File([image], `food-${i + 1}.jpg`, { type: image.type || "image/jpeg" }));
  const message = photo ? { text: question, files } : { text: question }, share = !!navigator.canShare?.(message);
  $("hand-t").textContent = `Ask ${name}`;
  $("hand-b").innerHTML = `<ol class="steps"><li><p>${share ? `Send ${photo ? "the photo" : "the question"} to ${name}. Pick ${name} in the list that opens, then send it there.` : `Copy the question into ${name}${photo ? ", add your photo" : ""} and send it.`}</p>
      <button class="pri" id="hand-send">${share ? `Send to ${name}` : "Copy the question"}</button>${share && photo ? "<small>If only the photo arrives, paste the instructions next to it. They're already copied.</small>" : ""}</li>
    <li><p>Copy ${name}'s whole answer, come back here and paste it.</p><button class="sec" id="hand-paste">Paste the answer</button><textarea class="box" id="hand-text" rows="6" aria-label="The answer" hidden></textarea></li></ol>
    <p class="err" id="hand-err" role="alert" hidden></p>`;
  box.showModal();
  return new Promise((done, failed) => {
    const leave = (finish, value) => { removeEventListener("focus", back); box.onclose = null; box.close(); finish(value); };
    // quiet: say nothing when there's no answer yet, because you didn't ask for it to be read
    const read = (text, quiet) => {
      if (text.includes(question.slice(0, 50))) return quiet || fail("hand-err", `That's still the question. Copy ${name}'s answer first.`);
      try {
        if (!/"\w+"\s*:/.test(text)) throw { code: "invalid_json", text }; // whatever was copied last, it isn't an answer
        leave(done, jsonIn(text));
      } catch (e) {
        if (parseFoods(text).length) leave(failed, e); // a table or a list instead of JSON: the form can read that too
        else if (!quiet) fail("hand-err", `There's no answer in that. Copy ${name}'s whole reply, then paste again.`);
      }
    };
    const back = async () => { // you're back from the other app
      const allowed = await navigator.permissions?.query({ name: "clipboard-read" }).catch(() => null);
      if (allowed?.state === "granted" && box.open) read(await navigator.clipboard.readText().catch(() => ""), true);
    };
    addEventListener("focus", back);
    signal?.addEventListener("abort", () => leave(failed, { code: "cancelled" }));
    box.onclose = () => leave(failed, { code: "cancelled" }); // the phone's back gesture
    $("hand-x").onclick = () => leave(failed, { code: "cancelled" });
    $("hand-send").onclick = async () => {
      const copied = navigator.clipboard?.writeText(question).then(() => true, () => false);
      try { if (share) await navigator.share(message); else $("hand-send").textContent = (await copied) ? "Copied" : "Copying isn't allowed here"; } catch { return; } // the list was closed without picking an app
      $("hand-send").className = "sec";
      $("hand-paste").className = "pri";
    };
    $("hand-paste").onclick = async () => {
      if (!$("hand-text").hidden) return read($("hand-text").value);
      try { read(await navigator.clipboard.readText()); } catch { $("hand-text").hidden = false; $("hand-text").focus(); } // pasting by button isn't allowed: paste by hand
    };
    $("hand-text").oninput = ({ target }) => { if (target.value.length > 20) read(target.value, true); };
  });
}

/* ---------- Backups ---------- */
// One record per line, so the file is small enough to copy and still easy to read
const backupText = (backup) => `{\n${Object.entries(backup).map(([k, v]) => `${JSON.stringify(k)}: ${Array.isArray(v) ? `[\n${v.map((o) => JSON.stringify(o)).join(",\n")}\n]` : JSON.stringify(v)}`).join(",\n")}\n}\n`;
const howMany = (x) => (Array.isArray(x) ? x.filter((o) => !o.gone).length : x);
const contents = ({ foods, meals, days, tried }) => { const n = [[foods, "food"], [meals, "meal"], [days, "day"]].map(([x, word]) => plural(howMany(x), word)); const notes = howMany(tried); return notes ? `${n.join(", ")} and ${plural(notes, "note")}` : `${n[0]}, ${n[1]} and ${n[2]}`; };

// The file is made before the buttons show, because phones only allow sharing straight after a tap
async function openBackup() {
  screen();
  sheet("Save a backup", `<p role="status">Getting everything together…</p>`, "", null, "short");
  const mine = flow, backup = await makeBackup(S.store, true).catch(() => null);
  if (flow !== mine) return;
  if (!backup) return closeSheet(), toast("Your log couldn't be read just now. Try again.");
  const text = backupText(backup), name = `${S.today} Food log backup`; // the date first, so files sort by day
  const file = new File([text], `${name}.txt`, { type: "text/plain" }); // phones refuse to share a .json file, so it goes as .txt
  Object.assign(flow, { text, file, filename: `${name}.json` });
  sheet("Save a backup", `<p>One file with everything: ${contents(backup)}. Keep it somewhere other than this ${HERE}, such as Google Drive.${S.ai && ON_PHONE ? " It doesn't include your AI key." : ""}</p>
    <div class="new">${ON_PHONE && navigator.canShare?.({ files: [file] }) ? `<button class="sec" data-do="backupSend">Send to Drive, email or another app</button>` : ""}
    <button class="sec" data-do="backupCopy" id="b-copy">Copy it as text</button><textarea class="box" id="b-text" rows="5" readonly hidden aria-label="Backup to copy"></textarea></div>`, S.files ? `<button class="pri" data-do="backupFile">Save to this ${HERE}</button>` : "", null, "short");
}
const backedUp = () => { if (ON_PHONE) S.store.putOne("backup", { ...S.backup, at: Date.now() }).catch(() => {}); };

function openRestore(text = "") {
  screen();
  sheet("Restore a backup", `<p>Choose the file you saved, or paste its text here.</p><textarea class="box" id="b-paste" rows="6" aria-label="The backup's text" style="margin-top:12px">${esc(text)}</textarea>
    <button class="sec" data-do="readBackup" style="margin-top:12px">Open the text</button>
    <p class="err" id="b-err" role="alert" hidden></p>`, `<label class="pri">Choose the backup file<input class="file" type="file" id="b-file" accept=".json,.txt,application/json,text/plain"></label>`, null, "short");
  pasteLength = text.length;
}
async function openBackupText(text) {
  const { data, error } = readBackup(text), mine = flow;
  if (error) return fail("b-err", RESTORE_ERRORS[error]);
  const now = await makeBackup(S.store).catch(() => null);
  if (flow !== mine) return;
  if (!now) return fail("b-err", "Your log couldn't be read just now. Try again.");
  const empty = !now.foods.length && !now.meals.length && !now.days.length, made = new Date(data.saved);
  screen({ data, now });
  sheet("Restore a backup", `<p>${Number.isNaN(made.getTime()) ? "This backup" : `This backup from ${made.toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" })}`} holds ${contents(data)}.</p>
    ${empty ? "" : `<p style="padding-top:10px">You already have ${contents(now)} here.</p>`}
    ${empty ? "" : `<p style="padding-top:10px">Adding what's missing keeps everything you have, and fills in the rest from the backup. Replacing makes this log match the backup exactly.</p>
    <div class="new"><button class="sec" data-do="restoreAll">Replace everything here</button></div>`}`, `<button class="pri" data-do="restoreAdd">${empty ? "Restore it" : "Add what's missing"}</button>`, () => openRestore(), "short");
}
async function restore(replace) {
  const { data, now } = flow;
  screen();
  sheet("Restore a backup", `<div class="wait" role="status"><i></i><p>Putting everything in place.</p></div>`);
  const mine = flow;
  let brought;
  const done = await save(async () => { brought = await restoreBackup(S.store, data, replace); });
  if (flow === mine) closeSheet();
  if (!done) return;
  S.tab = "diary";
  draw();
  if (!replace && !brought.foods && !brought.meals && !brought.days && !brought.tried) return toast("Everything in that backup is already here.");
  toast(`Restored ${contents(brought)}`, "Undo", () => save(() => restoreBackup(S.store, now, true)));
}

/* ---------- What each button does ---------- */
const typedNow = () => ($("add-q")?.value ?? $("lib-q")?.value ?? $("tr-q")?.value ?? "").trim();
const act = {
  tab(el) {
    const { tab } = el.dataset, stay = $("sheet").open && S.tab === tab; // Diary, while adding to it: back to where you were
    if ($("sheet").open) closeSheet();
    S.picked = null; S.tab = tab; limit = 60; draw();
    if (!stay) scrollTo(0, 0);
  },
  day: (el) => turnDay(Number(el.dataset.by)),
  async calendar() {
    const { date } = S, days = S.store && (await S.store.allDays().catch(() => null)); // without them it still opens, with no circles filled
    if (S.date !== date || $("sheet").open) return; // a second tap, or you went on to something else meanwhile
    screen();
    sheet(dayOnTop(date), calendarHtml(new Set((days || []).filter((d) => d.entries?.some((e) => !isWater(e))).map((d) => d.date || d.id))), "", null, "short cal");
    $("sh-t").innerHTML = `<button data-do="typeDate" id="c-date" aria-label="${dayOnTop(date)}. Type a date">${dayOnTop(date)}${ICON.pencil}</button><input id="c-type" inputmode="numeric" autocomplete="off" placeholder="dd/mm/yyyy" aria-label="Type a date: day, month, year" hidden><button data-do="toDay" data-date="${S.today}" id="c-today" hidden>Today</button>`;
    const list = $("c-list"), here = list.querySelector(".sel"), week = list.querySelector("h3").offsetHeight, down = (el) => Math.round((el.getBoundingClientRect().top - list.getBoundingClientRect().top) / week); // how many weeks down it is
    list.scrollTop = list.scrollHeight; // this week
    // one week shorter when a month would start right under the name of the one before
    if (list.clientHeight > 4 * week && [...list.querySelectorAll("h3")].some((h) => down(h) === 1)) { list.style.setProperty("--rows", Math.floor(list.clientHeight / week) - 1); list.scrollTop = list.scrollHeight; }
    if (here && down(here) < 1) list.scrollTop += (down(here) - Math.floor(list.clientHeight / week / 2)) * week; // an older day opens in the middle
    // Today has its own button only while its circle is out of sight, so "Today" is never there twice. Under the month's name is out of sight too.
    // The browser says when that changes, so nothing runs while your finger scrolls
    new IntersectionObserver((seen) => { if ($("c-today")) $("c-today").hidden = seen.at(-1).intersectionRatio > 0.9; }, { root: list, rootMargin: `-${week}px 0px 0px 0px`, threshold: [0, 0.91] }).observe(list.querySelector("[aria-current]"));
  },
  toDay: (el) => goToDay(el.dataset.date),
  typeDate() { $("c-date").hidden = true; $("c-type").hidden = false; $("c-type").focus(); },
  toTop: () => scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" }),
  back() { const back = goBack; back?.(); },
  close: () => leave(),
  order(el) {
    if (el.id === "k-order") S.sortMacro = { most: "used", used: "name", name: "most" }[S.sortMacro]; else if (el.id === "tr-order") S.sortTried = S.sortTried === "new" ? "name" : "new"; else S.sort = { used: "new", new: "name", name: "used" }[S.sort];
    limit = 60;
    draw();
  },
  showMore() { limit += 100; draw(); },
  allMeals() { const meals = mealsToday(), shut = meals.every((id) => S.opened.has(id)); for (const id of meals) if (shut) S.opened.delete(id); else S.opened.add(id); S.lit = ""; draw(); },
  // one tap highlights a meal and opens it, the next one closes it
  unfold(el) { const { id } = el.dataset, shut = S.opened.delete(id); if (!shut) S.opened.add(id); S.lit = shut ? "" : id; draw(); },

  // the suggested calories are used only when you ask for them
  useSum() {
    const before = $("g-kcal").value, set = (value) => { $("g-kcal").value = value; suggest(); saveTargets(); };
    set(suggestion().kcal);
    toast("Calorie target updated", "Undo", () => { if (S.tab === "settings") set(before); else putTargets({ ...S.targets, kcal: num(before) }); });
  },

  // water: + and - move by the amount between them; tapping the total lets you type it. Both only change what was tapped, never the water in a meal
  pour(el) {
    const date = S.date, by = Number(el.dataset.by) * (num(S.pour) || S.targets.pour || POUR);
    if (by < 0 && !S.day?.water && waterIn(S.day?.entries || [])) return toast("That water is in what you logged. Change it there.");
    changeDay(date, (day) => { day.water = Math.max(0, day.water + by); });
  },
  // the day's total opens what there's no room for at the top
  async dayMore() {
    const { date } = S, dates = [6, 5, 4, 3, 2, 1, 0].map((back) => shiftDay(date, -back));
    if (!S.day) return;
    const week = await Promise.all(dates.map(async (d) => ({ date: d, entries: (await S.store.day(d)).entries }))).catch(() => null);
    if (S.date !== date || !S.day || $("sheet").open) return; // you went on to something else meanwhile
    screen();
    sheet(`${dayName()}, ${toDate(date).toLocaleDateString("en-NZ", { day: "numeric", month: "long" })}`, moreHtml(week), "", null, "short");
  },
  // Protein, Carbs or Fat at the top of the Diary: the same screen, open on the one you tapped
  macro(el) {
    if (!S.day) return;
    S.macro = el.dataset.kind;
    screen();
    sheet(`${dayName()}, ${toDate(S.date).toLocaleDateString("en-NZ", { day: "numeric", month: "long" })}`, `<div id="k-found"></div>`, "", null, "short mac");
    draw();
  },
  water() {
    screen();
    sheet("Water", `<label class="f" style="padding:0">Water on this day, ml<input id="w-ml" inputmode="decimal" autocomplete="off" value="${(S.day?.water || 0) + waterIn(S.day?.entries || []) || ""}"></label><p class="err" id="w-err" role="alert" hidden></p>`, `<button class="pri" data-do="saveWater">Save</button>`, null, "short");
    $("w-ml").select();
  },
  saveWater() {
    const ml = num($("w-ml").value) || 0, logged = waterIn(S.day?.entries || []);
    if (ml < logged) return fail("w-err", `${show(logged)} ml is in what you logged. Change it there.`);
    closeSheet();
    if (ml !== (S.day?.water || 0) + logged) changeDay(S.date, (day) => { day.water = Math.max(0, ml - waterIn(day.entries)); });
  },
  // your weight on this day. The box comes first, and the weeks under it as soon as they've been read, so a slow phone never keeps you waiting
  async weight() {
    if (!S.day) return;
    const { date, weight: kg } = S.day, shown = kg ? String(round(inKgOrLb(kg), 2)) : "";
    screen({ date, shown });
    limit = 4; // a month of weeks, so the panel stays small
    sheet("Weight", `<label class="f" style="padding:0">${dayInWords(date)}, ${kgOrLb()}<input id="kg-box" inputmode="decimal" autocomplete="off" value="${shown}"></label><p class="err" id="kg-err" role="alert" hidden></p><div id="kg-weeks"></div>`, `<button class="pri" data-do="saveWeight">Save</button>`, null, "short");
    if (!kg) $("kg-box").focus(); // with a weight there already, you may have come for the weeks, and the keyboard would cover them
    const mine = flow, days = await S.store.allDays().catch(() => null);
    if (days && flow === mine) { flow.days = days; draw(); }
  },
  // emptied means no weight on that day
  saveWeight() {
    const text = $("kg-box").value.trim(), typed = num(text), kg = typed && (S.lb ? scaledBy(typed, KG_PER_LB) : typed), { date, shown } = flow;
    if (text && !(kg >= 20 && kg <= 400)) return fail("kg-err", `Type your weight in ${kgOrLb()}, such as ${S.lb ? "160" : "72.5"}. For ${S.lb ? "kg" : "lb"}, change it in Settings.`);
    closeSheet();
    if (text !== shown) changeDay(date, (day) => { if (text) day.weight = kg; else delete day.weight; });
  },

  // finding and adding
  add(el) {
    S.picked = null;
    if (!S.foods) return toast(S.broken || "Your foods are still opening. Try again in a moment.");
    S.kind = S.meals.length || S.folders.length ? "meal" : "food";
    flow = { from: "diary", slot: el.dataset.slot || slotNow(), chosen: !!el.dataset.slot };
    openList();
  },
  newFood: () => openNew(),
  scan: () => { if (S.foods) openScan(); },
  typedCode() {
    const code = $("code").value.replace(/\D/g, "");
    if (goodBarcode(code)) findCode(code); else fail("c-err", code ? "That number doesn't look right. Check it against the packet." : "Type the number under the barcode.");
  },
  // the camera beside a Barcode box. Both ways back open the form as you left it, at that box
  scanInto() {
    const form = keepForm(), box = $("f-barcode") || $("y-barcode");
    const back = () => { form(); box.scrollIntoView({ block: "center" }); };
    openCamera(back, (barcode) => { back(); box.value = barcode; if ($("f-name")) flow.product = true; });
  },
  // which of your foods a barcode belongs to
  oneOfMine() { const { code, here } = flow; openMatch({ code, scanned: true, likely: [], back: $("f-name") ? keepForm() : here }); },
  noneOfMine() { flow.ask.none(); },
  async thisOne(el) {
    const { ask } = flow, mine = flow, food = findFood(el.dataset.id), again = () => openMatch(ask);
    // one that was only found in a search may be of another pack, so it never takes the place of a barcode the food has
    if (!ask.scanned && (food.barcode || !goodBarcode(ask.code))) return known(food, again);
    const linked = await linkCode(food, ask.code);
    if (linked && flow === mine) known(linked.food, async () => { const here = flow; if ((await linked.undo()) && flow === here) again(); }, "Its barcode is saved. Next time, scanning finds it."); // the wrong one? Back takes it off again
  },
  async searchOnline() {
    const q = typedNow(), again = flow ? () => openList(q) : closeSheet;
    const found = await online(`Searching for “${q}”`, again, (signal) => foodsByName(q, signal));
    if (found?.length) openFound(q, found); else if (found) { again(); toast(`Open Food Facts has nothing called “${q}”.`); }
  },
  async onlineFood(el) {
    const { q, found } = flow, { code } = el.dataset, again = () => openFound(q, found), own = withCode(code);
    if (own) return known(own, again, "You already have this one.");
    const food = await online("Opening it", again, (signal) => foodByBarcode(code, signal));
    if (food?.kcal != null || food?.suggested != null) meet(code, goodBarcode(code) ? food : { ...food, barcode: "" }, again); else if (food !== undefined) { again(); toast("That one has no nutrition values. Pick another."); }
  },
  paste: () => openPaste(),
  typeIn() { const name = typedNow() || flow?.q || ""; screen(); openForm({ name, barcode: flow.code }, { back: openNew }); $(name ? "f-serving" : "f-name").focus(); },
  food(el) {
    const food = findFood(el.dataset.id);
    if (flow) choose(food);
    else openForm(food, { title: food.basic ? "Everyday food" : "Edit food", id: food.basic ? undefined : food.id });
  },
  meal(el) {
    const meal = S.meals.find((m) => m.id === el.dataset.id);
    if (!flow) return makeMeal(structuredClone(meal));
    openAmount({ ...total(meal.items), name: meal.name, serving: "1 meal" }, {
      meal, slot: flow.slot, back: toList(), done(times, unit, slot) { closeSheet(); logMeal(meal, times, slot); },
      more: `${headed("In this meal")}<ul>${meal.items.map((e) => `<li class="row"><span>${esc(e.name)}<small>${brandAnd(e)}</small></span><b>${show(total([e]).kcal)}</b></li>`).join("")}</ul><p style="padding-top:12px"><button class="txt" data-do="editMeal" data-id="${esc(meal.id)}">Edit this meal</button></p>`,
    });
  },
  quick(el) { // Log on a row, or Add while making a meal: straight away, and it stays in the list
    const meal = S.meals.find((m) => m.id === el.dataset.id), food = findFood(el.dataset.id);
    if (meal) return logMeal(meal, 1, flow.slot);
    const opens = startOf(food);
    if (flow.from !== "meal") return logFood(food, opens.amount, opens.unit, flow.slot);
    const { items } = flow.draft, item = itemOf(food, opens.amount, opens.unit);
    items.push(item);
    toast(`${food.name} added to ${thisMeal()}`, "Undo", () => items.splice(items.indexOf(item), 1));
  },
  lookUp() {
    const q = typedNow(), again = flow ? () => openList(q) : closeSheet;
    waiting(`Finding “${q}”`, "", again);
    ask(askFind(q), S.ai.web ? { webSearch: true } : {}, { back: again, failed() { again(); toast(`${S.ai.name} couldn't find that one. Try a photo, or type it in.`); } });
  },

  // the amount screen
  more() { step(1); },
  less() { step(-1); },
  amountDone() {
    const n = amountNow();
    if (n > 0) flow.done(n, unitNow(), $("a-slot")?.value); else fail("a-err", "Enter how much you had.");
  },
  amountRemove() { flow.remove(); },
  editFood(el) {
    const { edited, reopen, foodId } = flow, food = findFood(foodId);
    openForm(food, { title: "Edit food", id: food.id, back: reopen, after: edited });
    if (el.dataset.spoon) $("f-spoon").focus();
  },
  entry(el) {
    const e = S.day.entries.find((x) => x.id === el.dataset.id), date = S.date;
    if (!e) return;
    const first = S.lit !== e.id;
    S.lit = first ? e.id : "";
    draw();
    if (first) return;
    flow = { from: "diary", slot: e.slot };
    openAmount(e, {
      amount: e.amount, unit: e.unit, slot: e.slot, button: "Save", foodId: e.food,
      done(amount, unit, slot) { closeSheet(); changeDay(date, (day) => { for (const x of day.entries) if (x.id === e.id) Object.assign(x, { amount, unit, slot }); }); },
      remove() { closeSheet(); dropEntries(date, [e], e.name); },
      // new details apply from now on; this line keeps the numbers it was logged with
      edited: S.foods.some((f) => f.id === e.food) && ((food) => {
        closeSheet();
        toast("Saved. It applies the next time you log this food.", "Change this one too", () => changeDay(date, (day) => { for (const x of day.entries) if (x.id === e.id) {
          const now = freshItem(x, food);
          if (now !== x) { for (const k of VALUES) delete x[k]; Object.assign(x, now); }
        } }));
      }),
    });
  },

  // the food form
  useCalories() {
    $("f-unit").value = "kcal";
    $("f-kcal").value = caloriesFromMacros(readForm());
    $("f-estimate").hidden = true;
    $("f-err").hidden = true;
  },
  editSource() { goToBox("f-source"); $("f-source").select(); },
  async saveForm() {
    const food = readForm(), { id, onSave, after } = flow, mine = flow;
    if (!food.name) return fail("f-err", "Give the food a name."), $("f-name").focus();
    if (food.kcal == null) return fail("f-err", "Enter the calories, or the kJ."), $("f-kcal").focus();
    if (food.source && !/\./.test(siteOf(food.source))) return fail("f-err", "That web link doesn't look right. Paste the whole address, or leave it empty."), goToBox("f-source");
    // only a barcode that's new or changed is checked, so a food you already have can always be saved. The same product from two shops is two foods with one barcode
    if (food.barcode && food.barcode !== S.foods.find((f) => f.id === id)?.barcode) {
      const other = S.foods.find((f) => f.id !== id && sameBarcode(f.barcode, food.barcode) && foodKey(f) !== foodKey(food));
      if (!goodBarcode(food.barcode) || other) return fail("f-err", other ? `That's the barcode of ${other.name}. Check it, or leave it empty.` : "That barcode doesn't look right. Check it against the packet, or leave it empty."), goToBox("f-barcode");
    }
    const said = gramsIn(food.serving);
    if (said && food.grams && Math.abs(said - food.grams) > said * 0.02) return fail("f-err", `The serving says ${showAmount(said)}, but its size is ${showAmount(food.grams)}. Make them the same.`), $("f-grams").focus();
    if (food.spoon && !food.grams) return fail("f-err", "Enter the size of that serving too, so spoons can be worked out."), $("f-grams").focus();
    if (!id && flow.product && wouldReplace(food)) return fail("f-err", ALREADY_SAVED);
    if (onSave) return onSave(food);
    const saved = await keepFood(food, id);
    if (saved && flow === mine) after(saved);
  },
  // asks what a tablespoon of this food weighs. The answer is only a suggestion until you tap Use.
  async askSpoon() {
    const name = $("f-name").value.trim(), brand = $("f-brand").value.trim(), mine = flow, stopper = new AbortController();
    if (!name) return spoonStatus({ note: "Type the food's name first." }), $("f-name").focus();
    mine.stop = () => stopper.abort(); // leaving the form cancels it
    spoonStatus({ note: `${S.ai.name} is checking. This can take up to a minute.` }, true);
    let size;
    try {
      const reply = await S.ai.json(askSpoonSize(`${brand} ${name}`.trim()), { ...(S.ai.web ? { webSearch: true } : {}), signal: stopper.signal }), grams = Number(reply?.grams) || 0;
      // no food weighs more than about 25 g a tablespoon, so a bigger number is a mistake
      size = grams > 0 && grams <= 30 ? { found: { name, grams, source: reply.source, site: siteOf(reply.source) } } : { note: `${S.ai.name} couldn't find a spoon weight for ${name}.` };
    } catch (e) { size = e?.code === "cancelled" ? {} : { note: aiError(e, "That check didn't work. Try again.") }; }
    if (flow !== mine) return;
    mine.stop = null;
    spoonStatus(size);
  },
  useSpoon() { $("f-spoon").value = flow.size.found.grams; spoonBoxes("spoon"); },
  askDeleteFood() {
    const { id, again } = flow, now = formNow(); // No goes back to what you had typed
    askDelete(S.foods.find((f) => f.id === id).name, "deleteFood", () => again(now), { id });
  },
  deleteFood() {
    const food = S.foods.find((f) => f.id === flow.id);
    closeSheet();
    save(() => discard("foods", { ...foodDoc(food), id: food.id }));
    toast(`${food.name} deleted`, "Undo", () => save(() => S.store.put("foods", food.id, foodDoc(food))));
  },

  // sharing
  shareFood() { const now = formNow(), { again } = flow; if (!now.name || now.kcal == null) return fail("f-err", "Give it a name and its calories first."); openShare(now.name, [{ food: now, amount: 1, unit: "serving" }], "", () => again(now)); },
  shareMeal() { const { draft } = flow, name = draft.name.trim(); if (!name) return fail("m-err", "Give the meal a name."), $("m-name").focus(); openShare(name, draft.items.map((e) => ({ food: { ...pick(findFood(e.food) || {}, ["shop", "barcode"]), ...pick(e, VALUES) }, amount: e.amount, unit: e.unit })), name, openMeal); },
  async sendShare() { try { await navigator.share({ text: flow.share.text }); } catch (e) { if (e?.name !== "AbortError") toast("That didn't send. Copy it instead."); } },
  async copyShare(el) {
    try { await navigator.clipboard.writeText(flow.share[el.dataset.what]); el.textContent = "Copied"; } catch { $("s-text").value = flow.share[el.dataset.what]; $("s-text").select(); } // copying is blocked here: it's selected, ready to copy by hand
  },

  // eating categories and reasons
  editSlots: () => openNames("slots", structuredClone(S.slots)),
  editReasons() { const t = readTried(), back = goBack; openNames("reasons", structuredClone(S.reasons), () => openTried(t, back)); }, // comes back to the note as you left it
  addName() { const { kind, names } = flow; names.push({ id: newId(), name: "", fresh: true }); openNames(kind, names, goBack); $(`e-name-${names.length - 1}`).focus(); },
  nameDrop(el) {
    const { kind, names } = flow, s = names[Number(el.dataset.i)];
    if (s.fresh) names.splice(names.indexOf(s), 1); else { s.gone = true; s.name = S[kind].find((x) => x.id === s.id).name; }
    openNames(kind, names, goBack);
  },
  async saveNames() {
    const { kind } = flow, back = goBack;
    let list = flow.names.map((s) => ({ ...s, name: s.name.trim() })).filter((s) => s.name || !s.fresh); // one added and left empty is dropped
    const names = list.filter((s) => !s.gone).map((s) => fold(s.name));
    if (!names.length || names.includes("")) return fail("s-err", "Give every one a name.");
    if (new Set(names).size < names.length) return fail("s-err", "Two of them have the same name.");
    // adding one you removed before brings that one back, with everything that used it
    list = list.map((s) => { const old = s.fresh && list.find((x) => x.gone && fold(x.name) === fold(s.name)); return old ? { ...s, id: old.id } : s; })
      .filter((s, i, all) => !s.gone || !all.some((x) => x !== s && x.id === s.id)).map(({ id, name, gone }) => ({ id, name, ...(gone ? { gone } : {}) }));
    if (!(await save(() => S.store.putOne(kind, { list, ...overMine(kind) })))) return;
    S[kind] = list;
    if (back) back(); else closeSheet();
    toast("Saved");
  },

  // products you've tried
  newTried: () => openTried({ name: typedNow() }),
  pickTried(el) { // keeps what you've already ticked, unless this food has a note to open
    const food = findFood(el.dataset.id), known = triedOf(S.tried, food);
    if (known) return openTried(known, goBack);
    for (const k of ["name", "brand", "shop"]) $("y-" + k).value = food[k] || "";
    $("y-barcode").value ||= food.barcode || "";
    flow.tried.food = food.id;
    paint($("y-found"), "");
  },
  editTried(el) { openTried(S.tried.find((t) => t.id === el.dataset.id)); },
  noteFood(el) { // from a search in Tried, or from a food's details in Foods, which it goes back to as you left them. Never from where you log
    if (el.dataset.id) return noteAbout(findFood(el.dataset.id));
    const { base, id = base.id, again } = flow, now = formNow();
    noteAbout(findFood(id), () => again(now));
  },
  async saveTried() {
    const { tried: was } = flow, back = goBack === openScan ? null : goBack, t = { ...readTried(), id: was.id || newId(), at: new Date().toISOString() };
    if (!t.name) return fail("y-err", "Give the product a name."), $("y-name").focus();
    if (!t.again) return fail("y-err", "Would you buy it again? Choose one."); // nothing is chosen for you, so a tap by mistake never says "Don't buy again"
    if (!was.id && triedOf(S.tried, { ...t, id: t.food })) return fail("y-err", "You already have a note about this one. Search for it in Tried to change it.");
    if (!(await changeTried((list) => [...list.filter((x) => x.id !== t.id), changed("tried", t)]))) return;
    S.tried = [...S.tried.filter((x) => x.id !== t.id), t]; // so the screen behind shows it straight away
    if (back) back(); else closeSheet();
    toast("Saved in Tried");
  },
  deleteTried() {
    const { tried: t } = flow;
    closeSheet();
    changeTried((list) => [...list.filter((x) => x.id !== t.id), ...(fromFile("tried", t.id) ? [{ ...t, gone: true }] : [])]);
    toast(`Note about ${t.name} deleted`, "Undo", () => changeTried((list) => [...list.filter((x) => x.id !== t.id), t]));
  },

  // several foods found at once
  fix(el) {
    const { review: r } = flow, item = r.found[Number(el.dataset.i)], back = () => openReview(r);
    openForm(item.food, { title: "Check the details", back, onSave(food) { item.food = food; back(); } });
  },
  async keepAll() {
    const { review: r } = flow, ticked = r.found.filter((f) => f.on), chosen = ticked.map((f) => f.food), name = r.name.trim(), mine = flow, saved = [];
    if (chosen.some((f) => !f.name)) return fail("r-err", "One food has no name. Tap Edit to add it.");
    if (chosen.some((f) => f.kcal == null)) return fail("r-err", "Tap Edit to check the missing calories before saving.");
    if (r.together && !name) return fail("r-err", "Give the meal a name.");
    if (r.fibreIn != null) for (const f of chosen) if (noFibreYet(f)) f.fibreIn = r.fibreIn;
    if (flow.code && ticked.some(({ food, amount }) => !amount && wouldReplace(food))) return fail("r-err", ALREADY_SAVED);
    for (const { food, amount } of ticked) { // a food in a shared meal that you already have stays yours, with your numbers
      const f = (amount && S.foods.find((x) => sameFood(x, food))) || await keepFood(food); if (!f) return; saved.push(f);
    }
    const items = saved.map((f, i) => itemOf(f, ticked[i].amount ?? 1, ticked[i].unit ?? "serving"));
    if (r.together && !(await save(() => S.store.put("meals", newId(), mealDoc({ name, folder: S.folder, items, used: Date.now() }))))) return;
    if (flow !== mine) return;
    if (flow.from === "meal") { flow.draft.items.push(...items); return openMeal(); }
    S.kind = r.together ? "meal" : "food";
    if (flow.from === "diary") openList(); else { closeSheet(); shownTab = ""; draw(); }
    toast(r.together ? `${name} saved with ${plural(saved.length, "food")}` : `${plural(saved.length, "food")} saved to your list`);
  },

  // pasting from another AI
  async copy() {
    try { await navigator.clipboard.writeText(ASK_ELSEWHERE); $("copy").textContent = "Copied"; } catch {
      $("ins").value = ASK_ELSEWHERE; // copying is blocked here: show the text, already selected
      $("ins").hidden = false;
      $("ins").select();
    }
  },
  readPaste() {
    const text = $("paste").value;
    if (readCode(text)?.error) return fail("paste-err", SHARE_ERRORS[readCode(text).error]);
    if (openShared(text, () => openPaste({ text }))) return;
    const list = parseFoods(text);
    if (list.length) return review(list, { back: () => openPaste({ text }) });
    fail("paste-err", text.trim() ? "There are no nutrition values I can pick out of that." : "Paste the reply first.");
    if ($("let")) $("let").hidden = !text.trim();
  },
  letAi() {
    const text = $("paste").value, again = () => openPaste({ text });
    waiting("Reading your text", "", again);
    ask(askText(text), {}, { back: again, failed(why) { again(); fail("paste-err", why); } });
  },

  // meals
  newMeal() { makeMeal({ folder: folderOf({ folder: S.folder }, "folder") }); },
  editMeal(el) { makeMeal(structuredClone(S.meals.find((m) => m.id === el.dataset.id))); },
  // a meal ticks or unticks all its foods, and opens so you can change some of them
  pick(el) {
    const { id } = el.dataset, meal = S.day.entries.filter((e) => e.group === id).map((e) => e.id), ids = meal.length ? meal : [id], all = ids.every((x) => S.picked.has(x));
    for (const x of ids) if (all) S.picked.delete(x); else S.picked.add(x);
    if (meal.length) S.peeked.add(id);
    draw();
  },
  unpick() { S.picked = null; draw(); },
  // folders and meals in the Foods tab
  pickSaved(el) { const { id } = el.dataset; if (!S.picked.delete(id)) S.picked.add(id); if (!S.picked.size) S.picked = null; draw(); },
  // folders go straight away, with Undo, because their meals stay. As soon as there's a meal, it asks first, like everywhere
  async dropSaved() {
    const folders = S.folders.filter((f) => S.picked.has(f.id)), meals = S.mealsKept.filter((m) => S.picked.has(m.id));
    if (meals.length) return askDelete(named(folders, meals), "deleteSaved", closeSheet, { folders, meals }, mealsInside(folders) ? ` The meals inside the ${folders.length === 1 ? "folder stay" : "folders stay"}.` : "");
    S.picked = null;
    draw();
    const more = theirMeals(folders), undo = folders.length && (await takeFolders(folders));
    if (undo) toast(`${named(folders, [])} removed${more}`, "Undo", undo);
  },
  async deleteSaved() {
    const { folders, meals } = flow;
    S.picked = null;
    closeSheet();
    if (!(await save(async () => { for (const m of meals) await discard("meals", { ...mealDoc(m), id: m.id }); }))) return;
    const undo = folders.length ? await takeFolders(folders) : null;
    toast(`${named(undo ? folders : [], meals)} deleted`, "Undo", async () => { await save(async () => { for (const m of meals) await S.store.put("meals", m.id, mealDoc(m)); }); undo?.(); });
  },
  dropPicked() {
    const list = S.day.entries.filter((e) => S.picked.has(e.id));
    S.picked = null;
    draw();
    if (list.length) dropEntries(S.date, list, list.length === 1 ? list[0].name : plural(list.length, "food"));
  },
  fromDiary() { S.picked = new Set(); S.tab = "diary"; closeSheet(); },
  keepPicked() { const chosen = S.picked; S.picked = null; draw(); makeMeal({ items: S.day.entries.filter((e) => chosen.has(e.id)).map((e) => ({ ...pick(e, ["food"]), amount: e.amount, unit: e.unit, ...pick(e, VALUES) })) }); },
  addItem() { openList(); },
  item(el) {
    const { items } = flow.draft, i = Number(el.dataset.i), e = items[i];
    openAmount(e, { amount: e.amount, unit: e.unit, button: "Save", back: openMeal, done(amount, unit) { items[i] = { ...e, amount, unit }; openMeal(); }, remove() { items.splice(i, 1); openMeal(); } });
  },
  pickFood(el) { const { picked } = flow, { id } = el.dataset; if (!picked.delete(id)) picked.add(id); pickFoods(picked); },
  unpickFoods() { pickFoods(null); },
  addPicked() {
    const { draft } = flow, { items } = draft, added = [...flow.picked].map(findFood).filter(Boolean).map((food) => { const { amount, unit } = startOf(food); return itemOf(food, amount, unit); });
    items.push(...added);
    openMeal();
    toast(`${added.length === 1 ? added[0].name : plural(added.length, "food")} added to ${thisMeal()}`, "Undo", () => { items.splice(0, items.length, ...items.filter((e) => !added.includes(e))); if (flow?.draft === draft && $("m-name")) openMeal(); });
  },
  pickItem(el) {
    const { picked, draft } = flow, e = draft.items[el.dataset.i];
    if (!picked.delete(e)) picked.add(e);
    if (!picked.size) return openMeal(); // nothing ticked any more: done choosing
    el.setAttribute("aria-pressed", picked.has(e));
    paint($("sh-f"), mealFoot(flow));
  },
  unpickItems() { openMeal(); },
  dropItems() { dropItems(flow.picked); },
  async saveMeal() {
    const { draft, origin, slot, chosen } = flow, name = draft.name.trim(), id = draft.id || newId(), mine = flow;
    if (!name) return fail("m-err", "Give the meal a name."), $("m-name").focus();
    if (!draft.items.length) return fail("m-err", "Add at least one food.");
    const moved = draft.id && folderOf(S.meals.find((m) => m.id === id) || {}, "folder") !== folderOf(draft, "folder"); // asked before it's saved
    const had = new Set(S.meals.find((m) => m.id === id)?.items.map((i) => i.food)), put = new Set(draft.items.map((i) => i.food).filter((food) => food && !had.has(food)));
    if (!(await save(() => S.store.put("meals", id, changed("meals", { ...mealDoc({ ...draft, name, used: draft.used || Date.now() }), id })))) || flow !== mine) return;
    if (moved) leavePlace([id]);
    save(() => S.store.putMany("foods", S.foods.filter((f) => put.has(f.id)).map((f) => ({ ...foodDoc({ ...f, used: Date.now() }), id: f.id })))); // putting a food in a meal is using it
    openFolder(draft.folder); // so the meal is in sight the next time you log food
    S.kind = "meal";
    if (origin === "diary") { flow = { from: "diary", slot, chosen }; openList(); } else { flow.kept = true; closeSheet(); shownTab = ""; draw(); }
    toast(`${name} saved`);
  },
  askDeleteMeal() { askDelete(S.meals.find((m) => m.id === flow.draft.id).name, "deleteMeal", openMeal); },
  deleteMeal() {
    const meal = S.meals.find((m) => m.id === flow.draft.id);
    flow.kept = true;
    closeSheet();
    save(() => discard("meals", { ...mealDoc(meal), id: meal.id }));
    toast(`${meal.name} deleted`, "Undo", () => save(() => S.store.put("meals", meal.id, mealDoc(meal))));
  },

  // folders
  folder(el) { S.picked = null; openFolder(el.dataset.id); limit = 60; draw(); if ($("sheet").open) $("sh-b").scrollTop = 0; },
  newFolder() { const back = toList(); openFolderForm({ name: "", parent: folderOf({ folder: S.folder }, "folder") }, (id) => { openFolder(id); if (back) back(); else closeSheet(); }, back); },
  editFolder() { const back = toList(); openFolderForm(folderById(S.folder), () => { if (back) back(); else closeSheet(); }, back); },
  async saveFolder() {
    const { folder, saved } = flow, name = $("d-name").value.trim(), parent = $("d-parent")?.value ?? folder.parent ?? "", id = folder.id || newId(), mine = flow;
    if (!name) return fail("d-err", "Give the folder a name."), $("d-name").focus();
    if (S.folders.some((f) => f.id !== id && folderOf(f, "parent") === parent && fold(f.name) === fold(name))) return fail("d-err", "There's already a folder with that name here.");
    if (await save(() => S.store.put("folders", id, changed("folders", pick({ id, name, parent }, ["id", "name", "parent"]))))) {
      if (folder.id && folderOf(folder, "parent") !== parent) leavePlace([id]);
      if (!folderById(id)) S.folders = [...S.folders, { id, name, parent }]; // it may not have come back from the database yet
      if (flow === mine) saved(id);
    }
  },
  async removeFolder() {
    const { folder, saved } = flow, up = folderOf(folder, "parent"), mine = flow, more = theirMeals([folder]), undo = await takeFolders([folder]);
    if (!undo || flow !== mine) return;
    openFolder(up);
    saved(up);
    toast(`${folder.name} removed${more}`, "Undo", undo);
  },

  // connecting an AI, and letting it go again
  connect: () => openConnect(),
  useApp: () => keepAi({ kind: "app", which: flow.which }),
  login: () => startLogin(flow.which),
  async useKey() {
    const key = $("ai-key").value.trim(), { which } = flow, mine = flow, button = $("ai-use");
    if (!key) return fail("ai-err", "Paste your key first.");
    button.disabled = true;
    button.textContent = "Checking…";
    try {
      const connection = await connectAi(key, which);
      if (flow === mine) await keepAi(connection);
    } catch (e) {
      if (flow !== mine) return;
      button.disabled = false;
      button.textContent = "Connect";
      fail("ai-err", CONNECT_ERRORS[e?.code] || "That didn't work. Try again in a minute.");
    }
  },
  async disconnect() {
    const { name, kind } = S.ai;
    if (!(await save(() => S.store.putOne("ai", {})))) return;
    S.ai = null;
    draw();
    toast(`${name} is disconnected${kind === "app" ? "" : `, and its key is gone from this ${HERE}`}`);
  },

  // backups
  backup: () => openBackup(),
  async backupFile() {
    try { await S.files.save({ filename: flow.filename, data: flow.text }); backedUp(); closeSheet(); toast("Backup saved"); } catch (e) { if (e?.code !== "declined") toast("The file can't be saved here. Copy it as text instead."); }
  },
  async backupSend() {
    try { await navigator.share({ files: [flow.file], title: flow.filename.replace(/\.json$/, "") }); backedUp(); closeSheet(); toast("Backup sent"); } catch (e) { if (e?.name !== "AbortError") toast("That didn't send. Save it as a file instead."); }
  },
  async backupCopy() {
    try { await navigator.clipboard.writeText(flow.text); $("b-copy").textContent = "Copied"; } catch {
      $("b-text").value = flow.text; // copying is blocked here: show the text, already selected
      $("b-text").hidden = false;
      $("b-text").select();
      return;
    }
    backedUp();
  },
  restore: () => openRestore(),
  readBackup() { const text = $("b-paste").value; if (text.trim()) openBackupText(text); else fail("b-err", "Choose the file, or paste its text."); },
  restoreAdd: () => restore(false),
  restoreAll: () => restore(true),
  async install() { await S.install.prompt(); S.install = null; draw(); },

  // files for a spreadsheet
  async csvDiary() {
    const days = await S.store.allDays().catch(() => null);
    if (!days) return toast("Your diary couldn't be read just now. Try again.");
    download("food-diary.csv", [["date", "eaten at", "meal", "name", "brand", "amount", "unit", "serving", "grams per serving", ...NUTRIENTS],
      ...days.sort((a, b) => a.date.localeCompare(b.date)).flatMap((d) => [
        ...(d.entries || []).map((e) => [d.date, slotName(e.slot), e.groupName, e.name, e.brand, e.amount, unitText(e), e.serving, e.grams, ...worth(e)]),
        ...(d.water ? [[d.date, "", "", "Water", "", d.water, "ml"]] : []),
        ...(d.weight ? [[d.date, "", "", "Weight", "", round(inKgOrLb(d.weight), 2), kgOrLb()]] : []),
      ])]);
  },
  // the same columns Paste understands, so this file's contents can be pasted straight back in
  csvFoods() { const columns = [...VALUES, "barcode", "shop"]; download("my-foods.csv", [columns, ...S.foods.map((f) => columns.map((k) => f[k]))]); },
  csvMeals() { download("my-meals.csv", [["folder", "meal", "food", "amount", "unit", "serving", ...NUTRIENTS], ...S.meals.flatMap((m) => m.items.map((e) => [pathName(m.folder), m.name, e.name, e.amount, unitText(e), e.serving, ...worth(e)]))]); },
};
const unitText = (e) => ({ g: weightUnit(e), tsp: "teaspoon", tbsp: "tablespoon" })[e.unit] ?? e.unit;
// The nutrients in the amount eaten, not in one serving. Unknown values stay blank.
const worth = (e) => { const t = total([e]); return NUTRIENTS.map((k) => (e[k] == null ? null : round(t[k], 3))); };

// Saves straight away, and gives back whether that worked. side: which way it was swiped off, -1 for the left. Undo then brings it back from there
function dropEntries(date, list, name, side) {
  const ids = new Set(list.map((e) => e.id)), keys = list.flatMap((e) => [`e-${e.id}`, `o-${e.group}`]);
  let order = [];
  const saved = changeDay(date, (day) => { order = day.entries.map((e) => e.id); day.entries = day.entries.filter((e) => !ids.has(e.id)); });
  // Undo puts each one back in its own place, which matters inside a meal. Whatever was logged since stays at the end
  const place = (e) => (order.includes(e.id) ? order.indexOf(e.id) : order.length);
  toast(`${name} removed`, "Undo", async () => {
    const leaving = keys.map((k) => going.get(k)).filter(Boolean);
    leaving.forEach(freeze); // tapped before it was gone: it turns around where it is
    const ok = await changeDay(date, (day) => { day.entries = [...day.entries.filter((e) => !ids.has(e.id)), ...list].sort((a, b) => place(a) - place(b)); });
    if (ok && side && S.date === date) for (const k of keys) coming.set(k, side); else leaving.forEach(drop);
    if (leaving.length && $("diary")) $("diary").drawn = null;
    draw();
    for (const r of leaving) if (!r.li.isConnected) drop(r); // you went on to another screen
  });
  return saved;
}

/* ---------- Rows that leave, and come back ---------- */
/* A row you swipe off is saved as gone straight away. What you still see is only for show, and nothing waits for it: the row slides off and its space closes.
   When the list is drawn again meanwhile, it's put back in its place to finish. Undo opens the space again, also half way. Someone who asked for less motion sees none of it. */
const held = new Set(); // the rows under a finger, or gliding back
const going = new Map(); // the rows on their way out, by keyOf(): {li, key, parts, moves, timer, at, undone}. li is what closes, parts what slides
const coming = new Map(); // what Undo brings back when the list is drawn next, by keyOf(): from the left (-1) or the right (1)
let late = false; // the Diary has to be drawn again once no finger holds a row
const EASE = "cubic-bezier(.3,0,.2,1)", MOVERS = ".cat, .all, .note, li, .lab, .inmeal, .acts";
// Which one it is, also after the list was drawn again. In a meal it's the food itself: see openMeal()
const keyOf = (el) => (el.tagName === "LI" ? el.item || el.querySelector(".row")?.id : el.id || el.dataset.cat || el.className);
const topOf = (el) => el.getBoundingClientRect().top;
const xOf = (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
// Where everything in a list is now, without what's on its way out
const places = (box) => new Map([...box.querySelectorAll(MOVERS)].filter((el) => !el.closest(".going")).map((el) => [keyOf(el), { el, top: topOf(el) }]));

function drop(r) {
  clearTimeout(r.timer);
  if (going.get(r.key) === r) going.delete(r.key);
  r.li.remove();
}
function freeze(r) {
  r.undone = true;
  clearTimeout(r.timer);
  for (const m of r.moves) m.pause();
}
// Its space starts closing 70 ms after you let go, or once it's saved, while the row itself is still sliding off. The two together take about 250 ms
function closeUp(r) {
  if (going.get(r.key) !== r) return;
  const wait = Math.max(0, 70 - (performance.now() - r.at));
  r.moves.push(r.li.animate([{ height: `${r.li.offsetHeight}px`, opacity: 1 }, { height: "0px", opacity: 0 }], { duration: 180, delay: wait, easing: EASE, fill: "forwards" }));
  r.timer = setTimeout(() => drop(r), wait + 180);
}

/* Draws a list again with paintIt(), keeping the rows that are moving, and lets whatever ends up somewhere else glide there: a card, a row, or what's under a line that went away.
   smooth: do that too when nothing is leaving or coming. The page stays where it is */
function redraw(box, paintIt, smooth = false) {
  const out = [...going.values()].filter(({ li }) => box.contains(li) && !li.parentNode.closest(".going"));
  if (calm.matches || !(out.length || coming.size || smooth)) { coming.clear(); return paintIt(); }
  const view = box.id === "diary" ? document.scrollingElement : box, y = view.scrollTop, old = box.firstElementChild, was = places(box);
  const leaving = out.map((r) => {
    const { li } = r, after = [];
    for (let next = li.nextElementSibling; next; next = next.nextElementSibling) after.push(next);
    return { r, after, up: keyOf(li.parentNode.closest("li, .cat, .inmeal")), top: topOf(li), high: li.offsetHeight, seen: getComputedStyle(li).opacity, x: xOf(r.parts[0]) };
  });
  if (coming.size) box.drawn = null; // the same words may have been drawn before it left
  paintIt();
  if (box.firstElementChild === old) return; // nothing had changed

  let now = places(box);
  const turned = new Map(); // Undo came before they were gone
  for (const l of leaving) {
    const { li, key } = l.r, twin = now.get(key)?.el, up = now.get(l.up)?.el, list = up && (up.tagName === "UL" ? up : up.querySelector(":scope > ul"));
    if (twin && coming.has(key)) { turned.set(key, l); drop(l.r); }
    else if (twin) twin.replaceWith(li); // drawn before it was saved
    else if (list) list.insertBefore(li, l.after.map((s) => (list.contains(s) ? s : now.get(keyOf(s))?.el)).find((s) => s?.parentNode === list) || null);
    else drop(l.r); // its meal is closed, or it's another day
  }
  view.scrollTop = y; // a list that was shorter for a moment may have moved the page

  const isNew = (li) => !!li && coming.has(keyOf(li)) && !was.has(keyOf(li));
  const back = [...now.values()].map(({ el }) => el).filter((el) => el.tagName === "LI" && isNew(el) && !isNew(el.parentNode.closest("li")))
    .map((li) => ({ li, high: li.offsetHeight, side: coming.get(keyOf(li)), start: turned.get(keyOf(li)) }));
  coming.clear();
  const [from, to] = view === box ? [topOf(box), box.getBoundingClientRect().bottom] : [0, $("tabs").getBoundingClientRect().top];
  if (back.length && !back.some(({ li }) => li.getBoundingClientRect().bottom > from && topOf(li) < to)) return; // off the screen: it's just there again
  for (const { li, start } of back) { li.classList.add("coming"); li.style.height = `${start?.high || 0}px`; }
  view.scrollTop = y;

  now = places(box);
  const shift = (key) => (was.has(key) && now.has(key) ? was.get(key).top - now.get(key).top : 0);
  const glide = (el, by) => { if (Math.abs(by) > 0.5) el.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 180, easing: EASE }); };
  for (const [key, { el }] of now) { // each one only moves what the one around it doesn't
    const up = el.parentElement.closest(MOVERS);
    if (was.has(key)) glide(el, shift(key) - (up ? shift(keyOf(up)) : 0));
    else if (el.matches(".all, .note")) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
  }
  for (const { r, top, up } of leaving) if (r.li.isConnected) glide(r.li, top - topOf(r.li) - shift(up));
  for (const { li, high, side, start } of back) {
    const how = { duration: 250, easing: EASE }, x = start ? start.x : side * (li.offsetWidth + 20);
    li.style.height = "";
    li.animate([{ height: `${start?.high || 0}px`, opacity: start?.seen ?? 0 }, { height: `${high}px`, opacity: 1 }], how);
    for (const part of li.children) part.animate([{ transform: `translateX(${x}px)` }, { transform: "none" }], how);
    setTimeout(() => li.classList.remove("coming"), 250);
  }
}

// Servings go 0.25, 0.5, 1, 2, 3... Grams go in tens, and drinks in 50 ml. Any other number can be typed.
function step(dir) {
  const n = amountNow();
  const by = weightUnit(flow.food) === "ml" && flow.food.grams >= 100 ? 50 : 10;
  const next = unitNow() === "g" ? Math.max(5, (dir > 0 ? Math.floor(n / by) + 1 : Math.ceil(n / by) - 1) * by)
    : dir > 0 ? (n < 1 ? Math.min(1, n * 2 || 0.25) : Math.floor(n) + 1) : (n <= 1 ? Math.max(0.25, n / 2) : Math.ceil(n) - 1);
  setAmount(next);
  live();
}

async function download(filename, rows) {
  try { await S.files.save({ filename, data: toCsv(rows) }); toast("File saved"); } catch (e) {
    if (e?.code !== "declined") toast(e?.code === "host_unavailable" ? "The app can't save files here. Open this page in a browser to download them." : "That file didn't save. Try again.");
  }
}

/* ---------- Events ---------- */
// The dark part beside a sheet. A tap there has to start there too: selecting text and letting go outside isn't one
const beside = ({ target, clientX: x, clientY: y }) => { const { left, right, top, bottom } = $("sheet").getBoundingClientRect(); return target === $("sheet") && (x < left || x > right || y < top || y > bottom); };
let pressedBeside = false;
document.addEventListener("pointerdown", (e) => { pressedBeside = beside(e); });
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-do]"), low = el?.closest("#sh-f, #picks"), row = e.target.closest("#diary .row"); // asked first: the button may be gone afterwards
  if (el) act[el.dataset.do](el);
  if (pressedBeside && beside(e) && insideMeal() && ($("add-q") || $("is-q") || $("amt"))) openMeal(); // not from a form: what you typed there would be lost
  if (S.lit && !row) { S.lit = ""; draw(); } // a tap anywhere else takes the highlight away
  if (low && e.detail) notATap(500, e); // another button comes where this one was, so tapping twice by accident does nothing. detail is 0 for the Enter key
});
document.addEventListener("input", ({ target: t }) => {
  if (/^(add|lib)-q$/.test(t.id) && readCode(t.value) && S.foods) { const { value } = t; t.value = ""; if (openShared(value, toList())) return; } // a code pasted into a search
  if (t.id === "lib-q") S.picked = null;
  if (/^(add|lib|tr|is)-q$/.test(t.id)) { limit = 60; draw(); }
  if (t.id === "amt") live();
  if (/^f-(carbs|fibre|sugar|unit)$/.test(t.id) || t.name === "f-in") fibreBox();
  if ($("f-estimate") && (/^f-(kcal|protein|carbs|fat|fibre)$/.test(t.id) || t.name === "f-in")) {
    const food = readForm();
    $("f-estimate").hidden = food.kcal != null || MACROS.filter(([k]) => food[k] != null).length < 2;
    $("f-estimate").querySelector("button").textContent = `Use ${show(caloriesFromMacros(food))} calories`;
  }
  if (t.id === "f-serving" || t.id === "f-grams") { matchSize(t.id.slice(2)); startBox(); spoonBoxes(); }
  if (t.dataset.nameAt) flow.names[t.dataset.nameAt].name = t.value;
  if (t.id === "w-by") S.pour = t.value;
  if (t.id === "y-name") offerFoods();
  if (t.id === "f-start") t.dataset.auto = t.value.trim() ? "" : "1"; // emptied: back to one serving
  if (t.id === "f-tea" || t.id === "f-spoon") spoonBoxes(t.id.slice(2));
  if (t.id.startsWith("g-")) suggest();
  if (t.id === "m-name") { flow.draft.name = t.value; $("sh-t").textContent = mealTitle(flow.draft); }
  if (t.id === "r-name") flow.review.name = t.value;
  if (t.name === "r-in") flow.review.fibreIn = fibreInNow("r-in");
  if (t.id === "paste") { // a jump in length is a paste, so read it straight away; typing waits for the button
    const jump = t.value.length - pasteLength;
    pasteLength = t.value.length;
    if (jump > 12) act.readPaste();
  }
  if (t.id === "c-type") { // the slashes come by themselves, and the last number of the year goes there
    const n = t.value.replace(/^(\d)\D+/, "0$1/").replace(/^(\d\d)\D+(\d)\D+/, "$1/0$2/").replace(/\D/g, "").slice(0, 8), text = [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join("/");
    if (t.value !== text) t.value = text;
    $("c-err").hidden = true;
    if (n.length === 8) goTyped();
  }
  if (t.id === "b-paste") {
    const jump = t.value.length - pasteLength;
    pasteLength = t.value.length;
    if (jump > 40) act.readBackup();
  }
});
document.addEventListener("change", ({ target: t }) => {
  if (t.id === "g-swipe") { S.swipe = t.value; saveView(); return; }
  if (t.name === "g-top") { S.fibre = t.value === "4"; saveView(); return; }
  if (t.name === "g-weight") { S.lb = t.value === "lb"; saveView(); return; }
  if (t.id === "to") flow.slot = t.value;
  if (t.id === "a-slot" && $("a-go").dataset.follows) $("a-go").textContent = `Log to ${slotName(t.value)}`;
  if (t.name === "add-kind" || t.name === "lib-kind") { S.picked = null; S.kind = t.value; limit = 60; draw(); }
  if (t.name === "macro") { S.macro = t.value; draw(); $("sh-b").scrollTop = 0; $("k-found").querySelector(":checked").focus({ preventScroll: true }); }
  if (t.name === "unit") {
    const n = amountNow(), { food } = flow, was = flow.unit;
    // to grams or back keeps the same quantity; picking a spoon starts at 1
    setAmount(t.value === "g" ? n * unitSize(food, was) : was === "g" && t.value === "serving" ? n / food.grams : 1);
    flow.unit = t.value;
    live();
  }
  if (t.id === "f-startin") startBox();
  if (t.id === "f-measure") { startBox(); spoonBoxes("measure"); }
  if (t.id === "shoot" || t.id === "choose") readPhotos([...t.files]);
  if (t.id === "b-file" && t.files[0]) t.files[0].text().then((text) => $("b-err") && openBackupText(text));
  if (t.name === "which") openConnect(t.value);
  if (t.name === "again") $("y-err").hidden = true; // it may have asked for this choice
  if (t.closest(".tick")) { flow.review.found[Number(t.dataset.i)].on = t.checked; countReview(); }
  if (t.id === "together") { flow.review.together = t.checked; $("r-wrap").hidden = !t.checked; if (t.checked) $("r-name").focus(); }
  if (t.id === "m-folder") {
    const { draft } = flow;
    if (t.value === "+") openFolderForm({ name: "", parent: draft.folder }, (id) => { draft.folder = id; openMeal(); }, openMeal); else draft.folder = t.value;
  }
  if (t.id.startsWith("g-")) saveTargets();
});
// Letting go after a swipe or a long press isn't a tap. at: a tap just before, to ignore only another one in the same place
function notATap(wait = 60, at = null) {
  const tap = new AbortController();
  addEventListener("click", (c) => { if (at && Math.hypot(c.clientX - at.clientX, c.clientY - at.clientY) > 40) return; c.stopPropagation(); c.preventDefault(); }, { capture: true, signal: tap.signal });
  setTimeout(() => tap.abort(), wait);
}
// Keeping a finger on a food starts choosing foods, with that one ticked: in the diary to save as a meal or remove, in a meal to remove, in the list to add to a meal.
// On a folder or a meal in the Foods tab, it starts choosing those, to remove
function holdToPick(row, e) {
  const stop = new AbortController(), on = (name, run) => document.addEventListener(name, run, { signal: stop.signal }), { id } = row.dataset;
  const timer = setTimeout(() => {
    stop.abort();
    document.addEventListener("pointerup", () => notATap(), { once: true });
    navigator.vibrate?.(15);
    if (row.dataset.do === "item") return openMeal(new Set([flow.draft.items[row.dataset.i]]));
    if (row.closest("#add-found")) return pickFoods(new Set([id]));
    S.picked = new Set();
    if (row.closest(".sorts")) return act.pickSaved(row);
    act.pick(row); // a food inside an open meal is ticked on its own, and the meal's name ticks them all
  }, 450);
  const end = () => { clearTimeout(timer); stop.abort(); };
  on("pointermove", (m) => { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > 8) end(); });
  on("pointerup", end); on("pointercancel", end);
}
// What can be held: foods in the diary, in a meal, and in the list while adding to a meal, and your folders and meals in the Foods tab
const holdable = (el) => el.closest(`#diary .row, .inmeal .row, .sorts .row${flow?.from === "meal" ? ", #add-found .row" : ""}`);
document.addEventListener("contextmenu", (e) => { if (holdable(e.target)) e.preventDefault(); }); // a long press there has its own job
/* Follows a finger that goes sideways. ways: "left", "right" or "both". Up and down still scrolls. start() may refuse, with false. move(by) hears how many px it is from
   where it came down, and 0 on the wrong side, and how many down. end(by, speed) hears that it let go, in px per ms, or 0 and 0 when the browser took the finger over.
   level: how many times further sideways than up or down it has to go. In between, it waits to see which it becomes, and start() hears how far that was */
function sideways(e, ways, { start, move, end, level = 1 }) {
  const stop = new AbortController(), on = (name, run) => document.addEventListener(name, (m) => { if (m.pointerId === e.pointerId) run(m); }, { signal: stop.signal });
  let by = 0, moving = false, waited = 0, trail = [[e.timeStamp, 0]]; // trail: the last 80 ms, for the speed. From where it came down, because a quick flick may be heard only once
  on("pointermove", (m) => {
    const x = m.clientX - e.clientX, y = m.clientY - e.clientY, right = x > 0;
    if (!moving) {
      if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
      if (Math.abs(x) >= Math.abs(y) && Math.abs(x) < Math.abs(y) * level) { waited = Math.abs(x); return; }
      if (Math.abs(y) > Math.abs(x) || (ways !== "both" && ways !== (right ? "right" : "left")) || start?.(waited) === false) return stop.abort();
      moving = true;
    }
    by = ways === "both" || (ways === "right") === right ? x : 0;
    trail = [...trail.filter(([at]) => m.timeStamp - at < 80), [m.timeStamp, by]];
    move(by, y);
  });
  for (const name of ["pointercancel", "pointerdown"]) on(name, () => { stop.abort(); if (moving) end(0, 0); }); // down again: letting go was never heard
  on("pointerup", (u) => {
    stop.abort();
    if (!moving) return;
    notATap();
    const [at, x] = trail[0], [last, to] = trail.at(-1);
    end(by, last > at && u.timeStamp - last < 80 ? (to - x) / (last - at) : 0);
  });
}
// The message at the bottom goes off either side
function swipeNote(note, e) {
  const put = (x) => { note.style.transform = x; };
  sideways(e, "both", { move: (by) => put(`translateX(${by}px)`), end(by) {
    if (Math.abs(by) < Math.min(110, note.offsetWidth * 0.3)) return put("");
    put(`translateX(${by > 0 ? 110 : -110}%)`);
    setTimeout(() => { note.hidden = true; put(""); }, 160);
  } });
}
/* From one day to the next. The whole page follows the finger, with the day before and the day after beside it, so it's clear that all of it is another day. The arrows move it the same way.
   Only the arrows, + Log and the menu stay.
   turn: the page on its way. {x} under a finger, or {by, from, high, done, lead} gliding to its place. by is 1 or -1 for the day that comes in, and 0 when it's the same one. high is how tall the purple was.
   lead is the glide of the cards, which keeps the time for the rest.
   end: it started in the empty space under the last card. Then the new day opens at its end too, so that space is there again for the next swipe. At its top there would be a food under the same finger,
   and the next swipe would take it off. The days can then be scrolled to different places, so each one beside this one is a whole page (.whole) and the arrows move along.
   sides: the days beside it, by -1 and 1, as pictureOf() gives them, with how much taller they are in the purple (more). near: what was eaten on them, by date.
   The page is drawn again whenever something is saved or read, so turning() puts everything back where it was */
let turn = null, sides = {}, near = new Map(), atEnd = ""; // atEnd: the day that has to open at its end, as soon as it's drawn
const TURN = 280, wide = () => document.documentElement.clientWidth;
const clamp = (x, most) => Math.max(-most, Math.min(most, x));
// For someone who asked for less motion only the date follows the finger, and the rest is there at once
const movers = () => (turn?.end ? (calm.matches ? [] : [$("view"), $("band"), $("mini"), ...document.querySelectorAll(".whole")])
  : [$("d-strip"), ...(calm.matches ? [] : [$("d-page"), $("diary"), ...document.querySelectorAll("#band > .side")])]).filter(Boolean);
// What another day looks like. Only to look at: without ids, and nothing in it can be tapped. end: as a whole page, and otherwise as the parts that slide
function pictureOf(date, day, end) {
  const now = { date: S.date, day: S.day, picked: S.picked, lit: S.lit }, plain = (html) => html.replace(/ id="[^"]*"/g, "");
  Object.assign(S, { date, day, picked: null, lit: "" });
  try {
    const list = `<div class="wrap">${plain(diaryHtml())}</div>`;
    return end ? { whole: `<div class="pic"><div class="band"><div class="wrap">${plain(topHtml())}</div></div>${list}</div><div class="slim">${plain(miniHtml())}</div>` } : { label: dayLabel(date), top: plain(dayTop()), list };
  } finally { Object.assign(S, now); }
}
// Puts a whole page beside this one at its end, or at the place where you left it, with the small line it has there
function scrollWhole(box, at) {
  const [pic, slim] = box.children;
  pic.style.marginTop = `${-(at ?? Math.max(0, pic.offsetHeight - innerHeight))}px`; // offsetHeight is a whole number, like the end of a real page
  small(slim, pic);
}
// Reads the days beside this one when a swipe starts
async function lookBeside(end) {
  const { date } = S;
  await Promise.all([-1, 1].map(async (by) => {
    const there = shiftDay(date, by), day = calm.matches ? null : await S.store?.day(there).catch(() => null);
    if (day && S.date === date) { near.set(there, day); sides[by] = pictureOf(there, { date: there, ...day, sure: true }, end); }
  }));
  if (turn && S.date === date) { dropSides(); turning(); }
}
const dropSides = () => { for (const el of document.querySelectorAll(".side")) el.remove(); };
function turning() {
  const strip = $("d-strip"), page = $("d-page"), band = $("band"), t = turn;
  if (!t) return;
  if (!strip) return endTurn(); // you went on to another screen
  document.body.classList.add("sliding");
  document.body.classList.toggle("led", !t.done);
  document.body.classList.toggle("paged", !!t.end);
  for (const by of [-1, 1]) {
    const it = sides[by], put = (box, kind, html) => { if (!html || box.querySelector(`:scope > .side[data-by="${by}"]`)) return; box.insertAdjacentHTML("beforeend", `<div class="side ${kind}" data-by="${by}" style="left:${by * wide()}px" inert aria-hidden="true">${html}</div>`); return box.lastElementChild; };
    if (t.end) { const made = it && !calm.matches && put(document.body, "whole", it.whole); if (made) scrollWhole(made, it.at); continue; }
    put(strip, "beside", it?.label || dayLabel(shiftDay(S.date, by)));
    if (calm.matches || !it) continue;
    const top = put(page, "", it.top);
    if (top && !t.done) it.more = top.offsetHeight - page.offsetHeight + (parseFloat(page.style.paddingBottom) || 0);
    put(band, "list", it.list);
  }
  if (!t.done) {
    const moving = movers();
    for (const el of new Set([band, ...moving])) { for (const a of el.getAnimations()) a.cancel(); if (moving.includes(el)) el.style.transform = `translateX(${t.x}px)`; } // it may be caught while it was still gliding
    if (t.end) return;
    // a day that's taller in the purple, by a line that says "over", makes room for itself as soon as it comes in
    const more = sides[-Math.sign(t.x)]?.more, room = more > 0 ? `${more * Math.min(1, Math.abs(t.x) / 50)}px` : "";
    if (page.style.paddingBottom !== room) page.style.paddingBottom = room;
    return;
  }
  letGo();
  const spent = t.lead?.currentTime || 0; // nothing yet: the browser starts the clock with the first picture it shows, so a slow phone skips nothing
  const glide = (el, from, to) => { const a = el.animate([from, to], { duration: TURN, easing: "cubic-bezier(.2,.7,.2,1)" }); if (spent) a.currentTime = spent; return a; };
  for (const el of movers()) {
    if (t.done.has(el)) continue;
    t.done.add(el);
    const a = glide(el, { transform: `translateX(${t.from}px)` }, { transform: "none" });
    if (el.id === (t.end ? "view" : "diary")) { t.lead = a; a.onfinish = () => { if (turn === t) endTurn(); }; }
  }
  if (t.end) return;
  t.tall?.cancel();
  const high = band.offsetHeight;
  if (Math.abs(high - t.high) > 0.5) t.tall = glide(band, { height: `${t.high}px` }, { height: `${high}px` }); // so the cards don't jump
}
const letGo = () => { for (const el of [$("d-strip"), $("d-page"), $("diary"), $("band"), $("view"), $("mini"), ...document.querySelectorAll(".side")]) if (el) el.style.transform = el.style.paddingBottom = ""; };
function endTurn() {
  turn = null; sides = {}; near.clear();
  document.body.classList.remove("sliding", "led", "paged");
  letGo(); dropSides();
  $("view").style.minHeight = "";
}
// One that started in the other place may still be gliding, with other parts of the page: it's there at once
function finishOther(end) {
  if (!turn || !!turn.end === end) return;
  for (const el of [$("band"), ...movers()]) for (const a of el.getAnimations()) a.cancel();
  endTurn();
}
function turnDay(by, end = false) {
  if (!$("d-strip")) return endTurn();
  finishOther(end);
  const to = shiftDay(S.date, by), view = $("view"), t = calm.matches ? null : { by, end, from: xOf(end ? view : $("d-strip")) + by * wide(), high: $("band").offsetHeight, done: new Set() };
  if (by) {
    if (t && !end) view.style.minHeight = `${view.offsetHeight}px`; // a day that's still being read is short for a moment, and the page would jump up
    dropSides();
    sides = t ? { [-by]: { ...pictureOf(S.date, S.day, end), at: scrollY } } : {};
    S.picked = null;
    atEnd = end ? to : "";
  }
  turn = t;
  if (by) showDay(to, near.get(to)); else turning();
  if (t) setTimeout(() => { if (turn === t) endTurn(); }, TURN + 1000); else endTurn(); // in case the phone was put away half way
}
// The empty space under the last card, down to the menu. Not on + Log, on a message or in a sheet over the day
function underCards(x, y) {
  const under = document.elementFromPoint(x, y), view = $("view"), last = [...document.querySelectorAll("#diary > .cat")].at(-1);
  return S.tab === "diary" && !!last && !!under && (under.contains(view) || view.contains(under)) && y > last.getBoundingClientRect().bottom;
}
/* The whole purple top of the Diary, the line with "Expand all" as far as the first card (#band::after in index.html), and the empty space under the last one. Only where the finger comes
   down counts: from here it never removes a food, and from a card it never changes the day. In the box for the water, a mouse selects what's typed, and so does a finger while you're typing.
   It asks what's really under the finger, because Chrome gives a finger just above a card to its "Breakfast +" */
const sweepsDay = ({ target, pointerType, clientX: x, clientY: y }) => S.tab === "diary" && (!!document.elementFromPoint(x, y)?.closest("#band, .all") || underCards(x, y)) && !(target.matches("input") && (pointerType === "mouse" || target === document.activeElement));
// 48 px or more and quick, or about 110 when it's slow, opens the day beside it. A finger that's on its way back, or went up or down after all, doesn't
function swipeDay(e) {
  const end = underCards(e.clientX, e.clientY);
  let from = 0, skip = 10, down = 0;
  sideways(e, "both", {
    level: 1.5,
    start(waited) {
      finishOther(end);
      from = xOf($(end ? "view" : "d-strip")); skip = Math.max(skip, waited); lookBeside(end);
    },
    // without the px that told it from a tap, so it doesn't jump
    move(by, y) { down = y; turn = { end, x: clamp(from + by - clamp(by, skip), Math.max(Math.abs(from), wide())) }; turning(); },
    end(by, speed) {
      const side = Math.sign(by), far = Math.abs(by), quick = speed * side;
      const go = far >= 48 && far >= Math.abs(down) * 1.5 && (quick > 0.3 || (quick > -0.1 && turn.x * side > Math.min(100, wide() * 0.3)));
      if (go && document.activeElement?.id === "w-by") document.activeElement.blur(); // the keyboard goes away, as it does for an arrow
      turnDay(go ? -side : 0, end);
    },
  });
}
// A food or a whole meal in the Diary, or a food in a meal. Only how far it went decides whether it's removed, never how fast
function swipeRow(row, e) {
  let li, parts, least;
  sideways(e, S.swipe, {
    start() {
      if (S.picked || flow?.picked) return false; // holding it started choosing
      if (!row.isConnected) row = row.id && $(row.id); // the list was drawn again under a finger that hadn't moved yet
      li = row && row.closest("li");
      if (!li || li.closest(".going") || held.has(li)) return false;
      for (const a of li.getAnimations({ subtree: true })) a.finish(); // Undo may still be bringing it back
      li.classList.remove("coming");
      parts = [...li.children];
      least = Math.min(110, row.offsetWidth * 0.3);
      held.add(li);
      li.classList.add("swiped");
      li.insertAdjacentHTML("beforeend", `<span class="bin" aria-hidden="true">${ICON.bin}<i>Remove</i></span>`);
    },
    move(by) {
      const x = by > 0 ? Math.max(0, by - 10) : Math.min(0, by + 10); // the first 10 px told it from a tap. Leaving them out keeps the row from jumping to the finger
      li.classList.toggle("right", by > 0);
      li.classList.toggle("ready", Math.abs(by) >= least);
      for (const part of parts) part.style.transform = `translateX(${x}px)`;
    },
    end(by, speed) { if (li.isConnected && Math.abs(by) >= least) takeAway(li, row, parts, Math.sign(by), speed); else glideBack(li, parts); },
  });
}
function glideBack(li, parts) {
  const end = () => { li.classList.remove("swiped", "right", "ready"); li.querySelector(":scope > .bin")?.remove(); held.delete(li); if (late) draw(); };
  held.add(li);
  li.classList.remove("ready");
  for (const part of parts) {
    if (!calm.matches) part.animate([{ transform: part.style.transform || "none" }, { transform: "none" }], { duration: 180, easing: "ease-out" });
    part.style.transform = "";
  }
  if (calm.matches) end(); else setTimeout(end, 180);
}
// Removes what was swiped, and gives back whether it was saved, or nothing when it wasn't there any more
function removeRow(li, row, side) {
  const { id, do: job } = row.dataset;
  if (job === "item") return flow?.draft?.items.includes(li.item) ? (dropItems(new Set([li.item]), side), true) : null;
  const list = (S.day?.entries || []).filter((e) => (job === "unfold" ? e.group : e.id) === id);
  return list.length ? dropEntries(S.date, list, job === "unfold" ? list[0].groupName : list[0].name, side) : null;
}
// Swiped far enough: it's removed, and slides on at the speed of the finger. A meal goes along with its last food
function takeAway(li, row, parts, side, speed) {
  const meal = li.parentNode.closest("li"), all = meal?.querySelectorAll(".in > li:not(.going)").length === 1 ? meal : li;
  const x = xOf(parts[0]), off = side * (li.offsetWidth + 20), r = { li: all, key: keyOf(all), parts, moves: [], at: performance.now() };
  held.delete(li);
  if (!calm.matches) {
    const duration = Math.min(170, Math.max(120, Math.abs(off - x) / Math.max(0.01, speed * side)));
    going.set(r.key, r);
    all.inert = true;
    all.classList.add("going");
    r.moves = parts.map((part) => part.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${off}px)` }], { duration, easing: "cubic-bezier(.3,.5,.6,1)", fill: "forwards" }));
  }
  if ($("diary")) $("diary").drawn = null; // what's on the screen isn't what was drawn any more
  Promise.resolve(removeRow(li, row, side)).then((ok) => {
    if (r.undone) return;
    if (ok) { if (row.dataset.do !== "item") draw(); return closeUp(r); }
    const now = xOf(parts[0]); // it couldn't be saved, so it's still there
    for (const m of r.moves) m.cancel();
    for (const part of parts) part.style.transform = `translateX(${now}px)`;
    if (going.get(r.key) === r) going.delete(r.key);
    all.inert = false;
    all.classList.remove("going");
    late = true;
    glideBack(li, parts);
  });
}
document.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button) return;
  const note = e.target.closest("#toast"), row = !S.picked && !flow?.picked && holdable(e.target);
  if (note) return swipeNote(note, e);
  if (sweepsDay(e)) return swipeDay(e);
  if (row) holdToPick(row, e);
  if (row && S.swipe !== "off" && !row.closest("#add-found, .sorts")) swipeRow(row, e);
});
const settle = () => { for (const r of [...going.values()]) drop(r); }; // before counting places: a row on its way out has none
document.addEventListener("pointerdown", (e) => { const grip = e.isPrimary && !e.button && e.target.closest(".grip"); if (grip) { settle(); dragRow(grip, e); } });
document.addEventListener("keydown", (e) => {
  if (e.target.matches?.(".grip") && /^Arrow(Up|Down)$/.test(e.key)) {
    settle();
    const li = e.target.closest("li");
    e.preventDefault();
    return moveRow(e.target, [...li.parentNode.children].indexOf(li) + (e.key === "ArrowUp" ? -1 : 1));
  }
  if (e.target.matches?.("#c-list button") && /^Arrow/.test(e.key)) { // a day or a week further, with a keyboard
    const days = [...document.querySelectorAll("#c-list button")];
    e.preventDefault();
    return days[days.indexOf(e.target) + { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]]?.focus();
  }
  if (e.key !== "Enter" || e.target.tagName !== "INPUT" || e.isComposing || /checkbox|radio|file/.test(e.target.type)) return;
  e.preventDefault(); // or the same key press would also press whichever button gets the focus next
  if (e.target.type === "search") e.target.blur(); // hides the phone keyboard so the results can be seen
  else if (e.target.id === "ai-key") act.useKey();
  else if (e.target.id === "c-type") goTyped();
  else if (flow?.picked) e.target.blur(); // the button removes foods then, and Enter in the name shouldn't
  else if (e.target.closest("dialog")) $("sh-f").querySelector(".pri")?.click();
  else e.target.blur(); // the targets in Settings save when you leave the box
});
// Escape, or the phone's back gesture. The browser may close the sheet without asking first, and then the meal or the form opens again
$("sheet").addEventListener("cancel", (e) => { const back = wayBack(); if (e.target === $("sheet") && back) { e.preventDefault(); back(); } });
$("sheet").addEventListener("close", () => { if (flow && !$("sheet").open) { const back = wayBack(); if (back) back(); else tidyUp(); } });

/* ---------- Starting up ---------- */
let stopDay = null, lateTimer, soon;
const lost = (e) => {
  S.broken = ON_PHONE ? "This browser isn't letting the app keep anything. If this is a private or incognito window, open the app in a normal one." : "Your food log can't be reached right now. Close this page and open it again.";
  console.error(e);
  draw();
};

// known: what was eaten that day, when it was read a moment ago. Only to show straight away: it isn't sure, so changeDay() reads the day again before it saves anything
function showDay(date, known) {
  S.date = date;
  S.day = known ? { date, ...known, sure: false } : null;
  S.late = false;
  clearTimeout(lateTimer); clearTimeout(soon);
  lateTimer = setTimeout(() => { S.late = true; draw(); }, 10000);
  stopDay?.();
  stopDay = S.store?.watchDay(date, (day, sure) => { clearTimeout(soon); if (sure) clearTimeout(lateTimer); S.day = { date, ...day, sure }; draw(); }, lost);
  if (turn?.by && !known) soon = setTimeout(draw, 60); else draw(); // the day before stays a few ms longer, so an empty one never flashes by
}

// When the page has been left open overnight, today's diary moves on to the new day
document.addEventListener("visibilitychange", () => {
  if (document.hidden || dayKey() === S.today) return;
  const wasToday = S.date === S.today;
  S.today = dayKey();
  if (wasToday) showDay(S.today); else draw();
});

/* Keeps the app itself on the phone, so it opens without a connection (see sw.js), and says when a new version has arrived */
function keepOnPhone() {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return;
  let running = !!serviceWorker.controller; // false on the very first visit, which isn't an update
  serviceWorker.addEventListener("controllerchange", () => { if (running) toast("There's a new version of the app.", "Open it", () => location.reload()); running = true; });
  serviceWorker.register("sw.js").then((worker) => document.addEventListener("visibilitychange", () => { if (!document.hidden) worker.update().catch(() => {}); })).catch(() => {});
}
/* An iPhone's keyboard slides over the page. This tells the styles how much still shows, so a sheet's button stays above it.
   Android makes the page itself shorter (interactive-widget in index.html), so nothing is hidden there and this does nothing. */
function aboveKeyboard() {
  const seen = visualViewport, { classList, style } = document.documentElement, typing = seen.scale < 1.05 && innerHeight - seen.height > 120;
  classList.toggle("typing", typing);
  if (typing) { style.setProperty("--shown", `${seen.height}px`); style.setProperty("--from", `${seen.offsetTop}px`); }
}

for (const moved of ["scroll", "resize"]) addEventListener(moved, () => small(), { passive: true });
// + Log makes room: it floats over the calories, so it goes away while you scroll down to read. It's back when you scroll up a little,
// and at the end of the day, where there's nothing under it
let scrolledFrom = 0, pageEnd = 0;
addEventListener("scroll", () => {
  const end = document.documentElement.scrollHeight - innerHeight, y = Math.min(Math.max(scrollY, 0), end); // Safari bounces past both ends
  const middle = y > 8 && y < end - 8, grew = end !== pageEnd; // logging a food moves the page too, and that isn't reading
  pageEnd = end;
  if (middle && !grew && Math.abs(y - scrolledFrom) < 8) return; // a finger that trembles
  if (!middle || !grew) $("t-add").classList.toggle("away", middle && y > scrolledFrom);
  scrolledFrom = y;
}, { passive: true });
if (window.visualViewport) for (const moved of ["resize", "scroll"]) visualViewport.addEventListener(moved, aboveKeyboard);
document.addEventListener("touchstart", () => {}, { passive: true }); // without this, Safari doesn't show a button being pressed
addEventListener("beforeinstallprompt", (e) => { S.install = e; draw(); });
addEventListener("appinstalled", () => { S.install = null; draw(); });

async function begin(before) {
  // after an update to the app: go back to the same day, tab and half-made meal or food
  if (before?.tab) { S.tab = before.tab; if (before.date !== before.today) S.date = before.date; }
  draw();
  if (ON_PHONE) {
    try { S.store = await phoneStore(); } catch (e) { return lost(e); }
    S.files = phoneFiles;
    keepOnPhone();
    S.ai = useAi(await S.store.one("ai"), askApp);
    S.backup = await S.store.one("backup");
    if (!S.backup.since) await S.store.putOne("backup", { ...S.backup, since: Date.now() }).catch(() => {});
    S.store.watchOne("backup", (backup) => { S.backup = backup; draw(); }, () => {});
    finishLogin().then((connection) => connection && (S.tab = "settings", keepAi(connection)), (e) => { S.tab = "settings"; draw(); openConnect(undefined, CONNECT_ERRORS[e?.code] || CONNECT_ERRORS.login_failed); });
  } else {
    const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    const uid = await user?.id();
    if (!db || !uid) return lost("no database for this viewer");
    S.store = claudeStore(db, uid);
    window.claude.use("sample").then(async (sample) => {
      if (!sample) return;
      const limits = await sample.limits().catch(() => null);
      S.ai = { name: "Claude", company: "Anthropic", json: (prompt, options) => sample.json(prompt, options), photos: limits?.images?.maxCount || 0, web: !!limits?.webSearch };
      draw();
      if (flow?.ways) openNew(); // it was opened a moment too early to offer photos
    }).catch(() => {});
    window.claude.use("downloads").then((d) => { S.files = d; draw(); }).catch(() => {});
  }
  // the Foods tab starts on your meals as soon as it's known that you have some
  let picked = false;
  const pickKind = () => { if (!picked && !flow && (S.meals.length || S.folders.length)) { picked = true; S.kind = "meal"; shownTab = ""; } };
  const freshMeals = () => { S.meals = S.mealsKept.map((m) => ({ ...m, items: m.items.map((i) => freshItem(i, i.food && findFood(i.food))) })); };
  S.store.watchList("foods", (list, sure) => { S.own = list.length; const first = !S.foods; S.foods = withMine("foods", list.map(refresh)); freshMeals(); S.sure ||= sure; draw(); if (first) openLink(); }, lost);
  addEventListener("hashchange", () => { if (S.foods) openLink(); });
  S.store.watchList("folders", (list) => { S.folders = withMine("folders", list); pickKind(); draw(); }, lost);
  S.store.watchList("meals", (list) => { S.mealsKept = withMine("meals", list); freshMeals(); pickKind(); draw(); }, lost);
  S.store.watchOne("order", (order) => { if (!ordering) { S.order = ownOrder(order); draw(); } }, lost);
  S.store.watchOne("slots", (slots) => { S.slots = namesFor("slots", slots); draw(); }, lost);
  S.store.watchOne("reasons", (reasons) => { S.reasons = namesFor("reasons", reasons); draw(); }, lost);
  S.store.watchOne("tried", (tried) => { S.tried = withMine("tried", tried.list || []); draw(); }, lost);
  S.store.watchOne("targets", (targets) => { S.targets = ownTargets(targets); draw(); }, lost);
  // only the first confirmed answer counts, so another device can't move you to a different folder
  S.store.watchOne("view", (view, sure) => { S.swipe = view.swipe || "left"; if (S.fibre !== (view.fibre ?? null) || S.lb !== !!view.lb) { S.fibre = view.fibre ?? null; S.lb = !!view.lb; draw(); } if (!placed) { S.folder = view.folder || ""; placed = sure; draw(); } }, lost);
  showDay(S.date);
  if (before?.draft) { flow = { from: "meal", slot: slotNow(), draft: before.draft }; openMeal(); }
  else if (before?.form && (before.form.name || before.form.kcal)) { flow = { from: "foods" }; openForm(before.form); }
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ tab: S.tab, date: S.date, today: S.today, draft: flow?.draft || null, form: $("f-name") ? readForm() : null }));
if (hot?.ready) hot.ready(begin); else begin(hot?.data);
}
