# My food log: guide for whoever changes this app

This is the one guide for every AI and every developer. ChatGPT (Codex) reads `AGENTS.md`; Claude reads `CLAUDE.md`,
which only points here. Keep it that way: put anything worth knowing in this file, so neither AI knows more than the other.

A private food diary for one person: calories, protein, carbs, fat and water against daily targets. It's a web app
installed on an Android phone. The owner usually asks for changes from a phone and may not read code there, so finish
with one or two plain sentences about what's different.

## Rules the owner has set

1. **Everything needs to be simple.** Fewer words, fewer settings, fewer taps. When in doubt, leave it out.
2. **It works fully without AI and without a connection.** AI is an extra. No AI button or wording shows anywhere until
   one is connected; the exceptions are Settings > AI helper and the tip under Paste text. Check `S.ai` before drawing one.
3. **The data lives on the phone.** That includes the notes in Tried, which can be about health. What the owner wants an AI to manage goes
   in `my-data.js`, and nowhere else. While the project is public, ask before putting anything but foods there. No server, account, sync, analytics or new outside service unless the owner asks.
4. **Never damage saved data.** Phones hold years of diary. New fields are optional, old records must still open, and past
   days are never rewritten. See "Changing what is kept" in `store.js`.
5. **Three words, one meaning each.** "Log": I ate this. "Create": make a food, a meal or a folder for the list, which never touches the
   diary. "Add": put a food into a meal ("Add to Quick lunch", or "this meal" until it has a name), or write a note. Never "New", and
   never two of these jobs in one button. Log and Create also differ in colour and place, because the owner mixed them up when only the
   word did: **+ Log** is orange, only in the Diary, and floats at the bottom right above the menu. It goes away while you scroll down to read. **Create food** or
   **Create meal** (what the switch shows) and **Add note** are white, beside the title of Foods and Tried.
   In Foods, each Create is also a link at the end of its own list: Create folder under the folders, Create meal under the meals.
   The plus in "Lunch +" logs to Lunch. In a list the button is a word: a plus beside the calories looks as if it raises them.
   A plus never means open. Something that opens has the down arrow, which turns when it's open. How a list is sorted changes with a tap, one way after the
   other: the owner hates a dropdown there.
   Always say "calories", never kcal or energy. The one exception is "1,727.4 cal" in the small line that stays while the Diary scrolls: beside a date, the whole word has no room.
6. **The amount never remembers last time.** It starts at 1, or at what the food's own details say.
7. **Teaspoon and tablespoon are always written in full, with the weight:** "2 tablespoons (32 g)". Never tsp or tbsp.
   A food's brand comes before its amount wherever you see what you ate or what's in a meal: "Acme · 5 g" (`brandAnd()`), because two brands can have different measures.
   Every other amount is written already worked out too: "0.25 scoop", "3 biscuits (49.5 g)", never "0.25 × 1 scoop" (`servingTimes()`).
8. **Calories don't depend on macros.** The app may suggest a number (calories from macros, what a spoonful weighs), but only
   uses it when the owner taps Use. The label's calories always win, and never match the macros exactly: labels round, and meat, fibre and sweeteners don't follow 4, 4 and 9.
   **Carbs never include the fibre.** Labels from America, Canada and Japan count it in the carbs; those from New Zealand, Australia, the UK, Europe and Mexico don't.
   So a food keeps the carbs as its label prints them, plus `fibreIn`: true when the fibre is inside them. `carbsOf()` is what's counted, everywhere. The form asks
   "Can you see “kJ” on the label?" (rule 18): labels that show it keep the fibre apart. Only when it could be inside and nothing else says it: the label's own words ("Total Carbohydrate", 炭水化物,
   net carbs), energy typed in kJ, or more sugar than would be left. It can be skipped: carbs as typed can be too high, never too low. A food without a label is saved with its carbs
   already without the fibre, like USDA's. Never guess it from the calories: it was tried, and it's wrong too often. Days logged before this keep what they said. Fibre counts as 2 calories a gram in the targets.
9. **Liquids and water are in ml.** No glasses or cups for water. Water stays small on the screen: one tap is 200 ml, or the
   amount typed between the buttons, which goes back the next time the app opens. Settings can change the 200. Water is also a food, for a meal or on its
   own: search "water". The day shows both together (`waterIn()`), and each is changed where it was added.
   **Weight is on the same line, on the left,** and the water stays beside its own buttons: with the weight in between, − and + looked as if they changed it. A phone
   leaves out the word "water", because the drop says it already. Settings shows it in kg or lb, and it's always kept in kg, exactly, with its day. A tap on it, and not on
   the empty space beside it, opens the box for that day, and under it each week's average beside what was eaten that week (`weeksOf()`), because one weight alone says little.
