// Which merge requests moved to another group since the last look, on every project of a host.
import { resolve } from "./status.js";

// GitLab passes through these by itself: the group known before stays.
const SETTLING = new Set(["checking", "unchecked", "preparing", "syncing"]);

export const changeId = (host, m) => `${String(host ?? "").toLowerCase()}|${m.key}`;

// Other listing settings give another list, not changes.
const listing = (cfg) => JSON.stringify([cfg.includeDrafts, cfg.includeReviewRequests, cfg.labels, cfg.excludeLabels]);

/**
 * state: { seen: { host: { listing, groups: { key: group } } }, changed: [{ id, iid, project, title, url }] }.
 * A host's first look only records. A new merge request counts when it needs you.
 */
export function nextState(state, host, cfg, mrs, me) {
  const had = state?.seen?.[host], known = had?.listing === listing(cfg) ? had.groups : null;
  const groups = {}, moved = [];
  for (const m of mrs) {
    const r = resolve(m, me), before = known?.[m.key], group = SETTLING.has(r.primary.id) ? before : r.group;
    if (!group) continue;
    groups[m.key] = group;
    if (known && (before ? before !== group : group === "you")) moved.push({ id: changeId(host, m), iid: m.iid, project: m.project, title: m.title, url: m.url });
  }
  const listed = new Set(mrs.map((m) => changeId(host, m))), again = new Set(moved.map((c) => c.id));
  const kept = (state?.changed ?? []).filter((c) => !again.has(c.id) && (listed.has(c.id) || !c.id.startsWith(`${host}|`)));
  return { seen: { ...state?.seen, [host]: { listing: listing(cfg), groups } }, changed: [...kept, ...moved] };
}
