/* Makes a clean copy of this project to share or to start a new one from: the whole app, without its owner's data or history.
   Usage, from the project folder: node tools/make_template.js ../food-log-blank [new-owner/new-name]
   It copies only what Git keeps, empties my-data.js, and refuses to finish if anything of the owner's is left anywhere else.
   Everyone who uses the copy keeps their own data on their own phone. */
const fs = require("fs"), path = require("path"), vm = require("vm"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");

// my-data.js with its explanations, but with nothing in it: whatever stands between a list's own brackets goes
function blank(text) {
  for (const kind of ["foods", "folders", "meals", "order", "tried", "targets", "slots", "reasons"]) {
    const start = new RegExp(`^ {2}${kind}: (?=[[{])`, "m").exec(text);
    if (!start) continue;
    const from = start.index + start[0].length, skip = /"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|[[\]{}]/g; // texts and comments may hold brackets too
    let depth = 0, end = from;
    for (skip.lastIndex = from; ;) {
      const m = skip.exec(text);
      if (!m) throw new Error(`my-data.js: ${kind} has no end`);
      if (/^[[{]$/.test(m[0])) depth++; else if (/^[\]}]$/.test(m[0]) && !--depth) { end = skip.lastIndex; break; }
    }
    text = text.slice(0, from) + (kind === "targets" ? "{}" : "[]") + text.slice(end);
  }
  return text;
}
const data = (text) => { const box = vm.createContext({}); vm.runInContext(text + "\nthis.d = MY_DATA;", box); return JSON.parse(JSON.stringify(box.d)); };

// Words that only the owner's data can explain: ids, brands, shops, notes, and the names of folders and meals, unless they're one plain word, such as "Lunch"
function ownerWords(d) {
  const all = [...["foods", "folders", "meals", "tried"].flatMap((k) => (d[k] || []).map((o) => o.id)), ...[...(d.foods || []), ...(d.tried || [])].flatMap((o) => [o.brand, o.shop, o.note]), ...[...(d.folders || []), ...(d.meals || [])].map((o) => o.name).filter((name) => /\s/.test(name))];
  return [...new Set(all.filter((w) => w && w.length > 3))];
}
// Whether a text holds one of those as whole words: a brand called Ham isn't in "Graham"
const holds = (text, word) => new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(text);
function makeTemplate(target, repo = "OWNER/PROJECT") {
  if (fs.existsSync(target) && fs.readdirSync(target).length) throw new Error(`${target} already has something in it. Choose a new folder.`);
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\n").filter((f) => f && fs.existsSync(path.join(root, f)));
  const mine = data(read("my-data.js")), words = ownerWords(mine), left = [];
  let here = "";
  try { here = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\s*$/.exec(execFileSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" }))?.[1] || ""; } catch { /* not on GitHub */ }
  for (const f of files) {
    const to = path.join(target, f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (!/\.(js|py|sh|md|html|txt|yml|webmanifest|svg)$|^\.git/.test(f)) { fs.copyFileSync(path.join(root, f), to); continue; }
    let text = f === "my-data.js" ? blank(read(f)) : read(f);
    if (here) text = text.replaceAll(here, repo);
    fs.writeFileSync(to, text);
    for (const w of words) if (holds(text, w)) left.push(`${f}: ${w}`);
    const account = here.split("/")[0]; // inside other words too, such as a web address
    if (account && text.toLowerCase().includes(account.toLowerCase())) left.push(`${f}: ${account}`);
  }
  const empty = data(fs.readFileSync(path.join(target, "my-data.js"), "utf8"));
  if (Object.values(empty).some((v) => Object.keys(v).length)) left.push("my-data.js isn't empty");
  if (left.length) throw new Error("Something of the owner's is still in the copy. Move it to my-data.js, or use an invented example:\n  " + left.join("\n  "));
  return files.length;
}
module.exports = { makeTemplate, blank, ownerWords, holds };
if (require.main === module) {
  const [target, repo] = process.argv.slice(2);
  if (!target) { console.error("Say where: node tools/make_template.js ../food-log-blank"); process.exit(1); }
  try { console.log(`${makeTemplate(path.resolve(target), repo)} files copied to ${path.resolve(target)}, with nothing of the owner's.`); } catch (e) { console.error(e.message); process.exit(1); }
}
