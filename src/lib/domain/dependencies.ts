import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { DependencyType, GoalStatus, TaskStatus } from "@/db/schema";
import { createNotification } from "./activity";

export class CyclicDependencyError extends Error {
  status = 409;
  cyclePath: string[];
  constructor(message: string, cyclePath: string[] = []) {
    super(message);
    this.cyclePath = cyclePath;
  }
}

/**
 * Checks if adding an edge sourceId -> targetId creates a cycle in the graph.
 * Returns the cycle node ID path if a cycle exists, or null if acyclic.
 */
export function detectCycle(
  edges: Array<{ source: string; target: string }>,
  newSource: string,
  newTarget: string
): string[] | null {
  if (newSource === newTarget) return [newSource, newTarget];

  const adj = new Map<string, string[]>();
  for (const e of edges) {
    const list = adj.get(e.source) ?? [];
    list.push(e.target);
    adj.set(e.source, list);
  }

  // If target can already reach source, adding source -> target creates a cycle.
  const visited = new Set<string>();
  const path: string[] = [];

  function dfs(node: string): boolean {
    if (node === newSource) {
      path.push(node);
      return true;
    }
    if (visited.has(node)) return false;
    visited.add(node);
    path.push(node);

    const neighbors = adj.get(node) ?? [];
    for (const next of neighbors) {
      if (dfs(next)) return true;
    }
    path.pop();
    return false;
  }

  if (dfs(newTarget)) {
    return [newSource, ...path];
  }
  return null;
}

export function isTaskPredecessorSatisfied(
  predStatus: TaskStatus,
  succStatus: TaskStatus,
  type: DependencyType
): boolean {
  switch (type) {
    case "finish_to_start":
      return predStatus === "completed";
    case "start_to_start":
      return predStatus === "in_progress" || predStatus === "in_review" || predStatus === "completed";
    case "finish_to_finish":
      return succStatus !== "completed" || predStatus === "completed";
    case "start_to_finish":
      return (
        succStatus !== "completed" ||
        predStatus === "in_progress" ||
        predStatus === "in_review" ||
        predStatus === "completed"
      );
  }
}

export function isGoalPredecessorSatisfied(
  predStatus: GoalStatus,
  succStatus: GoalStatus,
  type: DependencyType
): boolean {
  switch (type) {
    case "finish_to_start":
      return predStatus === "completed";
    case "start_to_start":
      return predStatus === "in_progress" || predStatus === "completed";
    case "finish_to_finish":
      return succStatus !== "completed" || predStatus === "completed";
    case "start_to_finish":
      return succStatus !== "completed" || predStatus === "in_progress" || predStatus === "completed";
  }
}

export function dependencyTypeLabel(type: DependencyType | string): string {
  switch (type) {
    case "finish_to_start":
      return "Finish-to-Start (FS)";
    case "start_to_start":
      return "Start-to-Start (SS)";
    case "finish_to_finish":
      return "Finish-to-Finish (FF)";
    case "start_to_finish":
      return "Start-to-Finish (SF)";
    case "contributes_to":
      return "Contributes to";
    case "relates_to":
      return "Relates to";
    default:
      return type;
  }
}

/**
 * Recalculates `isBlocked` & `blockedReason` across all tasks in a project
 * and notifies assignees whenever a previously blocked task becomes unblocked.
 */
export async function recomputeTaskDependencies(
  projectId: string,
  workspaceId: string,
  actorId?: string | null
) {
  const db = await getDb();
  const [allTasks, allDeps] = await Promise.all([
    db.select().from(schema.tasks).where(eq(schema.tasks.projectId, projectId)),
    db
      .select()
      .from(schema.taskDependencies)
      .where(eq(schema.taskDependencies.projectId, projectId)),
  ]);

  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  const incoming = new Map<string, typeof allDeps>();
  for (const d of allDeps) {
    if (!d.mandatory) continue;
    const list = incoming.get(d.successorTaskId) ?? [];
    list.push(d);
    incoming.set(d.successorTaskId, list);
  }

  for (const task of allTasks) {
    const reqs = incoming.get(task.id) ?? [];
    const blockingTitles: string[] = [];

    for (const dep of reqs) {
      const pred = taskMap.get(dep.predecessorTaskId);
      if (!pred) continue;
      const satisfied = isTaskPredecessorSatisfied(pred.status, task.status, dep.type);
      if (!satisfied) {
        blockingTitles.push(`${pred.title} (${dep.type.replaceAll("_", "-")})`);
      }
    }

    const nowBlocked = blockingTitles.length > 0;
    const newReason = nowBlocked ? `Waiting on: ${blockingTitles.join(", ")}` : null;

    if (task.isBlocked !== nowBlocked || task.blockedReason !== newReason) {
      await db
        .update(schema.tasks)
        .set({
          isBlocked: nowBlocked,
          blockedReason: newReason,
          updatedAt: new Date(),
        })
        .where(eq(schema.tasks.id, task.id));

      // Notify assignee if task just became unblocked!
      if (task.isBlocked && !nowBlocked && task.assigneeId) {
        await createNotification({
          userId: task.assigneeId,
          workspaceId,
          projectId,
          type: "unblocked",
          title: "Task unblocked",
          message: `"${task.title}" is now ready to start — all blocking prerequisites are complete.`,
          linkUrl: `/projects/${projectId}/tasks?taskId=${task.id}`,
          actorId: actorId ?? null,
        });
      }
    }
  }
}

/**
 * Recalculates `isBlocked` & `blockedReason` across all goals in a project.
 */
