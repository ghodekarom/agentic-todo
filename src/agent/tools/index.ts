import type { AgentContext } from '@/agent/context';
import { makeCompleteTaskTool } from './complete-task';
import { makeCreateTaskTool } from './create-task';
import { makeDeleteTaskTool } from './delete-task';
import { makeGetAllTasksTool } from './get-all-tasks';
import { makeGetPendingTasksTool } from './get-pending-tasks';
import { makeGetTaskByIdTool } from './get-task-by-id';
import { makeUpdateTaskTool } from './update-task';

/**
 * Builds the 7 task tools for a single request, capturing server-side userId
 * in closures so userId never appears in any tool schema (FR-AGENT-002, FR-AGENT-007).
 */
export function buildTaskTools(ctx: AgentContext) {
  return {
    createTask: makeCreateTaskTool(ctx),
    getAllTasks: makeGetAllTasksTool(ctx),
    getTaskById: makeGetTaskByIdTool(ctx),
    updateTask: makeUpdateTaskTool(ctx),
    deleteTask: makeDeleteTaskTool(ctx),
    completeTask: makeCompleteTaskTool(ctx),
    getPendingTasks: makeGetPendingTasksTool(ctx),
  };
}

export type TaskToolSet = ReturnType<typeof buildTaskTools>;
