import { View } from "gpui-kit";
import { props } from "herdr";
import { Panel } from "./panel.js";
import { SettingsDialog } from "./settings.js";
import { CommentDialog } from "./comment.js";
import { DescriptionWindow } from "./description.js";
import { ThreadsWindow } from "./threads.js";
import { Probe } from "./probe.js";
import { Resizer } from "./resize.js";

const FACES = { settings: SettingsDialog, comment: CommentDialog, description: DescriptionWindow, threads: ThreadsWindow };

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
    this.resizer = FACES[p.dialog] === Face ? new Resizer(p) : null;
  }

  async close() { this.face.close?.(); }

  render(cx) {
    const face = this.face.render(cx);
    return this.resizer ? this.resizer.render(face) : face;
  }
}
