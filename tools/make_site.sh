#!/bin/sh
# Copies only the files the app needs into _site, and stamps the version into sw.js so phones fetch the new one.
# Usage, from the project folder: sh tools/make_site.sh [version]
set -e
rm -rf _site
mkdir _site
cp -R index.html app.js foods.js my-data.js basics.js share.js store.js ai.js online.js sw.js manifest.webmanifest icons fonts _site/
sed "s/const VERSION = \"dev\"/const VERSION = \"${1:-$(date +%Y%m%d%H%M%S)}\"/" sw.js > _site/sw.js
grep -q 'const VERSION = "dev"' _site/sw.js && { echo "The version was not stamped into sw.js" >&2; exit 1; }
echo "_site is ready"
