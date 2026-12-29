#!/bin/sh
# Makes _claude: the copy that runs as a private page inside Claude, which has its own database, camera rules and icons.
# It leaves out the Content-Security-Policy, the install files and the offline copy, and takes the font from Google.
# Usage, from the project folder: sh tools/make_claude_copy.sh
set -e
rm -rf _claude
mkdir _claude
cp app.js foods.js my-data.js basics.js share.js store.js ai.js online.js _claude/
sed -e '/http-equiv="Content-Security-Policy"/d' -e '/The only addresses the app may talk to/d' -e '/rel="manifest"/d' -e '/rel="icon"/d' -e '/rel="apple-touch-icon"/d' -e '/^@font-face{font-family:Archivo/d' \
  -e 's#^<style>$#<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..800\&display=swap">\n<style>#' index.html > _claude/index.html
grep -q 'fonts.googleapis.com' _claude/index.html && ! grep -qE 'Security-Policy|manifest|@font-face' _claude/index.html || { echo "index.html has changed: check the lines this script removes" >&2; exit 1; }
echo "_claude is ready"
