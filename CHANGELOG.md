# Changelog

All notable changes to this mod. A release's notes are its section below, taken from the tagged
commit by `scripts/release-notes.mjs`: write the section, then tag. Each entry is a commit's title
with its linked short hash, under Features, Fixes or Maintenance.

## [Unreleased]

### Features

- feat(gitlab-reviews): two-line rows with a status in a word, grouped by whose turn it is, with a status filter and a choice of status color (bar, background or both)
- feat(gitlab-reviews): offer the mod's new releases in the panel and install them on a click
- feat(gitlab-reviews): choose each custom action's icon among Tabler's outline icons
- feat(gitlab-reviews): let an agent action resume the merge request's session with a follow-up message
- feat(gitlab-reviews): choose which buttons an unfolded merge request shows
- feat(gitlab-reviews): merge a merge request after a second click, and read its description in a floating window
- feat(gitlab-reviews): reorder a merge request's buttons, each custom action included, and hide a custom action, in the settings, by drag and drop or with arrows
- feat(gitlab-reviews): publish the panel button's icon, in color on GitLab, for Kumi
- feat(gitlab-reviews): choose whether others' merge requests show the Merge button
- feat(gitlab-reviews): choose whether a custom action shows on your merge requests, others' or all
- feat(gitlab-reviews): list the merge requests you approved in their own group, last, instead of Waiting on others
- feat(gitlab-reviews): resize the description window, the comment dialog and the settings from their corner, and keep each size
- feat(gitlab-reviews): choose whether approving resolves all the threads, and which pipeline state Merge asks for
- feat(gitlab-reviews): sort the settings into tabs: List, Buttons, Custom actions and General

### Maintenance

- docs(codebase): keep only the comments the code needs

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
