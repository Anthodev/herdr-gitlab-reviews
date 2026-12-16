# Changelog

All notable changes to this mod. A release's notes are its section below, taken from the tagged
commit by `scripts/release-notes.mjs`: write the section, then tag.

## [Unreleased]

First version of the GitLab Reviews panel for the Herdr app: the merge requests you created or
are assigned to for the focused repository, on gitlab.com or a self-managed instance, through
`glab`.

### Features

- feat(gitlab-reviews): initial commit and first version of the mod ([4ee36b0e](https://github.com/Anthodev/herdr-gitlab-reviews/commit/4ee36b0ee7f99b6a5667ca71255a36ee3dcf7616)). All, Created and Assigned views with pipeline state and authors' avatars; open, checkout (jj or git), approve, comment and custom agent or shell actions; a probe block for toolbars; rate-limit handling.

### Build

- Test and release workflows: tests on every push to `develop` and every pull request, and a GitHub Release built from a `vX.Y.Z` tag once `develop`'s CI passed on that commit.
