import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from "gpui-base";
import { closeOverlay, knownAgents, checking } from "herdr";
import { ICON, loadConfig, saveConfig, iconNames } from "./store.js";
import { parseConfig, normalizeConfig, labelList, moved, actionKey, freeId, BUTTONS, MIN_REFRESH, MAX_REFRESH } from "./config.js";
import { PAGE } from "./gitlab.js";
import { PLACEHOLDER_HELP } from "./template.js";
import { toast, message } from "./actions.js";
import { actionIcon, searchIcons } from "./icons.js";
import { RESUMABLE } from "./sessions.js";
import { button, iconButton, segmented, toggle, colors } from "./ui.js";

const MAX_ICONS = 80;
const TABS = [["list", "List"], ["buttons", "Buttons"], ["actions", "Custom actions"], ["general", "General"]];
const BUTTON_LABELS = Object.fromEntries(BUTTONS);

const field = (value, placeholder) => InputState.new({ value: value ?? "", placeholder });

export class SettingsDialog {
  init(p, cx) {
    this.p = p; this.tab = "list";
    this.ready = false; this.saving = false; this.error = null; this.agents = [];
    this.icons = []; this.picker = null; this.drag = null;
    this.fill(parseConfig(null));
    if (checking()) { this.ready = true; return; }
    cx.spawn(async (cx) => { this.release(); this.fill(await loadConfig()); this.ready = true; cx.notify(); });
    cx.spawn(async (cx) => { try { this.agents = (await knownAgents()) ?? []; cx.notify(); } catch { /* none listed */ } });
    cx.spawn(async (cx) => { try { this.icons = await iconNames(); cx.notify(); } catch { /* the picker says so */ } });
  }

  fill(c) {
    this.scope = c.scope; this.includeDrafts = c.includeDrafts; this.includeReviewRequests = c.includeReviewRequests;
    this.avatars = c.avatars; this.statusMark = c.statusMark; this.checkUpdates = c.checkUpdates;
    this.hidden = new Set(c.hiddenButtons); this.order = c.buttonOrder; this.mergeOthers = c.mergeOthers;
    this.mergeCi = c.mergeCi; this.enableAutoMerge = c.enableAutoMerge; this.resolveOnApprove = c.resolveOnApprove; this.offerWorktreeRemoval = c.offerWorktreeRemoval;
    this.refresh = field(String(c.refreshSeconds), `${MIN_REFRESH}–${MAX_REFRESH}`);
    this.maxPerList = field(String(c.maxPerList), `1–${PAGE}`);
    this.labels = field(c.labels.join(", "), "e.g. needs-review, backend");
    this.excludeLabels = field(c.excludeLabels.join(", "), "e.g. wip, blocked");
    this.hostname = field(c.hostname, "From the remote, e.g. gitlab.corp.io");
    this.remote = field(c.remote, "origin");
    this.glab = field(c.glab, "glab");
    this.actions = c.actions.map((a) => this.actionRow(a));
  }

  actionRow(a) {
    const name = field(a.name, "Name shown on the button");
    name.on("change", (_e, cx) => cx.notify());
    return {
      id: a.id, name, kind: a.kind, where: a.where, icon: a.icon, resume: a.resume, showOn: a.showOn,
      agent: field(a.agent, "Agent key (empty: the first installed)"),
      command: TextareaState.new({ value: a.command, placeholder: "Prompt or shell command", rows: 3 }),
      followUp: TextareaState.new({ value: a.followUp, placeholder: "Follow-up message (empty: the prompt again)", rows: 2 }),
    };
  }

  addAction() {
    const a = this.actionRow({ id: freeId(new Set(this.actions.map((x) => x.id))), name: "", icon: "", kind: "agent", agent: "", command: "", where: "terminal", resume: false, followUp: "", showOn: "all" });
    this.actions.push(a);
    this.order = [...this.order, actionKey(a)];
  }

  removeAction(a) {
    if (this.picker?.row === a) this.closePicker();
    this.releaseRow(a);
    this.actions = this.actions.filter((x) => x !== a);
    this.order = this.order.filter((k) => k !== actionKey(a));
    this.hidden.delete(actionKey(a));
  }

  closePicker() { this.picker?.search.release(); this.picker = null; }

