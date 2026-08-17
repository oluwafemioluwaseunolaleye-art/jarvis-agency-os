// Deliberately tiny: JARVIS's real audit trail is the agent_runs/tool_runs
// tables (see ToolContext + orchestrator.runTool). This logger is just the
// human-readable, real-time console stream — one JSON line per event so it
// stays greppable and pipeable.

export interface LogFields {
  requestId?: string;
  sessionId?: string;
  agent?: string;
  tool?: string;
  durationMs?: number;
  [key: string]: unknown;
}

export interface Logger {
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
  debug(msg: string, fields?: LogFields): void;
}

type Level = "info" | "warn" | "error" | "debug";

function write(level: Level, msg: string, fields?: LogFields): void {
  const line = JSON.stringify({ level, msg, time: new Date().toISOString(), ...fields });
  if (level === "error") process.stderr.write(line + "\n");
  else process.stdout.write(line + "\n");
}

export class ConsoleLogger implements Logger {
  info(msg: string, fields?: LogFields): void {
    write("info", msg, fields);
  }
  warn(msg: string, fields?: LogFields): void {
    write("warn", msg, fields);
  }
  error(msg: string, fields?: LogFields): void {
    write("error", msg, fields);
  }
  debug(msg: string, fields?: LogFields): void {
    if (process.env.JARVIS_DEBUG) write("debug", msg, fields);
  }
}

// Test-only: captures log calls in memory instead of writing to stdout/stderr.
export class SilentLogger implements Logger {
  public readonly entries: Array<{ level: Level; msg: string; fields?: LogFields }> = [];
  info(msg: string, fields?: LogFields): void {
    this.entries.push({ level: "info", msg, fields });
  }
  warn(msg: string, fields?: LogFields): void {
    this.entries.push({ level: "warn", msg, fields });
  }
  error(msg: string, fields?: LogFields): void {
    this.entries.push({ level: "error", msg, fields });
  }
  debug(msg: string, fields?: LogFields): void {
    this.entries.push({ level: "debug", msg, fields });
  }
}