10. **Folders for meals are optional** and can sit inside each other. Logging opens at the folder that was open last.
11. **New Zealand English** in the app, in comments and in replies: colour, fibre, litre, yoghurt.
12. **What's on the screen adds up.** What's saved is exact, and so are amounts. `total()` rounds each food once, to the one decimal that's shown, and adds up those
    numbers, so foods, meals, categories and the day always match when the owner sums them. Never round a total by itself: with whole numbers, or with one decimal, 94% of days had a sum that didn't match.
    A day stays within 1 calorie of exact. Always with `round()`, where a half goes up, and `show()` writes it. One decimal everywhere, also in the small "**P** 21g **C** 10g **F** 53g"
    under the calories and under a category (`macroShort()`): bold letters, no dots, always in that order. Only the seven numbers over the bars of the last 7 days are whole: a decimal has no room on a closed Fold.
    A food whose serving is just a weight ("300 g") is typed in grams, so 50 always means 50 g.

13. **Everything can be changed in the app, by hand.** An AI is a faster way, never the only way. Whatever is kept, or comes in through
    `my-data.js`, has a box, a choice or a button on a screen, and so does every list of names (eating categories, reasons). Add a
    field and its screen in the same change. The logic test compares `FIELDS` in `store.js` with the screens and names what's missing:
    give it a screen, and don't add it to the test's exceptions unless the app itself fills it in.

14. **The app and its owner's data never mix.** Everything of the owner's is in `my-data.js`: no brand, shop, meal, note or name of theirs
    in the code, the tests or the guides. Use invented examples (Acme, MegaMart). `tests/template_test.js` makes the blank copy on every
    publish, and names whatever slipped through.

15. **Many at once, and no accidents.** In the Diary, one tap highlights a meal and opens it, and the next closes it. A food is only highlighted by the
    first tap, to read its numbers, and a second tap opens it. An open meal has no remove button of its own: hold it or swipe it. A tap
    anywhere else takes the highlight away. Holding a food chooses several: in the Diary, in a meal, and in the list while adding to a meal. In Foods,
    holding a folder or a meal chooses several: folders are removed straight away, with Undo, and their meals stay. With a meal among them it asks first. In the
    Diary, ticking a meal ticks all its foods and opens it, so some can be unticked. Swiping
    removes one from the Diary or a meal, with Undo and no question. Deleting a food or a meal from the list asks first (`askDelete()`), with two equal
    buttons, "No, keep" and "Yes, delete", neither orange. The buttons at the bottom are the same everywhere: Delete or Remove in red words on the left, 24 px
    from the orange one, and Cancel on the right. So Delete is never where Cancel or "Yes, delete" is. Nothing that deletes without asking sits where another
    button just was, and a second tap by accident in the same place does nothing (one rule for the whole bottom, where `app.js` listens for a click).
    What has an order of its own is dragged by the dots on its left: the foods in a meal, folders, meals, eating categories and
    reasons (`dragRow()`). A folder or a meal that was never dragged comes after the others, by name (`inOrder()`).
    Whatever is opened from a meal goes back to that meal, by the cross, a tap outside, Escape or the arrow, at the food just added (`leave()`). A tap outside
    a form does nothing, so nothing typed is lost.
    A note is written in Tried, or from a food's details in Foods, never where you log. Nothing is chosen in advance, so nothing says "Don't buy again" by mistake.

16. **An idea isn't an order.** When the owner says "I like", "I think" or "maybe", or asks to analyse, compare or investigate, change nothing:
    no code, no guide, no tests. Answer in a few plain sentences, and be honest when it's a bad idea, even if the owner likes it:
    - the verdict: good, bad, or good with a change, and why, for how it works, how it looks and how simple the app stays
    - the best alternative, and leaving it as it is counts as one
    - what it costs: more taps, more clutter, or something that's lost
    - how sure you are: what's proven, and what's only your opinion
    - for looks, a picture made outside the project

    Then wait. Build it only when the owner clearly says so, such as "do it", and only what was agreed. If it isn't clear, it's an idea.

