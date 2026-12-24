<h1 align="center">GitLab Reviews for Herdr</h1>

<p align="center"><b>Your GitLab merge requests in a Herdr app panel.</b><br>
The ones you created and the ones waiting on you, with their pipelines, one click from checkout,
review, approval or comment.</p>

<p align="center">
  <a href="https://github.com/Anthodev/herdr-gitlab-reviews/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/Anthodev/herdr-gitlab-reviews?include_prereleases&sort=semver"></a>
  <a href="https://github.com/Anthodev/herdr-gitlab-reviews/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Anthodev/herdr-gitlab-reviews/actions/workflows/ci.yml/badge.svg?branch=develop"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Anthodev/herdr-gitlab-reviews"></a>
  <img alt="Herdr app 0.1.21" src="https://img.shields.io/badge/Herdr%20app-0.1.21-555">
  <img alt="Requires glab" src="https://img.shields.io/badge/requires-glab-FC6D26?logo=gitlab&logoColor=white">
  <img alt="gitlab.com and self-managed" src="https://img.shields.io/badge/GitLab-gitlab.com%20%7C%20self--managed-FC6D26">
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#install">Install</a> ·
  <a href="#place-it-in-your-layout">Layout</a> ·
  <a href="#usage">Usage</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#development">Development</a>
</p>

<p align="center"><img src="preview.png" width="438" alt="The GitLab panel, All view: merge requests grouped under Needs you, In progress, Drafts and Approved, each with its author's avatar, status, pipeline, approvals and comments; the selected one also shows its other problems, branch, labels and action buttons"></p>

> [!NOTE]
> Early mod, built on Linux and used on Linux and macOS. The panel, the checkout (git and jj) and the rate limit
> handling are tested against a fake `glab` and real repositories, not yet against every GitLab
> version; Windows is untested, and CI runs on Linux only. The screenshots use demo data.

## About

