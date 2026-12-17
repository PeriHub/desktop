#!/usr/bin/env bash
# Checks that a tag may become a release, and prints its part of CHANGELOG.md.
#
#     .github/check_release.sh v1.2.3
set -euo pipefail
cd "$(dirname "$0")/.."
fail() { echo "$1" >&2; exit 1; }

version="${1#v}"
[ "$version" = "$(jq -r .version package.json)" ] || fail "package.json has another version than $1"
for part in perihub perilab; do
  jq -e --arg part "$part" '.[$part] | test("^v[0-9]+[.][0-9]+[.][0-9]+$")' versions.json > /dev/null ||
    fail "versions.json: $part has to be a released version (v1.2.3)"
done
grep -qF "with PeriHub $(jq -r .perihub versions.json) and PeriLab $(jq -r .perilab versions.json) contains" THIRD_PARTY.md ||
  fail "THIRD_PARTY.md is of other versions, run tools/third_party.py"
notes="$(awk -v title="## [$version]" '/^## \[/ { found = index($0, title) == 1; next } found' CHANGELOG.md)"
[[ "$notes" == *[![:space:]]* ]] || fail "CHANGELOG.md has no entry for $version"
echo "$notes"
