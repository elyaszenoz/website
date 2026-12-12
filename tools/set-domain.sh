#!/bin/sh
# Move the site to a new address in one step.
# Usage (from the website folder):  sh tools/set-domain.sh new-domain.com
# It replaces the current address in every page, CNAME, sitemap.xml and robots.txt.
set -e
NEW="$1"
[ -n "$NEW" ] || { echo "Usage: sh tools/set-domain.sh new-domain.com"; exit 1; }
OLD="$(cat CNAME)"
for f in *.html sitemap.xml robots.txt; do
  sed "s#https://$OLD/#https://$NEW/#g" "$f" > "$f.tmp" && mv "$f.tmp" "$f"
done
sed "s#$OLD#$NEW#g" README.md > README.md.tmp && mv README.md.tmp README.md
echo "$NEW" > CNAME
echo "Changed $OLD -> $NEW. Now update the custom domain in GitHub Settings -> Pages and the DNS record."
