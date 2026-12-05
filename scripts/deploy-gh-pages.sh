#!/bin/sh
set -eu
cd "$(git rev-parse --show-toplevel)"
case "$#:${1:-}" in
  0:|1:--dry-run) ;;
  *) echo "Usage: npm run deploy:gh-pages -- [--dry-run]" >&2; exit 2 ;;
esac
if [ -n "$(git status --porcelain)" ]; then
  echo "Commit or stash your changes before building a release." >&2
  exit 1
fi
npm run check
touch dist/.nojekyll
if [ "${1:-}" = "--dry-run" ]; then
  echo "Release preview ready in dist/."
  exit 0
fi

source_sha=$(git rev-parse --short HEAD)
remote=$(git remote get-url --push origin)
site=$(mktemp -d)
trap 'rm -rf "$site"' EXIT
git -C "$site" init -q -b gh-pages
git -C "$site" remote add origin "$remote"
if git -C "$site" ls-remote --exit-code --heads origin refs/heads/gh-pages >/dev/null; then
  git -C "$site" fetch -q --depth=1 origin refs/heads/gh-pages
  git -C "$site" reset -q --hard FETCH_HEAD
  git -C "$site" rm -rq --ignore-unmatch .
else
  status=$?
  [ "$status" = 2 ] || exit "$status"
fi
cp -R dist/. "$site/"
git -C "$site" add -f -A
if git -C "$site" diff --cached --quiet; then
  echo "The published build already matches $source_sha."
  exit 0
fi
git -c user.name="$(git config user.name)" -c user.email="$(git config user.email)" -C "$site" commit -qm "Publish game from $source_sha"
git -C "$site" push origin HEAD:refs/heads/gh-pages
