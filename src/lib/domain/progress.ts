import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { GoalStatus, TaskStatus } from "@/db/schema";

const TASK_PROGRESS_WEIGHT: Record<TaskStatus, number> = {
  backlog: 0,
  todo: 0,
  in_progress: 50,
  in_review: 80,
  completed: 100,
};

/**
 * Recursively computes goal progress from child goals + directly linked tasks.
 * Respects manual overrides (`progressMode === 'manual'`), while still persisting
 * computed status/completion rules cleanly up the hierarchy and onto the project.
 */
export async function recalculateProjectProgress(projectId: string): Promise<number> {
  const db = await getDb();
  const [project] = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .limit(1);
  if (!project) return 0;

  const [allGoals, allTasks] = await Promise.all([
    db.select().from(schema.goals).where(eq(schema.goals.projectId, projectId)),
    db.select().from(schema.tasks).where(eq(schema.tasks.projectId, projectId)),
  ]);

  const childrenMap = new Map<string | null, typeof allGoals>();
  for (const g of allGoals) {
    const key = g.parentGoalId ?? null;
    const list = childrenMap.get(key) ?? [];
    list.push(g);
    childrenMap.set(key, list);
  }

  const tasksByGoal = new Map<string, typeof allTasks>();
  for (const t of allTasks) {
    if (!t.goalId) continue;
    const list = tasksByGoal.get(t.goalId) ?? [];
    list.push(t);
    tasksByGoal.set(t.goalId, list);
  }

  const computedMap = new Map<string, { progress: number; nextStatus: GoalStatus }>();
  const visiting = new Set<string>();

  function computeGoal(goal: (typeof allGoals)[number]): number {
    if (computedMap.has(goal.id)) return computedMap.get(goal.id)!.progress;
    if (visiting.has(goal.id)) return goal.computedProgress;
    visiting.add(goal.id);

    const childGoals = childrenMap.get(goal.id) ?? [];
    const directTasks = tasksByGoal.get(goal.id) ?? [];

    let autoProgress = 0;
    const requiredChildren = childGoals.filter((c) => c.required);
    const itemsForAvg: number[] = [];

    for (const cg of childGoals) {
      itemsForAvg.push(computeGoal(cg));
    }
    for (const task of directTasks) {
      itemsForAvg.push(TASK_PROGRESS_WEIGHT[task.status] ?? 0);
    }

    if (itemsForAvg.length > 0) {
      autoProgress = Math.round(
        itemsForAvg.reduce((sum, v) => sum + v, 0) / itemsForAvg.length
      );
    } else if (goal.status === "completed") {
      autoProgress = 100;
    } else if (goal.status === "in_progress") {
      autoProgress = 25;
    } else {
      autoProgress = 0;
    }

    const effectiveProgress =
      goal.progressMode === "manual" && goal.manualProgress !== null
        ? Math.max(0, Math.min(100, Math.round(goal.manualProgress)))
        : autoProgress;

    // Completion rule evaluation
    let nextStatus = goal.status;
    const allRequiredChildrenComplete =
      requiredChildren.length > 0 &&
      requiredChildren.every((c) => {
        const entry = computedMap.get(c.id);
        return entry ? entry.progress === 100 || entry.nextStatus === "completed" : c.status === "completed";
      });
    const allDirectTasksComplete =
      directTasks.length > 0 && directTasks.every((t) => t.status === "completed");

    if (project.completionRule === "all_required_children" && goal.progressMode === "auto") {
      if (childGoals.length > 0 || directTasks.length > 0) {
        const childrenSatisfied = requiredChildren.length === 0 || allRequiredChildrenComplete;
        const tasksSatisfied = directTasks.length === 0 || allDirectTasksComplete;
        if (childrenSatisfied && tasksSatisfied && (requiredChildren.length > 0 || directTasks.length > 0)) {
          nextStatus = "completed";
        } else if (goal.status === "completed" && (!childrenSatisfied || !tasksSatisfied)) {
          nextStatus = goal.isBlocked ? "blocked" : "in_progress";
        } else if (goal.status === "not_started" && effectiveProgress > 0 && !goal.isBlocked) {
          nextStatus = "in_progress";
        }
      }
    }

    computedMap.set(goal.id, { progress: effectiveProgress, nextStatus });
    visiting.delete(goal.id);
    return effectiveProgress;
  }

  for (const g of allGoals) {
    computeGoal(g);
  }

  // Persist only changed goal rows
  for (const g of allGoals) {
    const res = computedMap.get(g.id);
    if (!res) continue;
    if (res.progress !== g.computedProgress || res.nextStatus !== g.status) {
      await db
        .update(schema.goals)
        .set({
          computedProgress: res.progress,
          status: res.nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(schema.goals.id, g.id));
    }
  }

  // Compute project-level overall completion percentage
  const rootGoals = childrenMap.get(null) ?? [];
  let projectProgress = 0;

  if (rootGoals.length > 0) {
    projectProgress = Math.round(
      rootGoals.reduce((sum, g) => sum + (computedMap.get(g.id)?.progress ?? g.computedProgress), 0) /
        rootGoals.length
    );
  } else if (allTasks.length > 0) {
    projectProgress = Math.round(
      allTasks.reduce((sum, t) => sum + (TASK_PROGRESS_WEIGHT[t.status] ?? 0), 0) /
        allTasks.length
    );
  }

  if (project.computedProgress !== projectProgress) {
    await db
      .update(schema.projects)
      .set({
        computedProgress: projectProgress,
        updatedAt: new Date(),
      })
      .where(eq(schema.projects.id, projectId));
  }

  return projectProgress;
}