17. **A scan never changes the owner's numbers, and never makes a second food without asking.** A new barcode, or a product from Search online, asks "Is it one of your foods?" only when one
    looks alike (`lookAlikes()`). Picking one saves the barcode and nothing else (`linkCode()`), and the arrow back takes it off again. When the app missed it, or there's no connection, "It's one of my foods" does the same.
    An exact name counts even without a brand. If creating from a scan or online result would replace a saved food, ask for a different name.
    A food has one barcode, the last one scanned. In a Barcode box, "Use barcode" only fills in the number and leaves the rest of the form as typed. "Find it" is for a lookup.

18. **Assume the person knows nothing about health.** That's why they use the app. Never ask what they can't see on the pack, and never use a word that has to be learned first. The app does the thinking,
    asks only when it can't know, and says in one plain sentence what it did. Every question can be skipped, and then the mistake is on the safe side.

## How the code works

Plain HTML, CSS and JavaScript. No framework, no build step, nothing to install, so any AI or developer can change it.

| File | What it does |
| --- | --- |
| `index.html` | The page and all styles. Its Content-Security-Policy lists every outside address the app may talk to |
| `app.js` | The screens. Its first comment says where to make common changes |
| `foods.js` | Food logic without any screen: reading pasted text, adding up, search, spoons, and your weight by week |
| `store.js` | Where everything is kept, what each record holds, backup and restore |
| `online.js` | Barcodes and Open Food Facts |
| `ai.js` | The optional AI helper, with one entry for each company |
| `my-data.js` | Everything of the owner's, and only that: foods, meals, folders, notes, targets, categories. See "Changing the owner's data" |
| `share.js` | A food or a meal as a short code or a link |
| `basics.js` | 144 everyday foods from USDA, written by `tools/build_basics.py` |
| `sw.js`, `manifest.webmanifest`, `icons/`, `fonts/` | What makes it an app that opens offline |

- Comments are short but specific, so any developer can follow the code: say why, or what isn't obvious.
- A button runs `act.<its data-do>()` in `app.js`. A new screen starts with `screen()` and shows itself with `sheet()`.
- All text from food names, pasted replies, backups and the internet goes through `esc()` before it becomes HTML.
- A new file has to be added in five places: `index.html`, `FILES` in `sw.js`, `tools/make_site.sh`, `tools/make_claude_copy.sh` and the table above.
- Personal data (backups, spreadsheets, keys) never goes into this project.

## Changing the owner's data: the fast way

For "change the sodium of the oat milk", "add this label", "make a meal of these" or "raise my protein target". It should take a
minute, and touches no code:

1. Change or add the line in `my-data.js`. Its first comment explains every field. Copy the label exactly and don't round. If a
   number isn't on the label or from the maker, say so instead of guessing. Name foods as brand, product, flavour: each flavour
   is its own food. A new food gets `at`, the day you add it. With fibre, say which label it is: `fibreIn` true or false. Never change an `id` that has been published. "Opens at" is `opens`.
2. Run `node tests/logic_test.js`. It checks every line and says which food is wrong and why. Fix the food, not the check.
3. Show the owner what changed, old and new. Publish when they say so.

Nothing else is needed, and nothing else breaks: the phone gets the new numbers in the food list and in saved meals, days already
logged never change, and whatever the owner changed in the app keeps that change until its line changes again (`withMine()` in
`foods.js`). Only a barcode scanned in the app stays even then, unless the line has its own. So replace a wrong barcode in a line with the right one: just deleting it can bring it back from the phone. The browser tests use their own sample foods, so changing this file can't break them.

The diary itself is only on the phone, so an AI can't change what was logged.

The owner's private files (exports, label photos, the list of foods still to add) are in `resources/` on their computer. Git ignores
that folder. This project is public, and so is `my-data.js`: never put the diary or weight there, and ask first about notes, meals and targets.

## Sharing a food, and sharing the app

- **A food or a meal** (`share.js`): the owner taps Share, and it becomes a code such as `FL1-RglPYXRz...`, or a link with that code
  after the #. Pasting it in Create food, or in a search, brings everything back, in anyone's copy of the app. Codes people have sent
  must work for ever: only add fields, at the end of `SHARED`, and keep the old code in the logic test passing.
- **The app, for someone who only wants to use it:** send them the address of a blank copy. Their data stays on their own phone.
- **A new project from this one:** `node tools/make_template.js ../new-name owner/new-name` copies everything except the owner's data
  and the history. Then, in the new folder: `git init -b main`, commit, `gh repo create`, push, and turn on GitHub Pages with
  "GitHub Actions" as its source. Ask the owner before creating the project. A backup from this app restores there with everything.

