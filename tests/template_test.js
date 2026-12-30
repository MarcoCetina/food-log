// Makes the blank copy the way a new project would start, and checks that it works and holds nothing of the owner's.
// Run it from anywhere: node tests/template_test.js
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process"), { makeTemplate, blank, ownerWords, holds } = require("../tools/make_template.js");
let failed = 0;
const ok = (what, passed, detail = "") => { if (!passed) failed++; console.log(`${passed ? "ok  " : "FAIL"} ${what}${passed ? "" : `   -> ${detail}`}`); };
const box = fs.mkdtempSync(path.join(os.tmpdir(), "blank-")), copy = path.join(box, "copy");
try {
  let made = 0, problem = "";
  try { made = makeTemplate(copy, "someone/their-log"); } catch (e) { problem = e.message; }
  ok("the copy holds the whole app and nothing of the owner's", made > 25 && !problem, problem);
  if (!problem) {
    const run = spawnSync(process.execPath, [path.join(copy, "tests", "logic_test.js")], { encoding: "utf8" });
    ok("the copy passes its own check", run.status === 0, run.stdout + run.stderr);
    ok("private files aren't copied", !fs.existsSync(path.join(copy, "resources")) && !fs.existsSync(path.join(copy, ".git")));
    ok("its guide names the new project", fs.readFileSync(path.join(copy, "README.md"), "utf8").includes("github.com/someone/their-log"));
    let again = ""; try { makeTemplate(copy); } catch (e) { again = e.message; }
    ok("it never writes over a folder that's in use", /already has something/.test(again), again);
  }
  // with every kind of data filled in, whatever the file holds today
  const full = 'const MY_DATA = {\n  // why\n  foods: [\n    { id: "a", name: "A ]x} \\"q\\"" }, // not the end: ],\n  ],\n  folders: [{ id: "f", name: "F" }],\n  meals: [\n    { id: "m", items: [["a", "1 g"]] },\n  ],\n  order: ["m", "f"],\n  tried: [],\n  targets: { kcal: 1 },\n  slots: [\n    { id: "s" },\n  ],\n  reasons: [],\n};\n';
  ok("every kind of data is emptied, and the explanations stay", blank(full) === "const MY_DATA = {\n  // why\n  foods: [],\n  folders: [],\n  meals: [],\n  order: [],\n  tried: [],\n  targets: {},\n  slots: [],\n  reasons: [],\n};\n", blank(full));
  ok("it knows what is the owner's", ownerWords({ foods: [{ id: "my-bar", name: "Bar", brand: "Acme", shop: "Corner" }], tried: [{ id: "note-1", name: "Bar", note: "felt odd" }] }).join() === "my-bar,note-1,Acme,Corner,felt odd");
  ok("a meal called Lunch isn't a secret, and one with its own name is", ownerWords({ folders: [{ id: "f-1", name: "Keto" }], meals: [{ id: "m-1", name: "Lunch" }, { id: "m-2", name: "Sunday Feast" }] }).join() === "Sunday Feast");
  ok("it finds whole words only", holds('brand: "Ham"', "Ham") && holds("a HAM, bar", "Ham") && holds("by A&B.", "A&B") && !holds("Graham", "Ham") && !holds("hamper", "Ham"));
} finally { fs.rmSync(box, { recursive: true, force: true }); }
process.exit(failed ? 1 : 0);
