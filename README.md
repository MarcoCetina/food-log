# My food log

A simple, private food diary for calories, macros and water. It runs on your phone, keeps everything there, and works
without a connection, an account or any AI.

- Scan a barcode, search, or type a food in once. After that it's in your list.
- Group foods into meals with your own names, in folders if you like.
- See calories, protein, carbs, fat and water against your own targets.
- Type your weight when you like, in kg or lb, and see each week's average beside what you ate.
- Share a food or a meal as a short code or a link. Whoever gets it pastes it into their own app.
- Note the products you've tried, and see “don't buy again” when you search or scan them in the shop.
- Save one backup file and restore it on any phone or computer. Or download the diary for a spreadsheet or Power BI.
- Optional: connect ChatGPT or Claude to read photos of labels and meals.

## Put it on a phone

Open the app's web address in Chrome, then choose **Install** in the app's Settings, or **Add to home screen** in
Chrome's menu.

## Change it with ChatGPT or Claude

Both work on this same project, and both read the same guide ([AGENTS.md](AGENTS.md)), so you can switch whenever you like.

- **ChatGPT:** open Codex, choose this repository, and say what you'd like changed.
- **Claude:** open Code, choose this repository, and say what you'd like changed.

On a computer, get the project once with `git clone https://github.com/MarcoCetina/food-log`, then start Claude Code or Codex
in that folder. Ask for a change, open `index.html` to see it, and refresh after each one. Say **publish** when you're happy,
or **undo** to go back.

To correct a food, say something like “change the sodium of the oat milk to 40” or “add the food in this photo”. The AI changes one
line in `my-data.js`, and your phone gets the new numbers. Days you've already logged stay as they were.

Each change is tested first. When the tests pass it's published, and the app on your phone offers the new version. Your
foods and diary stay as they are.

## Share the app, or start your own

Everything personal is in one file, `my-data.js`, or on your phone. `node tools/make_template.js ../my-food-log` makes a clean copy with
that file empty, ready for a new project. Your foods, meals, notes and targets can go in there, or you can just use the app: what you
add stays on your phone.

## Where the food data comes from

Everyday foods are from [USDA FoodData Central](https://fdc.nal.usda.gov/) (public domain). Barcodes and online search use
[Open Food Facts](https://openfoodfacts.org/), under the Open Database Licence. The typeface is Archivo, under the SIL Open
Font Licence (`fonts/LICENSE.txt`).
