import { View } from "gpui-kit";
import { props } from "herdr";
import { Panel } from "./panel.js";
import { SettingsDialog } from "./settings.js";
import { CommentDialog } from "./comment.js";
import { DescriptionWindow } from "./description.js";
import { Probe } from "./probe.js";

const FACES = { settings: SettingsDialog, comment: CommentDialog, description: DescriptionWindow };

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
