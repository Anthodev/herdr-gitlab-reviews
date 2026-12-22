# GitLab Reviews

Your GitLab merge requests in a Herdr panel: the ones you created and the ones waiting on you,
with their pipelines, labels and authors, and one click to open, check out, approve, comment or
hand to a review agent. Works with gitlab.com and self-managed instances, for the repository of
the focused terminal.

![GitLab Reviews](preview.png)

For the agent that installs this mod. Read `~/.config/herdr-app/AGENTS.md` first: it is the
reference for mods, layouts, keys and `herdr-app` commands. Tell the person what you are about to
change before each step that writes outside the clone.

## What it installs

- One mod, `gitlab-reviews`: the folder `mods/gitlab-reviews/` of this repository.
- Nothing else is required: no layout, no keys, no package. The person's settings are written by
  the mod itself to `~/.config/herdr-app/data/gitlab-reviews.json`, outside the mod folder.

At runtime the mod runs `glab` (GitLab's CLI), `git`, `jj` when installed, and `curl` for authors'
avatars. It reads and writes nothing outside `~/.config/herdr-app/` except the repository it checks
out merge requests in.

## 1. Check the prerequisites

```sh
herdr-app --version
glab --version && glab auth status
git --version
jj --version     # optional: only for jj repositories
curl --version   # optional: avatars
```

- `glab` missing: tell the person how to install it (`brew install glab`, their package manager, or
  <https://gitlab.com/gitlab-org/cli>). Don't install system packages without asking.
- `glab auth status` not logged in to their instance: the person runs `glab auth login` (add
  `--hostname <host>` for a self-managed instance) themselves; it is interactive. Never ask for,
  write or store a token: the mod has no credential setting on purpose.

## 2. Get the files

Clone into a folder the person keeps (ask where; `~/src/herdr-gitlab-reviews` if they have no
preference):

```sh
git clone https://github.com/Anthodev/herdr-gitlab-reviews.git ~/src/herdr-gitlab-reviews
```

Or, for a fixed version without a clone, take the latest release's archive (its tag from
`gh release view --repo Anthodev/herdr-gitlab-reviews --json tagName`), check it and extract it
in place of step 3's link:

```sh
curl -fsSLO https://github.com/Anthodev/herdr-gitlab-reviews/releases/download/vX.Y.Z/gitlab-reviews-vX.Y.Z.tar.gz
curl -fsSLO https://github.com/Anthodev/herdr-gitlab-reviews/releases/download/vX.Y.Z/SHA256SUMS
sha256sum -c SHA256SUMS
tar -xzf gitlab-reviews-vX.Y.Z.tar.gz -C ~/.config/herdr-app/mods/
```

## 3. Install the mod

If `~/.config/herdr-app/mods/gitlab-reviews` already exists and is not this mod (no `gitlab.js` in
it, or a link elsewhere), stop and ask the person.

Link it (updates with `git pull`; `link.sh` never replaces anything):

```sh
~/src/herdr-gitlab-reviews/link.sh
```

or copy it, if the person prefers a copy:

```sh
cp -R ~/src/herdr-gitlab-reviews/mods/gitlab-reviews ~/.config/herdr-app/mods/
```

Then check it (absolute path):

```sh
herdr-app check ~/.config/herdr-app/mods/gitlab-reviews
```

It must print `check passed`.

## 4. Place it

The first time Herdr sees the mod it docks it as a 380 px column on the right of the shown layout
(`mod.json`: `"place": "right"`). Ask the person whether that suits them. If their layout has a
side panel made of a stack (Files, Search…), offer to put it there instead: add this child to the
stack in `~/.config/herdr-app/layouts/<layout>.json` and remove the docked column.

```json
{ "id": "gitlab", "type": "block", "content": { "mod": "gitlab-reviews" } }
```

If their tab bar or toolbar draws panel buttons and they want the GitLab icon to be in color only
when the focused repository is on GitLab, add the probe as well, anywhere in the layout:

```json
{ "id": "gitlab-probe", "type": "block", "content": { "mod": "gitlab-reviews", "props": { "part": "probe" } }, "size": { "px": 0 } }
```

The probe publishes `shared("gitlab-reviews.here")` (`{ gitlab, host, path, root }`); the README's
"Place it in your layout" section says how a button reads it. Changing a third-party tab bar is the
person's call: ask before editing another mod.

## 5. Verify

- `herdr-app status` shows `"errors": []`.
- Focus a terminal inside a repository whose remote is on GitLab, show the panel, and take
  `herdr-app shot`: the panel lists that project's merge requests, or says why it can't (not logged
  in, not a GitLab remote).
- Nothing was written outside `~/.config/herdr-app/` and the clone.

## Update

The panel offers new releases itself (its Update button, or the `gitlab-reviews.update` command while
it shows). By hand:

```sh
git -C ~/src/herdr-gitlab-reviews pull
```

Linked: Herdr doesn't notice changes inside a linked mod folder, so make the link again:
`ln -sfn "$(readlink ~/.config/herdr-app/mods/gitlab-reviews)" ~/.config/herdr-app/mods/gitlab-reviews`.
Copied: copy `mods/gitlab-reviews/` again. From a release: extract the new archive over the old
folder. The installed version is `version` in the mod's `mod.json`. The settings stay: they live in `data/`, not in the mod.

## Uninstall

1. Remove the `gitlab-reviews` blocks (panel and probe) from the person's layouts.
2. `rm ~/.config/herdr-app/mods/gitlab-reviews` (a link) or `rm -r` it (a copy).
3. If the person wants: `rm ~/.config/herdr-app/data/gitlab-reviews.json` and
   `rm -r ~/.config/herdr-app/data/gitlab-reviews/` (cached avatars).