  togglePicker(a) {
    const open = this.picker?.row !== a;
    this.closePicker();
    if (!open) return;
    const search = field("", "Search an icon, e.g. rocket");
    search.on("change", (_e, cx) => cx.notify());
    this.picker = { row: a, search };
    search.focus();
  }

  release() {
    this.closePicker();
    for (const s of [this.refresh, this.maxPerList, this.labels, this.excludeLabels, this.hostname, this.remote, this.glab]) s?.release();
    for (const a of this.actions ?? []) this.releaseRow(a);
  }

  releaseRow(a) { for (const s of [a.name, a.agent, a.command, a.followUp]) s.release(); }

  collect() {
    return normalizeConfig({
      refreshSeconds: Number(this.refresh.value()),
      scope: this.scope,
      maxPerList: Number(this.maxPerList.value()),
      includeDrafts: this.includeDrafts,
      includeReviewRequests: this.includeReviewRequests,
      avatars: this.avatars,
      statusMark: this.statusMark,
      checkUpdates: this.checkUpdates,
      hiddenButtons: [...this.hidden],
      mergeOthers: this.mergeOthers,
      mergeCi: this.mergeCi,
      enableAutoMerge: this.enableAutoMerge,
      resolveOnApprove: this.resolveOnApprove,
      offerWorktreeRemoval: this.offerWorktreeRemoval,
      buttonOrder: this.order,
      labels: labelList(this.labels.value()),
      excludeLabels: labelList(this.excludeLabels.value()),
      hostname: this.hostname.value(),
      remote: this.remote.value(),
      glab: this.glab.value(),
      actions: this.actions.map((a) => ({ id: a.id, name: a.name.value(), icon: a.icon, kind: a.kind, agent: a.agent.value(), command: a.command.value(), where: a.where, resume: a.resume, followUp: a.followUp.value(), showOn: a.showOn })),
    });
  }

  save(cx) {
    if (this.saving) return;
    const n = Number(this.refresh.value());
    if (!Number.isFinite(n) || n < MIN_REFRESH || n > MAX_REFRESH) { this.error = `The refresh delay is in seconds, from ${MIN_REFRESH} to ${MAX_REFRESH}.`; this.tab = "general"; return; }
    const max = Number(this.maxPerList.value());
    if (!Number.isInteger(max) || max < 1 || max > PAGE) { this.error = `The number of merge requests per list goes from 1 to ${PAGE}.`; this.tab = "list"; return; }
    const incomplete = this.actions.filter((a) => !a.name.value().trim() || !a.command.value().trim()).length;
    if (incomplete) { this.error = "Each custom action needs a name and a prompt or command (remove the empty ones)."; this.tab = "actions"; return; }
    this.saving = true; this.error = null;
    cx.spawn(async (cx) => {
      try { await saveConfig(this.collect()); toast("GitLab reviews", "Settings saved", "success"); closeOverlay(this.p.overlay); }
      catch (e) { this.error = `Not saved: ${message(e)}`; this.saving = false; cx.notify(); }
    });
  }

  input(t, state) {
    return div().w_full().h(28).px(8).flex().items_center().rounded(6).border_1().border_color(t.input ?? t.border).bg(t.background)
      .child(Input.new(state).flex_1().h_full().text_size(12.5));
  }