`gitlab-reviews` is a mod for the [Herdr](https://herdr.dev) desktop app. It follows the focused
terminal: inside a repository whose remote is on GitLab, gitlab.com or a self-managed instance, it
lists the open merge requests of that project that concern you, shows where their pipelines stand,
and acts on the one you select.

```text
focused terminal ── cwd ──▶ jj root / git toplevel ──▶ remote URL ──▶ host + project path
                                                                        │
                       glab api graphql (currentUser: authored, assigned, review requests)
                                                                        ▼
                               panel: All · Created · Assigned  ──▶ actions on the selected MR
```

**No token, no OAuth app, no secret in the mod: `glab` holds your credentials, the mod only runs it.**

## Features

### See what needs you

- **One status per merge request**: Ready, Conflicts, CI failed, Threads, Review… The most urgent
  problem comes first, and a tooltip explains it.
- **Grouped by whose turn it is**: Needs you, In progress, Waiting on others, Drafts, Approved.
- **A badge on the panel's button** when one of your merge requests changes group, on any project.
- **Three views**: All, Created and Assigned, with a filter by status.
- **Key facts on each row**: author, ticket, last update, pipeline, approvals and comments.

[How groups, statuses and the badge work](#groups-and-statuses)

### Act on it

- **Check out** the branch, with git or jj.
- **Approve, remove your approval or merge**, with a second click to confirm.
- **Rebase, mark as ready or set auto-merge** when the status asks for it. Auto-merge is off by default.
- **Open the pipeline**, or retry its failed jobs.
- **Read the description and the open threads** in floating windows, reply to a thread or resolve it.
- **Comment**, with `@` to mention the project's users.
- **Open it in the browser** or copy its link.

[What each action does](#actions)

### Make it yours

- **Custom actions**: start an agent with a prompt, or run a shell command, on the selected merge
  request. An agent action can resume its earlier session. "Review with an agent" comes set up.
- **Buttons**: hide the ones you don't use and reorder the rest by drag and drop.
- **List**: this project or all of them, how many merge requests, drafts, and labels to keep or hide.
- **Merge rules**: ask for a pipeline that passed, or hide Merge on other people's merge requests.

[All the settings](#configuration)

### Leave it running

- **Light on GitLab**: the list stops refreshing while the panel is hidden, and pauses when GitLab's
  rate limit answers ([details](#performance-and-rate-limits)).
- **Updates on your click**: a bar in the panel announces a new release and installs it.
- **Works on remote spaces**: `glab`, `git` and `jj` run on the space's machine, the browser opens on yours.

## Install

Tell your Herdr agent:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/Anthodev/herdr-gitlab-reviews
```

The agent follows [RECIPE.md](RECIPE.md): it checks `glab`, installs the mod, checks it and asks
where to place it.

### Requirements

- **Herdr app** with mods (written against 0.1.21).
- **[glab](https://gitlab.com/gitlab-org/cli)**, GitLab's CLI, on the `PATH` of the machine the
  space runs on (or its full path in the settings), logged in to each instance you use:

  ```sh
  brew install glab                                  # or your package manager
  glab auth login                                    # gitlab.com
  glab auth login --hostname gitlab.example.com      # a self-managed instance
  glab auth status                                   # check
  ```

  Listing needs the `read_api` scope. Approve, Merge and Comment need `api`; without it GitLab refuses
  and the panel says so.
- **git**, **jj** for jj repositories (colocated or not), **curl** for avatars.

### By hand

```sh
git clone https://github.com/Anthodev/herdr-gitlab-reviews.git ~/src/herdr-gitlab-reviews
~/src/herdr-gitlab-reviews/link.sh       # links mods/gitlab-reviews into ~/.config/herdr-app/mods
herdr-app check ~/.config/herdr-app/mods/gitlab-reviews
```

`link.sh` never replaces an existing file or a link that points elsewhere, and follows
`$HERDR_APP_HOME`. Copying `mods/gitlab-reviews/` into `~/.config/herdr-app/mods/` works too.

### From a release

Each [release](https://github.com/Anthodev/herdr-gitlab-reviews/releases) carries the mod as
`gitlab-reviews-vX.Y.Z.tar.gz`, its folder `gitlab-reviews/` and the license, with `SHA256SUMS`:

```sh
curl -fsSLO https://github.com/Anthodev/herdr-gitlab-reviews/releases/download/v0.5.0/gitlab-reviews-v0.5.0.tar.gz
curl -fsSLO https://github.com/Anthodev/herdr-gitlab-reviews/releases/download/v0.5.0/SHA256SUMS
sha256sum -c SHA256SUMS            # or, on an older macOS: shasum -a 256 -c SHA256SUMS
tar -xzf gitlab-reviews-v0.5.0.tar.gz -C ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/gitlab-reviews
```

The first time Herdr sees the mod, it docks it as a 380 px column on the right of the shown layout.
After that the layout owns it: move it, resize it, or put it in a stack as below.

## Place it in your layout

As a child of a side panel's stack, beside Files or Search:

```json
{ "id": "gitlab", "type": "block", "content": { "mod": "gitlab-reviews" } }
```

### The icon, in color on GitLab only

The mod ships GitLab's tanuki twice: `mods/gitlab-reviews/gitlab.svg`, one color for `svg()` to
tint like your other buttons, and `gitlab-color.svg`, orange, for `image()`. A tab bar that draws
panel buttons can show the orange one when the focused repository is on GitLab and the tinted one
otherwise. The panel publishes that state once it has started, and keeps it up to date while
hidden; a panel only starts the first time it shows. For the state from the start, add the probe,
a block that draws nothing and follows the focused folder even before the panel was ever shown:

```json
{ "id": "gitlab-probe", "type": "block", "content": { "mod": "gitlab-reviews", "props": { "part": "probe" } }, "size": { "px": 0 } }
```

Both publish `shared("gitlab-reviews.button")`, which
[herdr-kumi](https://github.com/Anthodev/herdr-kumi) 2.2.2 and later reads for its panel button:
`{ icon: "mods/gitlab-reviews/gitlab-color.svg", tint: false }` on GitLab, else `null`. While a
merge request that moved was not seen yet, it is `gitlab-color-badge.svg`, whatever the repository. An icon
picked in Kumi's Panels dialog wins over it. For any other tab bar, both also publish
`shared("gitlab-reviews.here")`:

| Field | |
|---|---|
| `gitlab` | `true`: on GitLab; `false`: not in a repository, no parsable remote, or not GitLab; `null`: being checked |
| `host`, `path` | the remote's host and project path (`null` without a remote) |
| `root` | the repository's root (`null` outside one) |

```js
const here = shared("gitlab-reviews.here");
const icon = here?.gitlab === true
  ? image("mods/gitlab-reviews/gitlab-color.svg").size(14)
  : svg("mods/gitlab-reviews/gitlab.svg").size(14);
```

A host is GitLab when its name says so (`gitlab.com`, `gitlab.corp.io`, `corp-gitlab.example`),
when it is the settings' GitLab host, or once GitLab's API answered for it: the panel's list, or
`glab api --hostname <host> version`, asked once by the probe, so a self-managed instance under
another name is recognized when glab is logged in to it. github.com, bitbucket.org, codeberg.org
and a few others are never asked. Confirmed hosts are kept in `shared("gitlab-reviews.hosts")`.

## Usage

Click a merge request to select it: its actions appear under it. Click it again to fold them.

| Key, panel focused | Does |
|---|---|
| `↑` `↓`, `j` `k` | select the previous or next merge request |
| `Enter` | open the selected one in the browser |
| `c` | check it out |
| `r` | refresh now, after reading a settings file edited by hand; ignored while a request runs |
| `Esc` | clear the selection |

Commands, for `keys.json` and the command palette (refresh, settings and the views are listed in
the palette):

| Command | Does |
|---|---|
| `gitlab-reviews.refresh` | refresh |
| `gitlab-reviews.settings` | open the settings |
| `gitlab-reviews.update` | ask GitHub for the latest release now, and install it if it is newer |
| `gitlab-reviews.view:all`, `view:created`, `view:assigned` | switch view |
| `gitlab-reviews.next`, `gitlab-reviews.prev` | move the selection |
| `gitlab-reviews.act:<action>` | act on the selection: `open`, `checkout`, `approve`, `unapprove`, `merge`, `automerge`, `pipeline`, `retry`, `rebase`, `ready`, `description`, `comment`, `threads`, `copy`, `custom:<n>` (the n-th custom action, from 0) |

```json
{ "global": { "ctrl-alt-g": "gitlab-reviews.view:assigned", "ctrl-alt-a": "gitlab-reviews.act:custom:0" } }
```

Commands reach the panel only while it shows.

### Groups and statuses

| Group | Holds |
|---|---|
| Needs you | what you can act on: ready to merge first, then by priority, oldest first |
| In progress | GitLab is working on it, a running pipeline for instance |
| Waiting on others | someone else has to act |
| Drafts | every draft |
| Approved | other people's merge requests you approved |

As a reviewer, your turn is your review. What only the author can fix waits on others.

A row shows its main status in a word and its other problems as icons. Select it to read those
problems in words, with the full title, branch → target and the labels in their GitLab colors.

Created lists your merge requests, self-assigned ones too. Assigned lists what others created and
waits on you, review requests included unless you turn them off. In All, other people's merge
requests name their author, and your own avatar has a ring in the accent color.

### The badge

The button's icon gets a blue dot when one of your merge requests moves to another group, or when a
new one needs you. It watches all your projects on the instance.

- Showing the panel removes the badge. The merge requests that moved then have a dot of their own.
- The ones your list doesn't show, because of the project, view or filter, are under "Also changed".
  Click one to open it in the browser.
- A dot goes when you select its merge request. Hiding the panel clears them all.
- What you do from the panel doesn't count, nor does a merge request that was merged or closed.

### Actions

An action that needs a GitLab permission shows only when you have it.

**Checkout.** With jj, it fetches the bookmark, tracks it and runs `jj new` on it. With git, it
fetches and switches to a tracking branch, fast-forwarded if it already exists. A fork's merge
request goes into `mr-<iid>`, with git only.

**Approve and merge.** Approving, removing your approval and merging take a second click or key
press within 4 seconds.

- Merge is grayed out until GitLab can merge. It follows the merge request's squash and branch deletion options.
- Approving and merging are refused if commits were pushed since the last refresh.
- Settings can make Merge wait for a pipeline that passed (`mergeCi`), resolve all the threads when
  you approve (`resolveOnApprove`), or offer to remove the worktree (`offerWorktreeRemoval`).

**Rebase, ready and auto-merge.** Rebase shows when the branch is behind its target, and Mark as
ready on a draft, if you created the merge request or are assigned to it. Auto-merge takes Merge's
place while checks run, once `enableAutoMerge` is on. All three take a second click.

**Pipeline.** Retry runs the failed and canceled jobs again.

**Comment.** It is a plain note on the merge request, not on a line of the diff.

- `@` suggests the project's users: `↑` `↓` to move, `Enter`, `Tab` or a click to pick, `Esc` to close the list.
- `Ctrl+Enter` (`Cmd+Enter` on macOS) sends a comment or a reply to a thread.
- `Esc` or a click outside keeps your draft for next time. Discard drops it.

**Threads and description.** Threads come with their file and line. The description is rendered
Markdown, with images as links. `Esc` closes either window, unless you are writing a reply.

**Window sizes.** Drag the bottom right corner of the description, the threads, the comment dialog
or the settings. Each keeps its size. Double-click the corner for the default one.

## Configuration

<p align="center"><img src="assets/settings.png" width="520" alt="The settings dialog on its List tab: project or all projects, merge requests per list, drafts, review requests, label filters, status color and avatars; the other tabs are Buttons, Custom actions and General"></p>

The gear at the top of the panel opens the settings, in four tabs: List, Buttons, Custom actions
and General. They are saved to
`~/.config/herdr-app/data/gitlab-reviews.json`, which you may also edit by hand (then press `r`).

| Setting | Default | |
|---|---|---|
| `refreshSeconds` | `120` | 30 to 3600; only while the window and the panel show |
| `scope` | `"project"` | `"project"`: the focused folder's GitLab project; `"all"`: every project of the instance |
| `maxPerList` | `50` | 1 to 50: how many merge requests each list (created, assigned, review requests) asks for, the most recently updated first. The badge always watches 50 |
| `includeDrafts` | `true` | show draft merge requests |
| `includeReviewRequests` | `true` | list review requests in Assigned |
| `avatars` | `true` | show authors' avatars; `false`: initials, nothing downloaded. Initials either way on an instance that hides avatars ([Privacy](#privacy)) |
| `statusMark` | `"bar"` | how a merge request shows its status color: `"bar"` on its left, `"fill"` its background, or `"both"` |
| `checkUpdates` | `true` | ask GitHub for the mod's latest release when the panel first shows after Herdr opens, then every 6 hours while it shows ([Update](#update-and-uninstall)) |
| `hiddenButtons` | `[]` | buttons left out of an unfolded merge request: `"open"`, `"checkout"`, `"approve"` (also removes your approval), `"merge"` (or auto-merge), `"pipeline"`, `"retry"`, `"rebase"`, `"ready"`, `"description"`, `"comment"`, `"threads"`, `"copy"`, or a custom action: `"action:<id>"`; their keys and commands still work |
| `mergeOthers` | `true` | show the Merge button on merge requests you didn't create; `false`: only on yours. The merge command still works |
| `mergeCi` | `"any"` | the pipeline Merge asks for, command included: `"any"`: whatever its state; `"warnings"`: it passed, with or without warnings; `"passed"`: it passed without warnings. Without a pipeline, Merge stays available. It never bypasses GitLab: a project that requires a successful pipeline still refuses. |
| `enableAutoMerge` | `false` | a button to set auto-merge, in Merge's place, while GitLab still runs checks, command included. Only with `mergeCi` on `"any"`: GitLab may merge after a pipeline the others refuse |
| `resolveOnApprove` | `false` | approving also resolves all the merge request's open threads, the ones others opened included |
| `offerWorktreeRemoval` | `false` | approving a merge request you didn't create opens Herdr's Remove worktree dialog when a linked worktree of the focused repository holds its branch: checked out there, or detached at its last commit or in a folder named after the branch (`feat-x`, `review_feat_x`). Nothing is removed until you confirm; the branch stays. In a jj repository, the workspace is then forgotten too |
| `buttonOrder` | as listed above, then the custom actions | order of these buttons; the ones left out come last |
| `labels` | `[]` | keep only merge requests with one of these labels (case-insensitive) |
| `excludeLabels` | `[]` | hide merge requests with one of these labels |
| `hostname` | `""` | the GitLab host; empty: the remote's. Set it when the API host differs from the SSH remote's, or for `"all"` outside a repository (empty there: glab's default host) |
| `remote` | `"origin"` | the remote to read; another one that parses as GitLab is used when it is missing |
| `glab` | `"glab"` | the glab command, or its full path |
| `actions` | one agent review | custom actions, below |

```json
{
  "refreshSeconds": 120,
  "scope": "project",
  "includeDrafts": false,
  "excludeLabels": ["wip"],
  "actions": [
    {
      "name": "Review with an agent",
      "kind": "agent",
      "agent": "claude",
      "command": "Review the GitLab merge request !{iid} ({url}): branch {branch} into {target}. Read the diff with `glab mr diff {iid}`, then report bugs, risks and suggestions by severity.",
      "where": "terminal"
    },
    {
      "name": "Diff",
      "icon": "file-diff",
      "kind": "shell",
      "command": "glab mr diff {iid} | less -R",
      "where": "terminal"
    }
  ]
}
```

### Custom actions

| Field | |
|---|---|
| `id` | names the action in `buttonOrder` and `hiddenButtons`; given by the settings, unique |
| `name` | the button's label |
| `icon` | the button's icon, a name from [Tabler Icons](https://tabler.io/icons) (outline, no brand logos), e.g. `"rocket"`; the settings have a searchable picker. Empty: sparkles for an agent, a terminal for a shell command |
| `kind` | `"agent"`: a new tab with an agent and the prompt as its first message; `"shell"`: a command run by `sh -c` |
| `agent` | agent kind only: a key of Herdr's known agents (`claude`, `codex`, `pi`…; the settings list the installed ones); empty: the first installed |
| `command` | the prompt, or the shell command |
| `where` | shell kind only: `"terminal"`, a new tab that stays open until Enter, or `"background"`, whose last output line shows in a notification |
| `resume` | agent kind only, off by default: `true` follows up in the session this action started for the merge request instead of starting another one, below |
| `followUp` | with `resume`: the message that session gets, e.g. `"The branch changed: review {ref} again"`; empty: the prompt again |
| `showOn` | the merge requests that show the button: `"all"` (default), `"mine"`, the ones you created, or `"others"` |

With `resume`, the first click starts a session with the prompt; the next ones on the same merge
request go to its terminal and send `followUp`, or reopen the session with it if you closed it. Each
action keeps its own session. A session started before `resume` was on isn't known, and one the agent
no longer has on disk starts over. Only `claude` and `pi` can do it: other agents start a new session
each time.

Placeholders, in prompts and commands: `{iid}`, `{ref}` (`!12`), `{title}`, `{url}`, `{branch}`,
`{target}`, `{pipeline_url}` (empty without a pipeline), `{project}`, `{author}`, `{host}` and
`{folder}` (the repository's root). To have an agent fix a failed pipeline, for instance:

```json
{
  "name": "Fix the pipeline",
  "icon": "tool",
  "kind": "agent",
  "showOn": "mine",
  "command": "The pipeline of {ref} ({branch}) failed: {pipeline_url}. Read its failed jobs' logs with `glab`, find the cause and fix it. Don't push."
}
```

In a prompt they are replaced by their value. In a shell command they become quoted variables
(`{branch}` → `"$MR_BRANCH"`) whose values come through the environment, so a title holding `$(…)`
or quotes never runs: don't quote them again. The variables are `MR_IID`, `MR_REF`, `MR_TITLE`,
`MR_URL`, `MR_BRANCH`, `MR_TARGET`, `MR_PIPELINE_URL`, `MR_PROJECT`, `MR_AUTHOR`, `MR_HOST` and
`MR_FOLDER`, also usable directly. Actions run in the repository's root when there is one.

## Privacy

The mod keeps no token. It runs `glab api graphql` for the lists and for the users an `@` in a
comment suggests (what you type after it is the search), `glab api -X POST` on
`…/approve`, `…/unapprove`, `…/notes` and a pipeline's `…/retry`, and `-X PUT` on `…/merge` and `…/rebase` for the actions, a GraphQL mutation to
mark a draft as ready, a plain
`glab api` for a description you open, a read of `…/discussions` when you open the threads, `-X POST`
on a thread's `…/notes` when you reply and `-X PUT` on it when you resolve it (on each open one when
you approve with `resolveOnApprove` on), and `git` and `jj` in your repository.
With `avatars` on, it also downloads each author's and suggested user's avatar once with `curl`, without your token,
from GitLab or from Gravatar where GitLab points, into
`~/.config/herdr-app/data/gitlab-reviews/avatars/`. With `checkUpdates` on, it asks github.com when
Herdr opens, then every 6 hours, which release of the mod is the latest, without any credential. Nothing else leaves your machine, and the
settings file holds only the settings above. A comment you haven't sent stays in Herdr's
`~/.config/herdr-app/shared.json` until you send or discard it.

A self-managed instance that hides avatars from visitors answers a sign-in page instead of an
image: the mod checks the bytes, keeps nothing and shows initials. GitLab does so when its admin
restricts the Public visibility level, and then serves avatars only to a signed-in browser
session, never to a token: no setting of the mod can show them there.

## Performance and rate limits

- **Hidden, it only watches for the badge.** Herdr keeps a hidden panel alive with its timers. The panel reads
  the layout every second and fetches nothing for its list while it is not on screen or the
  window is hidden; a refresh that came due meanwhile runs the second it shows again.
- **The badge asks too.** While the window shows, the same two requests go to each known GitLab
  instance (or the settings' host alone) for all your projects, once per refresh delay (a minute at
  least), panel hidden or not. After a 429 it waits like the panel does.
- **Two requests per refresh.** One GraphQL query fetches the three lists, a second their merge
  facts (merge status, threads, approvals required): together they would exceed GitLab's limit per
  query (250 logged in). On a self-managed GitLab 19.7 their complexity is 248 and 179. A field the
  instance doesn't have is left out; if the second query fails, the list still shows and says its
  statuses are incomplete.
- **Local commands on a repository change only.** Moving within a repository runs nothing;
  entering another runs `jj root`, `git rev-parse` and `git remote -v`, a few ms each.
- **Drawing.** About 1 ms for 15 merge requests, 9 ms for the worst case of 150.
- **No piling up.** A refresh is ignored while a request runs. Avatars download three at a time,
  once each, only while the panel shows.
- **Rate limits.** At most 240 requests an hour for the list (30 s delay) and 120 per instance for the badge, far below GitLab's limits
  (gitlab.com Free: 5,000 an hour and 100 a minute per user; self-managed: off by default, 7,200
  an hour when an admin turns it on). The quota is shared with everything else that uses your
  account, agents running `glab` included. When GitLab answers 429, the panel keeps its list, shows
  "paused until HH:MM" and asks that instance nothing more until then: as long as GitLab said
  (`Retry-After` or `RateLimit-Reset`, which recent glab versions print), else twice the refresh
  delay (2 min at least), doubling on each 429 in a row up to 30 min.

## Limitations

- Each list shows the 50 most recently updated open merge requests at most (`maxPerList`); when GitLab has more, the count
  has a `+` and the end of the list says so.
- In the project scope, the focused folder must be inside a repository with a GitLab remote.
- Checkout needs the focused repository to be the merge request's project. With jj, a fork's merge
  request can't be checked out (jj fetches branches, not GitLab's merge-request refs): use git or
  `glab mr checkout`.
- A git checkout over local changes that would be overwritten fails with git's message; nothing is
  stashed for you.
- Auto-merge, off by default, can be set, not canceled, and only when GitLab offers it for the merge request. Merge
  itself doesn't add to a merge train.
- Approve, Merge and Comment depend on GitLab's permissions and your token's scope; the buttons follow
  what GitLab reports.

## Update and uninstall

**Update:** when a release newer than the installed version is out, the panel shows "Version X.Y.Z is
available": Notes opens its page, Update installs it and Herdr reloads the mod. Nothing is installed
without that click (or the `gitlab-reviews.update` command). Release candidates are never offered.

- A linked clone fast-forwards to the release's tag. It is left alone, with a message, when it has
  local changes or commits of its own, or is a jj repository.
- A copied or extracted folder is replaced by the release's archive, once its SHA-256 matches the
  release's `SHA256SUMS`. The old folder, your edits included, is kept in
  `~/.config/herdr-app/data/gitlab-reviews/update/previous/` until the next update: move it back to
  undo.
- On Windows, update by hand.

**By hand:** `git pull` in the clone. Herdr doesn't notice changes inside a linked mod folder: make
the link again to load the new code,
`ln -sfn "$(readlink ~/.config/herdr-app/mods/gitlab-reviews)" ~/.config/herdr-app/mods/gitlab-reviews`.
A copy is copied again; a release's archive is extracted over the old folder. Your settings stay:
they live in `data/`, not in the mod. The installed version is `version` in the mod's `mod.json`.

**Uninstall:** remove the `gitlab-reviews` blocks from your layout, then
`rm ~/.config/herdr-app/mods/gitlab-reviews` (the link) and, if you want,
`~/.config/herdr-app/data/gitlab-reviews.json` and `~/.config/herdr-app/data/gitlab-reviews/`.

## Design principles

- **glab owns the credentials.** The mod never sees a token; whatever glab can reach, it can list.
- **Little runs unseen.** A hidden panel doesn't refresh its list. It, or the optional probe, only
  follows the folder with local commands, checks an unknown host's version once, and asks GitLab for
  the badge. Nothing runs while the window is hidden.
- **Values are data, never code.** A merge request's title or branch reaches a shell command
  through the environment only.
- **Follow the terminal.** The panel shows the project you are working in, not a dashboard to
  configure.

## Development

The mod runs on Herdr's JavaScript runtime; Node is only for the tests, which need no package.

```sh
node --test tests/*.test.mjs                               # pure modules, and real git/jj checkouts
(cd mods/gitlab-reviews && tsc -p jsconfig.json)           # types against Herdr's .d.ts
herdr-app check ~/.config/herdr-app/mods/gitlab-reviews    # loads and renders the panel
```

Herdr writes `gpui-kit.d.ts` into the mod folder for editor types; it is gitignored, so `tsc` runs
only where Herdr is installed, not in CI.

### Continuous integration and releases

| Workflow | Runs on | Does |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | every push to `develop`, every pull request | JSON and shell syntax, then `node --test` with real git and jj |
| [`release.yml`](.github/workflows/release.yml) | a pushed `vX.Y.Z` or `vX.Y.Z-rc.N` tag | validates, tests, packages and publishes a GitHub Release |

Both run on [Avrea](https://avrea.com) runners (`avrea-ubuntu-26.04-2-vcpu`), declared for
actionlint in `.github/actionlint.yaml`. A release goes:

1. On `develop`, set `version` in `mods/gitlab-reviews/mod.json` and turn `## [Unreleased]` in
   `CHANGELOG.md` into `## [X.Y.Z] - YYYY-MM-DD`, its entries referencing their commits or pull
   requests, ending with a `Full changelog` comparison link. Push, and wait for `ci.yml` to pass
   on that commit.
2. Tag that exact commit and push the tag:
   `jj tag set vX.Y.Z -r <commit>` then `jj git push --tag vX.Y.Z`.
3. `release.yml` then:
   - checks that the tag is `v` + the `mod.json` version and that `ci.yml` passed on the tagged
     commit, from a push to `develop` (`scripts/check-release-ci.mjs`);
   - takes the notes from that commit's `CHANGELOG.md` section, never from the working tree nor
     from commits (`scripts/release-notes.mjs`): a missing, empty or duplicate section stops it;
   - runs the tests, archives the committed mod folder with `git archive`, and checksums it;
   - in the protected `release` environment, checks the tag still points at that commit, creates
     the release (`-rc.N`: a prerelease, never "latest"), and checks the published notes equal the
     section.

A dry run: run `release.yml` by hand on a branch or tag whose head is the candidate, with its full
SHA. It validates and packages into an Actions artifact and never publishes. A tag whose release
already exists fails: tags are never moved to make a run pass.

| File | |
|---|---|
| `main.js` | picks the face: panel, settings dialog, comment dialog, description or threads window, or probe |
| `panel.js` | the panel: folder → repository → remote, fetching, views, actions, keys |
| `gitlab.js` | remote parsing, the GraphQL queries, rows, titles, views, filters, glab argv, errors (pure) |
| `status.js` | a merge request's status, its other problems, groups and their order (pure) |
| `changes.js` | which merge requests moved to another group since the last look (pure) |
| `repo.js` | jj/git detection, remotes, checkout (pure, `exec` injected) |
| `detect.js` | folder → repository → host, and whether a host is GitLab (pure) |
| `probe.js` | the probe: publishes `gitlab-reviews.here` and `gitlab-reviews.button`, watches for the badge |
| `template.js` | placeholders for prompts and shell commands (pure) |
| `config.js` | settings defaults and validation (pure) |
| `icons.js` | a custom action's icon: name check, default, suggestions, search (pure) |
| `actions.js` | browser, approve, merge, auto-merge, rebase, ready, pipeline, description, comment, threads, custom actions |
| `settings.js`, `comment.js`, `description.js`, `threads.js` | the dialogs, the description and threads windows |
| `resize.js`, `size.js` | the corner that resizes them, and its arithmetic (pure) |
| `markdown.js` | a description prepared for the preview, and its links (pure) |
| `visibility.js` | whether the panel's block is on screen, from the layout tree (pure) |
| `ratelimit.js` | GitLab's 429 as glab reports it, and the wait after one (pure) |
| `avatar.js`, `avatar-cache.js` | avatar URL, file name, image check, initials (pure); avatars on disk |
| `update.js` | the mod's own updates: latest release tag, version order, installation (pure, `exec` injected) |
| `store.js`, `ui.js`, `location.js` | settings file, drawing helpers, the followed folder |

Outside the mod: `scripts/release-notes.mjs` and `scripts/check-release-ci.mjs` (the release
workflow's checks, with their tests), `link.sh`, and `CHANGELOG.md`.

## Acknowledgements

- [Herdr](https://herdr.dev), its mod API and the `AGENTS.md` it writes for agents.
- [Herdr Roundup](https://github.com/carstenlucke/herdr-roundup) by Carsten Lucke: the All/Changed
  switch of its Files panel, which the views follow.
- [Herdr Mods](https://github.com/munza/herdr-mods) by Tawsif Aqib and
  [Herdr Space Folders](https://github.com/jankeesvw/herdr-space-folders) by Jankees van Woezik:
  the install-by-agent recipe, and images fetched once with `curl` into the app's data folder.
- [glab](https://gitlab.com/gitlab-org/cli), which does the talking to GitLab.

GitLab and the tanuki logo are trademarks of GitLab Inc. This project is not affiliated with or
endorsed by GitLab.

## Contributing

Issues and pull requests are welcome, against `develop`. Keep `node --test tests/*.test.mjs`
(CI runs it on every pull request), `tsc` and `herdr-app check` passing, add a line under
`## [Unreleased]` in `CHANGELOG.md`, and say in the pull request what you tried in a running
Herdr app.

## License

[MIT](LICENSE).

The icons, except GitLab's, come from [Tabler Icons](https://tabler.io/icons) by Paweł Kuna, under
the [MIT license](mods/gitlab-reviews/tabler-icons.LICENSE). `mods/gitlab-reviews/icons/` holds the
full outline set of version 3.61.0, minified and without the brand logos.
