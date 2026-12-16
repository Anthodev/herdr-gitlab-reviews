// gitlab-reviews: a panel listing your open GitLab merge requests (created by you, assigned to
// you, or waiting for your review) for the focused folder's project, with their pipelines, and
// actions on each: open, checkout (jj or git), approve, comment, and custom agent/shell actions.
// Requests go through the `glab` CLI: the mod keeps no credential.
//
// One mod, four faces, chosen by props: the panel (no props), the settings dialog
// ({ dialog: "settings" }), the comment dialog ({ dialog: "comment", mr, ctx }) and the probe
// ({ part: "probe" }: no surface; it tells other mods whether the focused repository is on GitLab).

import { View } from "gpui-kit";
import { props } from "herdr";
import { Panel } from "./panel.js";
import { SettingsDialog } from "./settings.js";
import { CommentDialog } from "./comment.js";
import { Probe } from "./probe.js";

const FACES = { settings: SettingsDialog, comment: CommentDialog };

function faceOf(p) {
  if (p.part === "probe") return Probe;
  return FACES[p.dialog] ?? Panel;
}

export default class GitlabReviews extends View {
  init(_props, cx) {
    const p = props() ?? {};
    const Face = faceOf(p);
    this.face = new Face();
    this.face.init(p, cx);
  }

  render(cx) { return this.face.render(cx); }
}