## Try, then publish

There is one way of working: change it, look at it, publish it. No dev or preview builds, and no server to start.

- **Try:** `index.html` opens straight from the folder, with no web server. On the owner's computer, open it in their browser
  after the first change (Windows: `start index.html`); after that they only refresh. It keeps its own diary, foods, meals and folders,
  apart from the phone's, and publishing doesn't send them. Before publishing, ask if anything made there should go too: the owner taps Settings > Save a
  backup there, and what's new goes into `my-data.js`, never the diary. Run only the logic test while they're still trying things.
- **Publish:** only when the owner says "publish". Run the logic test, commit, bring in the newest `main` and push to `main`.
  GitHub then runs all five tests and publishes only if they pass, so there's no need to run the browser tests first. Wait
  for that run (`gh run watch`, or the Actions page) before saying it's live. If it fails, the phone keeps the version it
  has: fix it and push again. Never force-push.
  Only when the owner asks to skip the tests: `gh workflow run check-and-publish.yml -f skip_tests=true`, after pushing.
- **Undo:** when the owner says "undo", `git revert` the last published change and publish that.
- Start each session with `git pull`, because changes also come from the phone and from the other AI.

## Test it

```
python3 -m http.server 8000        only for what a file can't do (offline use, the OpenRouter login): http://localhost:8000
node tests/logic_test.js           numbers, pasted text, barcodes, backups, share codes, my-data.js
node tests/template_test.js        the blank copy: complete, working, and with nothing of the owner's
python3 tests/phone_test.py        the whole app on a phone, without AI, with each AI, and offline
python3 tests/screens_test.py      iPhone Safari, and a folding phone closed, open and on its side
python3 tests/inside_claude_test.py  the copy that runs inside Claude
```

The owner's computer has Windows: use `python` there instead of `python3`, and Git Bash for the `.sh` files.
The browser tests need `pip install playwright pillow` and `playwright install chromium webkit`. They use stand-ins, so they
cost nothing and need no connection. Pictures of the screens land in `tests/shots/`: look at the ones you changed. Every
change comes with a check for it, and all five must pass.

**Phones it must work on:** iPhone (Safari), iPhone Duo closed (466 by 678), open (669 by 951) and on its side, Samsung Galaxy Fold closed (about 360 px wide) and open (about 752), in Chrome and Samsung
Internet. Safari has no barcode reader, doesn't shorten the page for its keyboard (`aboveKeyboard()` in `app.js`), and may clear a
website's data after a week unless it's opened from the home screen. Style a control yourself instead of leaving it to the browser.

