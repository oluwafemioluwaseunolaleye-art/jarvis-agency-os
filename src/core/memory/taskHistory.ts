import type { TaskRepository } from "../../database/repositories.js";
import type { TaskHistoryEntry } from "./types.js";

// Always filtered by leadId/clientId/limit — never an unbounded dump. This
// is intentionally the simplest possible read model for the foundation
// release; richer history (e.g. joining in agent_runs/tool_runs per task)
// can be layered on later without changing the MemoryStore interface.
export class TaskHistory {
  constructor(private readonly tasks: TaskRepository) {}

  async getTaskHistory(filter: { leadId?: string; clientId?: string; limit?: number }): Promise<TaskHistoryEntry[]> {
    const rows = await this.tasks.list({
      relatedLeadId: filter.leadId,
      relatedClientId: filter.clientId,
      limit: filter.limit ?? 50,
    });

    return rows.map((task) => ({
      taskId: task.id,
      title: task.title,
      status: task.status,
      relatedLeadId: task.related_lead_id ?? undefined,
      relatedClientId: task.related_client_id ?? undefined,
    }));
  }
}
