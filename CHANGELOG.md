# Changelog

All notable changes to this mod. A release's notes are its section below, taken from the tagged
commit by `scripts/release-notes.mjs`: write the section, then tag. Each entry is a commit's title
with its linked short hash, under Features, Fixes or Maintenance.

## [0.5.0] - 2026-12-24

### Features

- feat(gitlab-reviews): choose how many merge requests each list shows, up to 50 ([7ca543ef](https://github.com/Anthodev/herdr-gitlab-reviews/commit/7ca543efbd472de50e1b0fc09545b3bc933c8924))
- feat(gitlab-reviews): choose whether to offer auto-merge, off by default ([a7296ec8](https://github.com/Anthodev/herdr-gitlab-reviews/commit/a7296ec81de37cab9b2d16eddcc6b12faef7dd8e))
- feat(gitlab-reviews): say when a list stops at the 50 most recently updated merge requests ([4abce539](https://github.com/Anthodev/herdr-gitlab-reviews/commit/4abce539a270ce69444f4aff6b68520dcc29d1a4))
- feat(gitlab-reviews): send a comment or a reply with Ctrl/Cmd+Enter, and keep an unsent comment when its dialog closes ([e7d8bd35](https://github.com/Anthodev/herdr-gitlab-reviews/commit/e7d8bd3556daefb830c24e7c31177a5a76ddb160))
- feat(gitlab-reviews): rebase, mark as ready or set auto-merge when the status asks for it ([84c3c1d7](https://github.com/Anthodev/herdr-gitlab-reviews/commit/84c3c1d7688b9625ab3688c8f92543cf647746c9))
- feat(gitlab-reviews): open the pipeline, retry it when it failed, and give its address to custom actions as {pipeline_url} ([6166ba62](https://github.com/Anthodev/herdr-gitlab-reviews/commit/6166ba622540775a80258e06298d26743d8c1005))
- feat(gitlab-reviews): read the open threads in a floating window, reply to one or resolve it ([c538afda](https://github.com/Anthodev/herdr-gitlab-reviews/commit/c538afda71719ee0e5f5f84bb2912283c0ee9805))

### Fixes

- fix(gitlab-reviews): call the setting "Enable auto-merge" and tell which pipeline setting it needs ([da38bcb9](https://github.com/Anthodev/herdr-gitlab-reviews/commit/da38bcb91a274b13400ca2c085e8a57fa1f8e6fa))
- fix(gitlab-reviews): remove a merge request's dot when you select it ([3a0e6137](https://github.com/Anthodev/herdr-gitlab-reviews/commit/3a0e613724daa9178979a13ab6dffe7a47ad6deb))
- fix(gitlab-reviews): approve only the commits you saw, keep your own actions off the badge, and say when your settings hide everything ([759d8558](https://github.com/Anthodev/herdr-gitlab-reviews/commit/759d8558cfc97502c1710db260e03ff421ce3d43))

### Maintenance

- refactor(gitlab-reviews): name the auto-merge setting enableAutoMerge, as its label ([e1aa9780](https://github.com/Anthodev/herdr-gitlab-reviews/commit/e1aa978093ae250cbce6305ce14f6c3ee87224b9))
- docs(readme): say the mod is used on macOS too ([a88731c6](https://github.com/Anthodev/herdr-gitlab-reviews/commit/a88731c6622239a3913eeb1ab9d96cdfcc022937))

Full changelog: [v0.4.0...v0.5.0](https://github.com/Anthodev/herdr-gitlab-reviews/compare/v0.4.0...v0.5.0)

## [0.4.0] - 2026-12-23

### Features

- feat(gitlab-reviews): offer to remove a merge request's worktree when you approve it ([4ad3fb50](https://github.com/Anthodev/herdr-gitlab-reviews/commit/4ad3fb5054d4d0888d52a88255290d2156fc2efd))
- feat(gitlab-reviews): put a badge on the button's icon when one of your merge requests, on any project, moves to another group, and mark it in the panel ([8d988770](https://github.com/Anthodev/herdr-gitlab-reviews/commit/8d988770f0fa28b187388e37edaf948d59329343))
- feat(gitlab-reviews): suggest the project's users when you type @ in a comment ([21e00719](https://github.com/Anthodev/herdr-gitlab-reviews/commit/21e00719b7d22c9a685338d50ee46f0f8d140fdb))

Full changelog: [v0.3.0...v0.4.0](https://github.com/Anthodev/herdr-gitlab-reviews/compare/v0.3.0...v0.4.0)

## [0.3.0] - 2026-12-23

### Features

- feat(gitlab-reviews): two-line rows with a status in a word, grouped by whose turn it is, with a status filter and a choice of status color (bar, background or both) ([f1058896](https://github.com/Anthodev/herdr-gitlab-reviews/commit/f105889622b7e36500447106a6e15547dd23f1fa))
- feat(gitlab-reviews): offer the mod's new releases in the panel and install them on a click ([43b415e0](https://github.com/Anthodev/herdr-gitlab-reviews/commit/43b415e004a08c2a7d30b016b5821e83a4c36596))
- feat(gitlab-reviews): choose each custom action's icon among Tabler's outline icons ([f1bce8a7](https://github.com/Anthodev/herdr-gitlab-reviews/commit/f1bce8a70a9893846c4e173a47bcaced11b8d80f))
- feat(gitlab-reviews): let an agent action resume the merge request's session with a follow-up message ([61dcfe88](https://github.com/Anthodev/herdr-gitlab-reviews/commit/61dcfe88d91fe96dc7f946208d154f429dff157e))
- feat(gitlab-reviews): choose which buttons an unfolded merge request shows ([83552421](https://github.com/Anthodev/herdr-gitlab-reviews/commit/83552421039eb7b7383007ab78a6165bfd4cb309))
- feat(gitlab-reviews): merge a merge request after a second click, and read its description in a floating window ([88653841](https://github.com/Anthodev/herdr-gitlab-reviews/commit/88653841cdfef930742c5bce41cf18d6e0666ce7))
- feat(gitlab-reviews): reorder a merge request's buttons, each custom action included, and hide a custom action, in the settings, by drag and drop or with arrows ([289578b7](https://github.com/Anthodev/herdr-gitlab-reviews/commit/289578b715d512c0168f64c588e92a9a602919da))
- feat(gitlab-reviews): publish the panel button's icon, in color on GitLab, for Kumi ([e22e411f](https://github.com/Anthodev/herdr-gitlab-reviews/commit/e22e411f812e062b83ac8711ae3db26292e51cb1))
- feat(gitlab-reviews): choose whether others' merge requests show the Merge button ([fad0cbce](https://github.com/Anthodev/herdr-gitlab-reviews/commit/fad0cbce7b3f585888a4d5b4d4957fc8b0d14a3d))
- feat(gitlab-reviews): choose whether a custom action shows on your merge requests, others' or all ([483adbfa](https://github.com/Anthodev/herdr-gitlab-reviews/commit/483adbfa8bc2e8b6e9a36a3393c78c671c57a13b))
- feat(gitlab-reviews): list the merge requests you approved in their own group, last, instead of Waiting on others ([983f28b6](https://github.com/Anthodev/herdr-gitlab-reviews/commit/983f28b6017b6d8bbbe9f1478dcbc52b28dcaf4e))
- feat(gitlab-reviews): resize the description window, the comment dialog and the settings from their corner, and keep each size ([2c31511c](https://github.com/Anthodev/herdr-gitlab-reviews/commit/2c31511c302fb0b776ea9f91835ca4e10ecaec05))
- feat(gitlab-reviews): choose whether approving resolves all the threads, and which pipeline state Merge asks for ([d88f956b](https://github.com/Anthodev/herdr-gitlab-reviews/commit/d88f956b04e205f54736da9613f4d8f49f872c9d))
- feat(gitlab-reviews): sort the settings into tabs: List, Buttons, Custom actions and General ([f01ef5f3](https://github.com/Anthodev/herdr-gitlab-reviews/commit/f01ef5f3a5c046e417e19a54e125246e2c6ccbd0))

### Fixes

- fix(gitlab-reviews): say when approving finds no open thread to resolve ([21494cdc](https://github.com/Anthodev/herdr-gitlab-reviews/commit/21494cdc1d6e164eb218768121215339a5ca8b58))
- fix(gitlab-reviews): ask to confirm before removing your approval ([3f851dfa](https://github.com/Anthodev/herdr-gitlab-reviews/commit/3f851dfa0ac2176f764a0189d3e9936b428c75ab))

### Maintenance

- docs(codebase): keep only the comments the code needs ([db309612](https://github.com/Anthodev/herdr-gitlab-reviews/commit/db3096129b7ad02f3e52167ef239dbe4f7fed6a6))

Full changelog: [v0.2.0...v0.3.0](https://github.com/Anthodev/herdr-gitlab-reviews/compare/v0.2.0...v0.3.0)

## [0.2.0] - 2026-12-22

### Features

- feat(gitlab-reviews): publish the GitLab state from a started panel ([bffbe654](https://github.com/Anthodev/herdr-gitlab-reviews/commit/bffbe6548112a504da9d1974027a48de9f6117df))
- feat(gitlab-reviews): put approved merge requests last, faded on a soft green ([73a0f379](https://github.com/Anthodev/herdr-gitlab-reviews/commit/73a0f3792b323dd4ad912d7bf03e48c97cf4adcd))
- feat(gitlab-reviews): hatch merge requests with conflicts in soft red ([d1326e30](https://github.com/Anthodev/herdr-gitlab-reviews/commit/d1326e3052b274c6926aeba89f2d84d4f8a1ca13))
- feat(gitlab-reviews): put merge requests where it is your turn first, on soft yellow ([9e7d42ec](https://github.com/Anthodev/herdr-gitlab-reviews/commit/9e7d42ec6d509c7e1923b625b048ffc2a96762d2))
- feat(gitlab-reviews): put merge requests with a failed pipeline first, on soft red ([609a5846](https://github.com/Anthodev/herdr-gitlab-reviews/commit/609a5846abb3198cd294b5cb5b608e4005fc4496))
- feat(gitlab-reviews): actions as a row of Tabler icons, approving asks to confirm ([7c86b03c](https://github.com/Anthodev/herdr-gitlab-reviews/commit/7c86b03cfec27732e06a8eb057f6a62ad51a46eb))

### Fixes

- fix(gitlab-reviews): leave your own merge requests out of the Assigned view ([3472668f](https://github.com/Anthodev/herdr-gitlab-reviews/commit/3472668fe396e84f2f11ddc563b753f95e38707c))

### Maintenance

- docs(gallery): move preview to repository root ([1e49045d](https://github.com/Anthodev/herdr-gitlab-reviews/commit/1e49045df52323726400ca6cc7ddf476533ff5ef))
- docs(gallery): name the mod Gitlab Reviews in the gallery ([c8044b47](https://github.com/Anthodev/herdr-gitlab-reviews/commit/c8044b478306dab2872eb00b0e5a7177692ce1af))
- docs(gallery): use GitLab brand casing in the gallery title ([ed70ab0b](https://github.com/Anthodev/herdr-gitlab-reviews/commit/ed70ab0b64f11ff2728aafd3dbfa651cd94a0ca4))
- docs(gallery): describe the mod for the gallery blurb ([0f8b1812](https://github.com/Anthodev/herdr-gitlab-reviews/commit/0f8b1812a9f211ee3001752abf3c8666e775c552))
- chore(graft): keep graft's local graph out of git, searchable by ripgrep ([fdf52abf](https://github.com/Anthodev/herdr-gitlab-reviews/commit/fdf52abf92c683514da6f69a884dc758c04b291f))
- docs(readme): explain why a restricted instance shows initials, not avatars ([a035284d](https://github.com/Anthodev/herdr-gitlab-reviews/commit/a035284d6c316eee47da9fe584c686458f72323a))
- docs(changelog): list commit titles under Unreleased ([4c3faf30](https://github.com/Anthodev/herdr-gitlab-reviews/commit/4c3faf30d2ad38bef93065ff8886e07022d4efc2))

Full changelog: [v0.1.0...v0.2.0](https://github.com/Anthodev/herdr-gitlab-reviews/compare/v0.1.0...v0.2.0)

## [0.1.0] - 2026-12-16

First version of the GitLab Reviews panel for the Herdr app: the merge requests you created or
are assigned to for the focused repository, on gitlab.com or a self-managed instance, through
`glab`.

### Features

- feat(gitlab-reviews): initial commit and first version of the mod ([4ee36b0e](https://github.com/Anthodev/herdr-gitlab-reviews/commit/4ee36b0ee7f99b6a5667ca71255a36ee3dcf7616)). All, Created and Assigned views with pipeline state and authors' avatars; open, checkout (jj or git), approve, comment and custom agent or shell actions; a probe block for toolbars; rate-limit handling.

### Build

- ci(release): add test and tag-driven release workflows ([e16d8df8](https://github.com/Anthodev/herdr-gitlab-reviews/commit/e16d8df8a5e7a9bf5b2ff46bcc1c13085c05132f)). Tests on every push to `develop` and every pull request, and a GitHub Release built from a `vX.Y.Z` tag once `develop`'s CI passed on that commit, with the mod as `gitlab-reviews-vX.Y.Z.tar.gz`.

### Maintenance

- docs(codebase): remove redundant comments ([d1ab319f](https://github.com/Anthodev/herdr-gitlab-reviews/commit/d1ab319fdd21d7534218462c7bb6fd5d88dbb179)). Keep comments that explain non-obvious constraints
  and integration quirks; behavior is unchanged.

Full changelog: [v0.1.0](https://github.com/Anthodev/herdr-gitlab-reviews/commits/v0.1.0)
