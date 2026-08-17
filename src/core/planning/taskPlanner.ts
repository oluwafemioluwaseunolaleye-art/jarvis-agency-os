import type { TaskRepository } from "../../database/repositories.js";
import type { Task } from "../../database/types.js";

// Minimal helper agents use to record follow-up work in the `tasks` table
// (e.g. "call this HOT lead within 24h"). Deliberately thin — this is not a
// scheduler or a planning engine, just a consistent way for any agent to
// leave a durable to-do behind.
export class TaskPlanner {
  constructor(private readonly tasks: TaskRepository) {}

  async planFollowUp(input: {
    title: string;
    description?: string;
    assignedAgent: string;
    relatedLeadId?: string;
    relatedClientId?: string;
    dueAt?: Date;
  }): Promise<Task> {
    return this.tasks.create({
      title: input.title,
      description: input.description ?? null,
      related_lead_id: input.relatedLeadId ?? null,
      related_client_id: input.relatedClientId ?? null,
      assigned_agent: input.assignedAgent,
      status: "TODO",
      due_at: input.dueAt ? input.dueAt.toISOString() : null,
    });
  }
}
