# Changelog

All notable changes to this mod. A release's notes are its section below, taken from the tagged
commit by `scripts/release-notes.mjs`: write the section, then tag.

## [Unreleased]

- A started panel publishes `shared("gitlab-reviews.here")` like the probe, even while hidden: a
  tab bar can color the GitLab icon without a probe block in its layout.
- The Assigned view leaves out the merge requests you created, self-assigned ones included: they
  are in Created, as in the All view's groups.
- Approved merge requests (GitLab's `approved`, or approved by you) go last in their list, faded
  on a soft green; selected, they read as usual.
- A merge request with conflicts is hatched in soft red instead of carrying a ⚠; approved, it is
  still faded and last, its red hatching over the green.
- A merge request where it is your turn goes first in its list, oldest first, on soft yellow:
  yours, when a reviewer requested changes or commented; someone else's, when you did and they
  asked you to review again. Approved, it is not your turn.
- A merge request whose pipeline failed goes before all the others in its list, oldest first, on
  soft red, approved or not.
- A selected merge request's actions are a row of icons, without border or background, their name
  in the tooltip: they no longer wrap onto an uneven second line.
- Icons from [Tabler Icons](https://tabler.io/icons) (MIT), credited in the README.
- Approving asks for confirmation, as Kumi's sub-agent kill: the first click (or key press) turns
  the button yellow, with a "?", a second within 4 seconds approves.
- README: why a self-managed instance with the Public visibility level restricted shows initials
  only (GitLab serves avatars there to a browser session, never to a token).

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
