const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// The name becomes a path: anything but a plain Tabler name is dropped.
export const iconName = (v) => (typeof v === "string" && NAME.test(v.trim()) ? v.trim() : "");

export function actionIcon(a) {
  if (a.icon) return `icons/${a.icon}`;
  return a.kind === "agent" ? "sparkles" : "terminal";
}

export const SUGGESTED = [
  "sparkles", "robot", "wand", "brain", "message-chatbot", "terminal-2", "code", "file-diff", "git-merge", "git-branch",
  "git-pull-request", "eye", "search", "bug", "test-pipe", "flask", "shield-check", "lock", "checklist", "clipboard-check",
  "player-play", "rocket", "refresh", "tool", "hammer", "package", "database", "server", "cloud", "download",
  "upload", "book", "notes", "pencil", "tag", "flag", "star", "heart", "bell", "bolt",
];

export function searchIcons(names, query, max) {
  const words = query.toLowerCase().split(/[\s-]+/).filter(Boolean);
  if (!words.length) return SUGGESTED.filter((n) => names.includes(n)).slice(0, max);
  const exact = words.join("-");
  const rank = (n) => {
    if (n === exact) return 0;
    return n.startsWith(words[0]) ? 1 : 2;
  };
  return names.filter((n) => words.every((w) => n.includes(w)))
    .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1)).slice(0, max);
}