  row(t, title, hint, control) {
    return h_flex().gap(12).items_center().py(4)
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(div().text_size(12.5).child(title))
        .when(Boolean(hint), (el) => el.child(div().text_size(11.5).text_color(t.dim).child(hint))))
      .child(h_flex().flex_none().w(230).justify_end().child(control));
  }

  endDrag(cx, drop) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (drop && d.to !== d.from) this.order = moved(this.order, d.from, d.to);
    cx.notify();
  }

  grip(t, i) {
    return div().id(`glr-s-grip-${i}`).flex_none().p(4).rounded(5).cursor_grab().text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => { this.drag = { from: i, to: i }; cx.stop_propagation(); cx.notify(); })
      .child(svg(ICON("icons/grip-vertical")).size(14));
  }

  // The line shows where the dragged row lands.
  dropSpot(t, i, el) {
    const d = this.drag;
    return el.relative()
      .when(d?.from === i, (el) => el.opacity(0.5))
      .when(Boolean(d) && d.to === i && d.from !== i, (el) => el.child(div().absolute().left(0).right(0).h(2).bg(t.accent)
        .when(d?.from < i, (line) => line.bottom(0)).when(d?.from > i, (line) => line.top(0))))
      .on_mouse_move((_e, cx) => { if (this.drag && this.drag.to !== i) { this.drag.to = i; cx.notify(); } });
  }

  arrows(t, id, i) {
    const arrow = (dir, by, tip, disabled) =>
      iconButton(t, `${id}-${dir}`, `icons/arrow-${dir}`, tip, (_e, cx) => { this.order = moved(this.order, i, i + by); cx.notify(); }, { disabled });
    return h_flex().flex_none().gap(2).child(arrow("up", -1, "Move up", i === 0)).child(arrow("down", 1, "Move down", i === this.order.length - 1));
  }

  buttonRow(t, id, i) {
    const action = this.actions.find((a) => actionKey(a) === id);
    const label = action ? action.name.value().trim() || "New action" : BUTTON_LABELS[id];
    const row = this.row(t, label, action ? "Custom action" : null, h_flex().gap(10).items_center()
      .child(this.arrows(t, `glr-s-move-${id}`, i))
      .child(toggle(t, `glr-s-btn-${id}`, !this.hidden.has(id), (cx) => { if (!this.hidden.delete(id)) this.hidden.add(id); cx.notify(); })));
    return this.dropSpot(t, i, h_flex().gap(6).items_center().child(this.grip(t, i)).child(div().flex_1().min_w(0).child(row)));
  }

  section(t, title) { return div().pt(14).pb(4).text_size(11).font_semibold().text_color(t.muted).child(title.toUpperCase()); }

  iconPicker(t, a) {
    const query = this.picker.search.value(), found = searchIcons(this.icons, query, MAX_ICONS);
    const pick = (icon, cx) => { a.icon = icon; this.closePicker(); cx.notify(); };
    let note = null;
    if (this.icons.length === 0) note = "The icons could not be read.";
    else if (found.length === 0) note = "No icon has this name.";
    else if (found.length === MAX_ICONS) note = `The first ${MAX_ICONS}: type more to narrow them.`;
    return v_flex().gap(6)
      .child(h_flex().gap(6).items_center()
        .child(div().flex_1().child(this.input(t, this.picker.search)))
        .when(Boolean(a.icon), (el) => el.child(button(t, "glr-s-icon-default", "Default icon", null, (_e, cx) => pick("", cx)))))
      .child(h_flex().flex_wrap().gap(2).children(found.map((n) =>
        iconButton(t, `glr-s-icon-${n}`, `icons/${n}`, n, (_e, cx) => pick(n, cx), { active: n === a.icon }))))
      .when(Boolean(note), (el) => el.child(div().text_size(11.5).text_color(t.dim).child(note)));
  }

  actionCard(t, a, i) {
    const agentKeys = this.agents.filter((x) => x.installed).map((x) => x.key);
    return v_flex().gap(6).p(8).rounded(8).border_1().border_color(t.border).bg(t.surface)
      .child(h_flex().gap(6).items_center()
        .child(button(t, `glr-s-pick-${i}`, this.picker?.row === a ? "Close icons" : "Change icon", actionIcon(a), (_e, cx) => { this.togglePicker(a); cx.notify(); }, { tip: "Choose the icon of this action's button" }))
        .child(div().flex_1().child(this.input(t, a.name)))
        .child(segmented(t, `glr-s-kind-${i}`, [["agent", "Agent"], ["shell", "Shell"]], a.kind, (k, cx) => { a.kind = k; cx.notify(); }))
        .child(button(t, `glr-s-del-${i}`, "", "trash", (_e, cx) => { this.removeAction(a); cx.notify(); }, { tip: "Remove this action", danger: true })))
      .when(this.picker?.row === a, (el) => el.child(this.iconPicker(t, a)))
      .when(a.kind === "agent", (el) => el.child(v_flex().gap(4)
        .child(this.input(t, a.agent))
        .when(agentKeys.length > 0, (el) => el.child(h_flex().flex_wrap().gap(4).children(agentKeys.map((k) =>
          button(t, `glr-s-ag-${i}-${k}`, k, null, (_e, cx) => { a.agent.set_value(k); cx.notify(); }, { tip: `Use ${k}` })))))))
      .when(a.kind === "shell", (el) => el.child(h_flex().gap(8).items_center().text_size(12).text_color(t.dim)
        .child(div().child("Run"))
        .child(segmented(t, `glr-s-where-${i}`, [["terminal", "In a new tab"], ["background", "In the background"]], a.where, (w, cx) => { a.where = w; cx.notify(); }))))
      .child(div().h(70).rounded(6).border_1().border_color(t.input ?? t.border).bg(t.background).p(6)
        .child(Textarea.new(a.command).size_full().text_size(12.5)))
      .when(a.kind === "agent", (el) => el.child(h_flex().gap(8).items_center()
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(div().text_size(12).child("Resume the merge request's session"))
          .child(div().text_size(11.5).text_color(t.dim).child(`The next clicks send the message below to the session this action started. With ${RESUMABLE.join(" and ")} only.`)))
        .child(toggle(t, `glr-s-resume-${i}`, a.resume, (cx) => { a.resume = !a.resume; cx.notify(); }))))
      .when(a.kind === "agent" && a.resume, (el) => el.child(div().h(52).rounded(6).border_1().border_color(t.input ?? t.border).bg(t.background).p(6)
        .child(Textarea.new(a.followUp).size_full().text_size(12.5))))
      .child(h_flex().gap(8).items_center().text_size(12).text_color(t.dim)
        .child(div().child("Show on"))
        .child(segmented(t, `glr-s-show-${i}`, [["all", "All merge requests"], ["mine", "Mine"], ["others", "Others'"]], a.showOn, (s, cx) => { a.showOn = s; cx.notify(); })));
  }

  listTab(t) {
    return v_flex()
      .child(this.section(t, "Merge requests shown"))
      .child(this.row(t, "Merge requests of", "This project: the focused folder's remote. All: every project of the instance.",
        segmented(t, "glr-s-scope", [["project", "This project"], ["all", "All projects"]], this.scope, (s, cx) => { this.scope = s; cx.notify(); })))
      .child(this.row(t, "Merge requests per list", `The most recently updated, from 1 to ${PAGE}, in each of: created, assigned, review requests.`, this.input(t, this.maxPerList)))
      .child(this.row(t, "Show drafts", null, toggle(t, "glr-s-drafts", this.includeDrafts, (cx) => { this.includeDrafts = !this.includeDrafts; cx.notify(); })))
      .child(this.row(t, "Review requests in Assigned", "Also list merge requests where you are a reviewer.",
        toggle(t, "glr-s-reviews", this.includeReviewRequests, (cx) => { this.includeReviewRequests = !this.includeReviewRequests; cx.notify(); })))
      .child(this.row(t, "Only these labels", "Comma-separated; empty: all.", this.input(t, this.labels)))
      .child(this.row(t, "Hide these labels", "Comma-separated.", this.input(t, this.excludeLabels)))
      .child(this.section(t, "Appearance"))
      .child(this.row(t, "Status color", "How a merge request shows it: a bar on its left, its background, or both.",
        segmented(t, "glr-s-mark", [["bar", "Bar"], ["fill", "Background"], ["both", "Both"]], this.statusMark, (m, cx) => { this.statusMark = m; cx.notify(); })))
      .child(this.row(t, "Authors' avatars", "Downloaded once each from GitLab or Gravatar, without your token. Off: initials, no download.",
        toggle(t, "glr-s-avatars", this.avatars, (cx) => { this.avatars = !this.avatars; cx.notify(); })));
  }

  buttonsTab(t) {
    return v_flex()
      .child(this.section(t, "Approve and merge"))
      .child(this.row(t, "Resolve all threads when approving", "Also the ones others opened.",
        toggle(t, "glr-s-resolve-threads", this.resolveOnApprove, (cx) => { this.resolveOnApprove = !this.resolveOnApprove; cx.notify(); })))
      .child(this.row(t, "Offer to remove its worktree when approving", "When the branch has one, and you didn't create the merge request. Asks first.",
        toggle(t, "glr-s-worktree", this.offerWorktreeRemoval, (cx) => { this.offerWorktreeRemoval = !this.offerWorktreeRemoval; cx.notify(); })))
      .child(this.row(t, "Merge when the pipeline is", "Passed: without warnings. Without a pipeline, you can always merge. GitLab's own rules still apply.",
        segmented(t, "glr-s-merge-ci", [["any", "Any"], ["warnings", "Warnings"], ["passed", "Passed"]], this.mergeCi, (c, cx) => { this.mergeCi = c; cx.notify(); })))
      .child(this.row(t, "Enable auto-merge", this.mergeCi === "any"
        ? "Replaces Merge while checks run. Needs \"Merge when the pipeline is\" on Any."
        : "No effect for now: needs \"Merge when the pipeline is\" on Any.",
        toggle(t, "glr-s-auto-merge", this.enableAutoMerge, (cx) => { this.enableAutoMerge = !this.enableAutoMerge; cx.notify(); })))
      .child(this.row(t, "Merge button on others' merge requests", "Off: only on the ones you created.",
        toggle(t, "glr-s-merge-others", this.mergeOthers, (cx) => { this.mergeOthers = !this.mergeOthers; cx.notify(); })))
      .child(this.section(t, "Shown buttons and their order"))
      .child(div().pb(2).text_size(11.5).text_color(t.dim).child("Shown on an unfolded merge request, in this order: drag a row or use its arrows. Keys and commands work even when their button is hidden."))
      .children(this.order.map((id, i) => this.buttonRow(t, id, i)));
  }

  actionsTab(t) {
    return v_flex()
      .child(div().pt(12).pb(8).text_size(11.5).text_color(t.dim).child(`Placeholders: ${PLACEHOLDER_HELP}. In a shell command they become quoted variables ("$MR_BRANCH"), so don't quote them again.`))
      .child(v_flex().gap(8).children(this.actions.map((a, i) => this.actionCard(t, a, i))))
      .child(h_flex().pt(8).child(button(t, "glr-s-add", "Add an action", "plus", (_e, cx) => { this.addAction(); cx.notify(); })));
  }

  generalTab(t) {
    return v_flex()
      .child(this.section(t, "GitLab"))
      .child(this.row(t, "Refresh every (seconds)", "Only while the window is shown.", this.input(t, this.refresh)))
      .child(this.row(t, "GitLab host", "For a private instance whose API host differs from the remote's, or for “All projects” outside a repository. Log in with `glab auth login --hostname <host>`.", this.input(t, this.hostname)))
      .child(this.row(t, "Git remote", "The remote that points to GitLab.", this.input(t, this.remote)))
      .child(this.row(t, "glab command", "Name or full path.", this.input(t, this.glab)))
      .child(this.section(t, "This mod"))
      .child(this.row(t, "Check for updates", "Asks GitHub for the latest release when Herdr opens, then every 6 hours. Nothing is installed until you click Update.",
        toggle(t, "glr-s-updates", this.checkUpdates, (cx) => { this.checkUpdates = !this.checkUpdates; cx.notify(); })));
  }

  tabBody(t) {
    if (this.tab === "buttons") return this.buttonsTab(t);
    if (this.tab === "actions") return this.actionsTab(t);
    if (this.tab === "general") return this.generalTab(t);
    return this.listTab(t);
  }

  render() {
    const t = colors();
    return v_flex().id("glr-settings").size_full().bg(t.popover ?? t.surface).text_color(t.foreground).text_size(13)
      .when(Boolean(this.drag), (el) => el.cursor_grabbing()
        .on_window_mouse_move((e, cx) => { if (e.pressed_button !== "left") this.endDrag(cx, false); })
        .on_window_mouse_up("left", (_e, cx) => this.endDrag(cx, true)))
      .child(h_flex().h(44).flex_none().px(16).items_center().border_b(1).border_color(t.border)
        .child(div().font_semibold().child("GitLab reviews — settings")))
      .child(h_flex().flex_none().px(16).pt(10).pb(4)
        .child(segmented(t, "glr-s-tab", TABS, this.tab, (tab, cx) => { this.tab = tab; cx.notify(); })))
      .child(v_flex().id(`glr-settings-body-${this.tab}`).flex_1().min_h(0).px(16).pb(12).overflow_y_scrollbar()
        .child(this.tabBody(t)))
      .child(h_flex().h(52).flex_none().px(16).gap(8).items_center().border_t(1).border_color(t.border)
        .child(div().flex_1().min_w(0).text_size(12).text_color(this.error ? t.ansi1 : t.dim).truncate().child(this.error ?? (this.ready ? "" : "Reading the settings…")))
        .child(button(t, "glr-s-cancel", "Cancel", null, () => closeOverlay(this.p.overlay)))
        .child(button(t, "glr-s-save", "Save", null, (_e, cx) => { this.save(cx); cx.notify(); }, { primary: true, busy: this.saving, disabled: !this.ready })));
  }
}