**How it should look:** `tests/measure.js` checks each screen for this, in `screens_test.py`. Words need a contrast of 4.5 to 1, and large words,
icons and the edges of boxes 3 to 1, in both themes. Everything you tap answers to about 44 by 44 px. Nothing overlaps or is cut off.
Use the colours at the top of `index.html`, never a new one in the middle of a style. Something with an edge can be used; a plain tinted
box is only a message. Carrot is for the main button and the progress bars.
The big calorie number is never stretched wide (`font-stretch`): the owner found that short and hard to read.
Text sizes, the corner and the height of what you tap are there too (`--tiny` to `--big`, `--r`, `--tall`): use those, and `measure.js` names
anything else. The main button is always in `foot` of `sheet()`, at the bottom and never in the middle. `sheet()` has three kinds: "page" for
logging to a day, which is still the Diary: it keeps the purple top and the menu, and has an arrow back instead of the cross that closes a panel; "short" for a small task; and a whole sheet for a form.
In the Diary each category is a white card (`.cat`) on a light purple page, with a plain list inside: a card for every food would be slower to read.
A meal or a food that's alone in its category shows no numbers of its own, because the heading right above already says them.
A sideways finger anywhere in the purple, or in the line with "Expand all" as far as the first card, changes the day. The whole page follows the finger with the other day already beside it, so it's clear that
everything is another day: only the arrows, + Log and the menu stay. The arrows glide the same way (`turning()`), and stay, for a tap and for a keyboard. It takes 48 px when it's quick and about 110 when it's slow, and
1.5 times as far across as up or down (`swipeDay()`). Only where the finger comes down counts: from there it never removes a food, and from a card it never changes the day.
The empty space under the last card does the same, for a thumb that has just read the day. From there the new day opens at its end too, never at its top: a food would then be under the same finger, and the next swipe would take it off.
The days are then scrolled to different places, so each one beside it is a whole page (`.whole`) and the arrows move along. + Log, a message and the menu stay out of it. Nothing on the screen shows that area, on purpose.
The top of the Diary is one button, except Protein, Carbs, Fat and Fibre. None has an arrow, because the owner found it clutter. The calories open fibre, sodium, sugar, saturated fat and the last
7 days (`moreHtml()`). Protein, Carbs, Fat and Fibre open the foods they came from (`macroHtml()`): never the meals, most first, with a switch between the four. Under Carbs, one line adds the fibre, for comparing with
an American or a Japanese label. Anything more about a day goes in those two, never on the Diary itself. Fibre beside the macros is the owner's own choice in Settings, 3 or 4 (`fibreOnTop()`), and the amount screen and a meal follow it: it only
changes what's shown. Fibre no label says is a dash there, never 0. Never add a switch that puts fibre back into Carbs: one day would have two numbers, and the targets would fit only one of them.
While the Diary scrolls, a small line stays on top (`small()`): the day and its calories come when the big number has gone, and the macros when the big ones have. So nothing is there twice,
and there's always a total. It never shows a year, which has no room on a closed Fold.
The calendar is the only panel that floats in the middle of a phone: the owner preferred it there, and a finger lands best there. It's the app's own (`calendarHtml()`), because the phone's filled the day you chose, and the owner read that as "I logged food". Filled now means food, a ring is the day you're on, and
today says Today, the one word in a brighter purple (`--today`), because in black it looked like a month's name. No tick, which marks a wrong answer in Japanese schools, no explanation under it, and no orange, which the owner reads as a warning. The date on top can be typed. The month's name stays
on top, and no circle is cut in half when it opens: a month's name is as tall as a week. It scrolls freely, because stopping only between weeks (scroll snap) felt clunky on the phone.
Swiping a row off shows a small bin on soft red, then "Remove" on deep red once letting go removes it (`swipeRow()`). Only how far it went decides, never how fast. It's saved as gone straight away: what still
moves is only for show, and Undo brings it back from the same side (`redraw()`).
The top of Foods and Tried has a title over one short line, with the white button halfway beside both (`titled()`).
"Expand all" and "Collapse all" above the first card are grey words, and only there when the day has two or more meals.
What's over a target is said in words, not only with a full bar. A switch between a few choices is white with
the chosen one filled in purple, never tinted like a box to type in. There are no lines in a list, not
under a heading either: the owner reads a line as "this is something else". What belongs together sits close together, with more space before the next heading.
The one exception runs down, not across: a soft line beside the foods of an open meal (`.in`), which ties them to it.
Only a category, a folder or a heading is bold and in black (`--ink`). The name of a food or a meal, and its calories, are never bold and never black: they're
dark grey (`--item`), because they looked like another category. The owner tried plum and found it hard to read.

## Publishing

Pushing to `main` runs the tests and then publishes to GitHub Pages (`.github/workflows/check-and-publish.yml`). The phone
fetches the new version by itself and offers to open it. The diary isn't touched.

The same files can also run as a private page inside Claude, where `window.claude` gives them a database and Claude itself.
`sh tools/make_claude_copy.sh` makes that copy in `_claude/`.

## The backup file

One JSON file holds everything, one record per line, so any other app can take over:
`{app: "my-food-log", version: 1, saved, targets, foods, folders, meals, days, tried, slots, reasons, order}`. The top of `store.js` explains each field.
Values are for one serving; `grams` means ml for liquids. A day's `weight` is in kg. `carbs` are as the label prints them: with `fibreIn` true, take the fibre off.

## Idea for later: logging in with a ChatGPT account

Since September 2026, OpenAI lets open-source and locally run apps use a person's own ChatGPT plan ("Sign in with
ChatGPT"). It needs a program on the device that listens at `http://127.0.0.1:1455/auth/callback`, which a web page can't do.
A small Android app around these same files could. Requests then go to `https://api.openai.com/v1/responses` with
`store: false` and `stream: true`, as one more way to connect in `ai.js`.
Guide: https://developers.openai.com/siwc/token-sharing-open-source
Anthropic doesn't allow other apps to use a Claude subscription, so Claude stays with its own app, OpenRouter or a key:
https://code.claude.com/docs/en/legal-and-compliance