export async function recomputeGoalDependencies(
  projectId: string,
  workspaceId: string,
  actorId?: string | null
) {
  const db = await getDb();
  const [allGoals, allRels] = await Promise.all([
    db.select().from(schema.goals).where(eq(schema.goals.projectId, projectId)),
    db
      .select()
      .from(schema.goalRelationships)
      .where(eq(schema.goalRelationships.projectId, projectId)),
  ]);

  const goalMap = new Map(allGoals.map((g) => [g.id, g]));
  const depTypes = new Set(["finish_to_start", "start_to_start", "finish_to_finish", "start_to_finish"]);
  const incoming = new Map<string, typeof allRels>();

  for (const r of allRels) {
    if (!r.mandatory || !depTypes.has(r.type)) continue;
    const list = incoming.get(r.targetGoalId) ?? [];
    list.push(r);
    incoming.set(r.targetGoalId, list);
  }

  for (const goal of allGoals) {
    const reqs = incoming.get(goal.id) ?? [];
    const blockingTitles: string[] = [];

    for (const rel of reqs) {
      const pred = goalMap.get(rel.sourceGoalId);
      if (!pred) continue;
      if (!isGoalPredecessorSatisfied(pred.status, goal.status, rel.type as DependencyType)) {
        blockingTitles.push(`${pred.title} (${rel.type.replaceAll("_", "-")})`);
      }
    }

    const nowBlocked = blockingTitles.length > 0;
    const newReason = nowBlocked ? `Waiting on: ${blockingTitles.join(", ")}` : null;
    const nextStatus: GoalStatus =
      nowBlocked && goal.status !== "completed"
        ? "blocked"
        : !nowBlocked && goal.status === "blocked"
          ? "in_progress"
          : goal.status;

    if (
      goal.isBlocked !== nowBlocked ||
      goal.blockedReason !== newReason ||
      goal.status !== nextStatus
    ) {
      await db
        .update(schema.goals)
        .set({
          isBlocked: nowBlocked,
          blockedReason: newReason,
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(schema.goals.id, goal.id));

      if (goal.isBlocked && !nowBlocked && goal.ownerId) {
        await createNotification({
          userId: goal.ownerId,
          workspaceId,
          projectId,
          type: "unblocked",
          title: "Goal unblocked",
          message: `"${goal.title}" is no longer blocked by prerequisite goals.`,
          linkUrl: `/projects/${projectId}/goals?goalId=${goal.id}`,
          actorId: actorId ?? null,
        });
      }
    }
  }
}

export async function assertNoTaskCycle(
  projectId: string,
  predecessorTaskId: string,
  successorTaskId: string
) {
  const db = await getDb();
  const [deps, allTasks] = await Promise.all([
    db
      .select()
      .from(schema.taskDependencies)
      .where(eq(schema.taskDependencies.projectId, projectId)),
    db.select({ id: schema.tasks.id, title: schema.tasks.title }).from(schema.tasks).where(eq(schema.tasks.projectId, projectId)),
  ]);
  const titleMap = new Map(allTasks.map((t) => [t.id, t.title]));
  const cycle = detectCycle(
    deps.map((d) => ({ source: d.predecessorTaskId, target: d.successorTaskId })),
    predecessorTaskId,
    successorTaskId
  );
  if (cycle) {
    const names = cycle.map((id) => titleMap.get(id) ?? id).join(" → ");
    throw new CyclicDependencyError(
      `Circular dependency detected: ${names}. Remove an existing link before adding this dependency.`,
      cycle
    );
  }
}

export async function assertNoGoalCycle(
  projectId: string,
  sourceGoalId: string,
  targetGoalId: string
) {
  const db = await getDb();
  const [rels, allGoals] = await Promise.all([
    db
      .select()
      .from(schema.goalRelationships)
      .where(eq(schema.goalRelationships.projectId, projectId)),
    db
      .select({ id: schema.goals.id, title: schema.goals.title, parentGoalId: schema.goals.parentGoalId })
      .from(schema.goals)
      .where(eq(schema.goals.projectId, projectId)),
  ]);
  const titleMap = new Map(allGoals.map((g) => [g.id, g.title]));
  const depTypes = new Set(["finish_to_start", "start_to_start", "finish_to_finish", "start_to_finish"]);
  const edges = rels
    .filter((r) => depTypes.has(r.type))
    .map((r) => ({ source: r.sourceGoalId, target: r.targetGoalId }));

  const cycle = detectCycle(edges, sourceGoalId, targetGoalId);
  if (cycle) {
    const names = cycle.map((id) => titleMap.get(id) ?? id).join(" → ");
    throw new CyclicDependencyError(
      `Circular goal dependency detected: ${names}. Goals cannot depend on each other in a loop.`,
      cycle
    );
  }
}

export async function assertNoGoalParentCycle(
  projectId: string,
  goalId: string,
  newParentGoalId: string | null
) {
  if (!newParentGoalId) return;
  if (goalId === newParentGoalId) {
    throw new CyclicDependencyError("A goal cannot be its own parent.");
  }
  const db = await getDb();
  const allGoals = await db
    .select({ id: schema.goals.id, parentGoalId: schema.goals.parentGoalId })
    .from(schema.goals)
    .where(eq(schema.goals.projectId, projectId));
  const parentMap = new Map(allGoals.map((g) => [g.id, g.parentGoalId]));

  let cursor: string | null | undefined = newParentGoalId;
  const visited = new Set<string>();
  while (cursor) {
    if (cursor === goalId) {
      throw new CyclicDependencyError("Cannot move a goal inside one of its own descendant sub-goals.");
    }
    if (visited.has(cursor)) break;
    visited.add(cursor);
    cursor = parentMap.get(cursor);
  }
}
