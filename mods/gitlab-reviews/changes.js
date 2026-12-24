// Which merge requests moved to another group since the last look, on every project of a host.
import { resolve } from "./status.js";

// GitLab passes through these by itself: the group known before stays.
const SETTLING = new Set(["checking", "unchecked", "preparing", "syncing"]);

export const changeId = (host, m) => `${String(host ?? "").toLowerCase()}|${m.key}`;

// Other listing settings give another list, not changes.
const listing = (cfg) => JSON.stringify([cfg.includeDrafts, cfg.includeReviewRequests, cfg.labels, cfg.excludeLabels]);

/** Your own action is not news: the group it leads to is recorded, not reported. */
export const withOwn = (state, id, at = Date.now()) => ({ ...state, own: { ...state?.own, [id]: at } });

/**
 * state: { seen: { host: { listing, groups: { key: group } } }, changed: [{ id, iid, project, title, url }], own: { id: time } }.
 * A host's first look only records. A new merge request counts when it needs you. since: when this look started.
 */
export function nextState(state, host, cfg, mrs, me, since = Date.now()) {
  const had = state?.seen?.[host], known = had?.listing === listing(cfg) ? had.groups : null;
  const groups = {}, moved = [], own = { ...state?.own };
  for (const m of mrs) {
    const r = resolve(m, me), settling = SETTLING.has(r.primary.id), before = known?.[m.key], group = settling ? before : r.group;
    if (!group) continue;
    groups[m.key] = group;
    const id = changeId(host, m), mine = id in own;
    if (mine && !settling && own[id] <= since) delete own[id]; // an earlier look may not show the action yet
    if (known && !mine && (before ? before !== group : group === "you")) moved.push({ id, iid: m.iid, project: m.project, title: m.title, url: m.url });
  }
  const listed = new Set(mrs.map((m) => changeId(host, m))), again = new Set(moved.map((c) => c.id));
  const kept = (state?.changed ?? []).filter((c) => !again.has(c.id) && (listed.has(c.id) || !c.id.startsWith(`${host}|`)));
  for (const id of Object.keys(own)) if (id.startsWith(changeId(host, { key: "" })) && !listed.has(id)) delete own[id];
  return { seen: { ...state?.seen, [host]: { listing: listing(cfg), groups } }, changed: [...kept, ...moved], own };
}
