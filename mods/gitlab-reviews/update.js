// The mod's own updates, from its GitHub release tags (pure, `exec` injected). A pre-release is
// never GitHub's "latest", so it is never offered.

export const REPO = "https://github.com/Anthodev/herdr-gitlab-reviews";
export const CHECK_EVERY = 6 * 3600_000; // ms
export const releaseUrl = (version) => `${REPO}/releases/tag/v${version}`;

// `current` may be a pre-release (X.Y.Z-rc.N), older than X.Y.Z; `latest` is X.Y.Z.
export function isNewer(latest, current) {
  const a = /^(\d+)\.(\d+)\.(\d+)$/.exec(latest ?? ""), b = /^(\d+)\.(\d+)\.(\d+)(-.+)?$/.exec(current ?? "");
  if (!a || !b) return false;
  for (let i = 1; i <= 3; i++) if (Number(a[i]) !== Number(b[i])) return Number(a[i]) > Number(b[i]);
  return Boolean(b[4]);
}

// releases/latest redirects to the tag's page: no API, so no API rate limit.
export async function latestVersion(exec) {
  const r = await exec("curl", ["-sSI", "--proto", "=https", "--max-time", "15", `${REPO}/releases/latest`], { timeout: 20_000 });
  const m = /^location:\s*\S+\/releases\/tag\/v(\d+\.\d+\.\d+)\s*$/im.exec(r.stdout);
  if (r.code !== 0 || !m) throw new Error(r.stderr.trim() || "GitHub named no latest release");
  return m[1];
}

// $1 the installed mod, $2 a work folder, $3 the version, $4 the repository.
// The swap comes last: it makes Herdr reload the mod, which strands the task that ran this.
const INSTALL = String.raw`set -eu
mod=$1 work=$2 version=$3 repo=$4 tag=v$3
fail() { echo "$1" >&2; exit 1; }
is_new() { [ -f "$1/main.js" ] && grep -qF "\"version\": \"$version\"" "$1/mod.json"; }

if [ -L "$mod" ]; then
  export GIT_TERMINAL_PROMPT=0
  cd -P "$mod"
  [ "$(git rev-parse --show-prefix 2>/dev/null)" = mods/gitlab-reviews/ ] || fail "The mod is a link, but not into a git clone of its repository: update it by hand"
  cd "$(git rev-parse --show-toplevel)"
  [ ! -e .jj ] || fail "The mod's clone is a jj repository: update it by hand"
  changes=$(git status --porcelain --untracked-files=no)
  [ -z "$changes" ] || fail "The mod's clone has local changes: commit or drop them first"
  git fetch --quiet --no-tags "$repo" "refs/tags/$tag:refs/tags/$tag"
  git merge --quiet --ff-only "refs/tags/$tag" || fail "The mod's clone can't fast-forward to $tag: update it by hand"
  is_new "$mod" || fail "The clone is at $tag, but its mod.json is not"
  ln -sfn "$(readlink "$mod")" "$mod"
  exit 0
fi

new=$work/new archive=gitlab-reviews-$tag.tar.gz
rm -rf "$new"
mkdir -p "$new"
for f in "$archive" SHA256SUMS; do
  curl -fsSL --proto =https --max-time 120 --max-filesize 20000000 -o "$new/$f" "$repo/releases/download/$tag/$f"
done
want=$(awk -v f="$archive" '$2 == f { print $1 }' "$new/SHA256SUMS")
if command -v sha256sum >/dev/null; then got=$(sha256sum < "$new/$archive"); else got=$(shasum -a 256 < "$new/$archive"); fi
[ -n "$want" ] && [ "$want" = "$(echo "$got" | cut -d ' ' -f 1)" ] || fail "The archive's checksum is wrong: nothing was installed"
tar -xzf "$new/$archive" -C "$new"
is_new "$new/gitlab-reviews" || fail "The archive does not hold version $version: nothing was installed"
rm -rf "$work/previous"
mv "$mod" "$work/previous"
mv "$new/gitlab-reviews" "$mod" || { rm -rf "$mod"; mv "$work/previous" "$mod"; fail "The new version could not be put in place: the old one is back"; }
rm -rf "$new"
`;

// `home`: Herdr's folder (appHome), on this computer whatever machine the space is on.
export async function install(exec, home, version, repo = REPO) {
  const r = await exec("sh", ["-c", INSTALL, "sh", `${home}/mods/gitlab-reviews`, `${home}/data/gitlab-reviews/update`, version, repo], { timeout: 300_000 });
  if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || `exit ${r.code}`);
}
