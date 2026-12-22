// An action that resumes needs a session id it knows beforehand: only agents that accept one at
// launch are here. `file`: the shell pattern of a saved session ($1: its id).

/** @type {Record<string, { start: string, resume: string, file: string }>} */
const AGENTS = {
  claude: { start: "--session-id", resume: "--resume", file: '"${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/projects/*/"$1".jsonl' },
  pi: { start: "--session-id", resume: "--session-id", file: '"${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"/sessions/*/*_"$1".jsonl' },
};

export const RESUMABLE = Object.keys(AGENTS);

export const program = (argv) => String(argv?.[0] ?? "").split(/[\\/]/).pop().replace(/\.(exe|cmd|bat|ps1)$/i, "").toLowerCase();

export const canResume = (argv) => RESUMABLE.includes(program(argv));

export const sessionKey = (action, argv, mr, ctx) => `session:${JSON.stringify([ctx.on ?? "", ctx.host ?? "", mr.project, String(mr.iid), action.name, program(argv)])}`;

export const startArgv = (argv, id) => [...argv, AGENTS[program(argv)].start, id];
export const resumeArgv = (argv, id) => [...argv, AGENTS[program(argv)].resume, id];

// Exits 0 when the agent still has the session on disk.
export const savedArgv = (argv, id) => ["sh", "-c", `set -- ${AGENTS[program(argv)].file}; [ -e "$1" ]`, "sh", id];

// The terminal keeps its argv once the agent quits to a shell: only one listed among the agents is live.
export function liveTerminal(terminals, agents, id) {
  const live = new Set(agents.map((a) => a.address));
  return terminals.find((t) => live.has(t.address) && (t.argv ?? []).some((x) => String(x).includes(id)))?.address ?? null;
}
