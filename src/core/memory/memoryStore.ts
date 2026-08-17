import type { Repositories } from "../../database/repositories.js";
import { ShortTermStore } from "./shortTermStore.js";
import { LongTermMemory } from "./longTermMemory.js";
import { TaskHistory } from "./taskHistory.js";
import type { LongTermMemoryEntry, MemoryScope, MemoryStore, ShortTermContext, ShortTermMessage, TaskHistoryEntry } from "./types.js";

// Facade composing the three memory layers into the single MemoryStore
// interface the rest of JARVIS depends on.
export class JarvisMemoryStore implements MemoryStore {
  private readonly shortTerm = new ShortTermStore();
  private readonly longTerm: LongTermMemory;
  private readonly taskHistory: TaskHistory;

  constructor(repos: Repositories) {
    this.longTerm = new LongTermMemory(repos.memory);
    this.taskHistory = new TaskHistory(repos.tasks);
  }

  getShortTerm(sessionId: string): ShortTermContext {
    return this.shortTerm.getShortTerm(sessionId);
  }

  appendShortTerm(sessionId: string, msg: ShortTermMessage): void {
    this.shortTerm.appendShortTerm(sessionId, msg);
  }

  clearShortTerm(sessionId: string): void {
    this.shortTerm.clearShortTerm(sessionId);
  }

  remember(entry: Omit<LongTermMemoryEntry, "id" | "createdAt" | "updatedAt">): Promise<LongTermMemoryEntry> {
    return this.longTerm.remember(entry);
  }

  recall(scope: MemoryScope, scopeId: string | null, key?: string): Promise<LongTermMemoryEntry[]> {
    return this.longTerm.recall(scope, scopeId, key);
  }

  forget(id: string): Promise<void> {
    return this.longTerm.forget(id);
  }

  getTaskHistory(filter: { leadId?: string; clientId?: string; limit?: number }): Promise<TaskHistoryEntry[]> {
    return this.taskHistory.getTaskHistory(filter);
  }
}
