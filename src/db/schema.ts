import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  real,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type Role = "owner" | "admin" | "project_manager" | "member" | "viewer";
export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "archived";
export type Priority = "low" | "medium" | "high" | "urgent";
export type GoalStatus = "not_started" | "in_progress" | "at_risk" | "blocked" | "completed";
export type TaskStatus = "backlog" | "todo" | "in_progress" | "in_review" | "completed";
export type DependencyType =
  | "finish_to_start"
  | "start_to_start"
  | "finish_to_finish"
  | "start_to_finish";
export type GoalRelationType = DependencyType | "contributes_to" | "relates_to";
export type CanvasNodeType =
  | "goal"
  | "task"
  | "note"
  | "decision"
  | "document"
  | "milestone"
  | "diagram"
  | "resource";
export type SemanticEdgeType =
  | "depends_on"
  | "contributes_to"
  | "marks_completion"
  | "resource_for"
  | "blocks"
  | "relates_to"
  | "flow";

// ── Users & Auth ─────────────────────────────────────────────────────────────

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    avatarColor: text("avatar_color").notNull().default("#4f46e5"),
    avatarUrl: text("avatar_url"),
    jobTitle: text("job_title").notNull().default("Member"),
    weeklyCapacityHours: real("weekly_capacity_hours").notNull().default(40),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)]
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_idx").on(t.tokenHash),
    index("sessions_user_id_idx").on(t.userId),
  ]
);

// ── Workspaces & Membership ──────────────────────────────────────────────────

export const workspaces = pgTable(
  "workspaces",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").default(""),
    isPersonal: boolean("is_personal").notNull().default(false),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("workspaces_slug_idx").on(t.slug)]
);

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<Role>().notNull().default("member"),
    weeklyCapacityHours: real("weekly_capacity_hours").notNull().default(40),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("workspace_members_ws_user_idx").on(t.workspaceId, t.userId),
    index("workspace_members_user_idx").on(t.userId),
  ]
);

export const invitations = pgTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").$type<Role>().notNull().default("member"),
    token: text("token").notNull(),
    invitedById: text("invited_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status")
      .$type<"pending" | "accepted" | "revoked" | "expired">()
      .notNull()
      .default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("invitations_token_idx").on(t.token),
    index("invitations_workspace_idx").on(t.workspaceId),
    index("invitations_email_idx").on(t.email),
  ]
);

// ── Projects ─────────────────────────────────────────────────────────────────

export const projects = pgTable(
  "projects",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    icon: text("icon").notNull().default("layers"),
    coverColor: text("cover_color").notNull().default("#4f46e5"),
    coverImage: text("cover_image"),
    status: text("status").$type<ProjectStatus>().notNull().default("active"),
    priority: text("priority").$type<Priority>().notNull().default("medium"),
    visibility: text("visibility")
      .$type<"workspace" | "private">()
      .notNull()
      .default("workspace"),
    category: text("category").notNull().default("Product"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    startDate: timestamp("start_date", { withTimezone: true }),
    targetDate: timestamp("target_date", { withTimezone: true }),
    completionRule: text("completion_rule")
      .$type<"all_required_children" | "weighted_average" | "manual">()
      .notNull()
      .default("all_required_children"),
    computedProgress: integer("computed_progress").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("projects_workspace_idx").on(t.workspaceId),
    index("projects_owner_idx").on(t.ownerId),
    index("projects_status_idx").on(t.status),
  ]
);

export const projectMembers = pgTable(
  "project_members",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<Role>().notNull().default("member"),
    addedAt: timestamp("added_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("project_members_proj_user_idx").on(t.projectId, t.userId),
    index("project_members_user_idx").on(t.userId),
  ]
);

// ── Nested Goals & Goal Relationships ────────────────────────────────────────

export const goals = pgTable(
  "goals",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    parentGoalId: text("parent_goal_id"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").$type<GoalStatus>().notNull().default("not_started"),
    priority: text("priority").$type<Priority>().notNull().default("medium"),
    ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
    collaboratorIds: jsonb("collaborator_ids").$type<string[]>().notNull().default([]),
    startDate: timestamp("start_date", { withTimezone: true }),
    dueDate: timestamp("due_date", { withTimezone: true }),
    completionCriteria: text("completion_criteria").notNull().default(""),
    required: boolean("required").notNull().default(true),
    progressMode: text("progress_mode").$type<"auto" | "manual">().notNull().default("auto"),
    manualProgress: integer("manual_progress"),
    computedProgress: integer("computed_progress").notNull().default(0),
    isBlocked: boolean("is_blocked").notNull().default(false),
    blockedReason: text("blocked_reason"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("goals_project_idx").on(t.projectId),
    index("goals_parent_idx").on(t.parentGoalId),
    index("goals_owner_idx").on(t.ownerId),
    index("goals_due_idx").on(t.dueDate),
  ]
);

export const goalRelationships = pgTable(
  "goal_relationships",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sourceGoalId: text("source_goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    targetGoalId: text("target_goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    type: text("type").$type<GoalRelationType>().notNull().default("finish_to_start"),
    mandatory: boolean("mandatory").notNull().default(true),
    label: text("label").default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("goal_rel_unique_idx").on(t.sourceGoalId, t.targetGoalId, t.type),
    index("goal_rel_project_idx").on(t.projectId),
  ]
);

// ── Tasks, Checklists & Task Dependencies ────────────────────────────────────

export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    goalId: text("goal_id").references(() => goals.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").$type<TaskStatus>().notNull().default("todo"),
    priority: text("priority").$type<Priority>().notNull().default("medium"),
    assigneeId: text("assignee_id").references(() => users.id, { onDelete: "set null" }),
    collaboratorIds: jsonb("collaborator_ids").$type<string[]>().notNull().default([]),
    startDate: timestamp("start_date", { withTimezone: true }),
    dueDate: timestamp("due_date", { withTimezone: true }),
    estimatedHours: real("estimated_hours"),
    isBlocked: boolean("is_blocked").notNull().default(false),
    blockedReason: text("blocked_reason"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    sortOrder: integer("sort_order").notNull().default(0),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("tasks_project_idx").on(t.projectId),
    index("tasks_goal_idx").on(t.goalId),
    index("tasks_assignee_idx").on(t.assigneeId),
    index("tasks_status_idx").on(t.status),
    index("tasks_due_idx").on(t.dueDate),
  ]
);

export const taskChecklists = pgTable(
  "task_checklists",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    completed: boolean("completed").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("task_checklists_task_idx").on(t.taskId)]
);

export const taskDependencies = pgTable(
  "task_dependencies",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    predecessorTaskId: text("predecessor_task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    successorTaskId: text("successor_task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    type: text("type").$type<DependencyType>().notNull().default("finish_to_start"),
    mandatory: boolean("mandatory").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("task_dep_unique_idx").on(t.predecessorTaskId, t.successorTaskId, t.type),
    index("task_dep_project_idx").on(t.projectId),
  ]
);

// ── Milestones ───────────────────────────────────────────────────────────────

export const milestones = pgTable(
  "milestones",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    targetDate: timestamp("target_date", { withTimezone: true }),
    status: text("status")
      .$type<"upcoming" | "in_progress" | "completed" | "missed">()
      .notNull()
      .default("upcoming"),
    completionCriteria: text("completion_criteria").notNull().default(""),
    ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
    associatedGoalIds: jsonb("associated_goal_ids").$type<string[]>().notNull().default([]),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("milestones_project_idx").on(t.projectId)]
);

// ── Multi-Board Visual Canvas & Snapshots ────────────────────────────────────

export const canvasBoards = pgTable(
  "canvas_boards",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    icon: text("icon").notNull().default("layout-grid"),
    isDefault: boolean("is_default").notNull().default(false),
    viewportX: real("viewport_x").notNull().default(0),
    viewportY: real("viewport_y").notNull().default(0),
    viewportZoom: real("viewport_zoom").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("canvas_boards_project_idx").on(t.projectId)]
);

export const canvasFrames = pgTable(
  "canvas_frames",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => canvasBoards.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Section"),
    color: text("color").notNull().default("#6366f1"),
    x: real("x").notNull().default(0),
    y: real("y").notNull().default(0),
    width: real("width").notNull().default(560),
    height: real("height").notNull().default(380),
    collapsed: boolean("collapsed").notNull().default(false),
    zIndex: integer("z_index").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("canvas_frames_board_idx").on(t.boardId)]
);

export const canvasNodes = pgTable(
  "canvas_nodes",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => canvasBoards.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    frameId: text("frame_id").references(() => canvasFrames.id, { onDelete: "set null" }),
    nodeType: text("node_type").$type<CanvasNodeType>().notNull(),
    entityType: text("entity_type").$type<"goal" | "task" | "milestone" | "document">(),
    entityId: text("entity_id"),
    x: real("x").notNull().default(100),
    y: real("y").notNull().default(100),
    width: real("width").notNull().default(280),
    height: real("height").notNull().default(148),
    zIndex: integer("z_index").notNull().default(10),
    style: jsonb("style").$type<Record<string, unknown>>().notNull().default({}),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("canvas_nodes_board_idx").on(t.boardId),
    index("canvas_nodes_project_idx").on(t.projectId),
    index("canvas_nodes_entity_idx").on(t.entityType, t.entityId),
  ]
);

export const canvasEdges = pgTable(
  "canvas_edges",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => canvasBoards.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sourceNodeId: text("source_node_id")
      .notNull()
      .references(() => canvasNodes.id, { onDelete: "cascade" }),
    targetNodeId: text("target_node_id")
      .notNull()
      .references(() => canvasNodes.id, { onDelete: "cascade" }),
    sourceHandle: text("source_handle"),
    targetHandle: text("target_handle"),
    edgeType: text("edge_type")
      .$type<"straight" | "bezier" | "smoothstep">()
      .notNull()
      .default("smoothstep"),
    lineStyle: text("line_style")
      .$type<"solid" | "dashed" | "dotted">()
      .notNull()
      .default("solid"),
    arrowEnd: boolean("arrow_end").notNull().default(true),
    arrowStart: boolean("arrow_start").notNull().default(false),
    color: text("color").notNull().default("#64748b"),
    label: text("label").default(""),
    semanticType: text("semantic_type")
      .$type<SemanticEdgeType>()
      .notNull()
      .default("depends_on"),
    dependencyType: text("dependency_type").$type<DependencyType>(),
    mandatory: boolean("mandatory").notNull().default(true),
    linkedRelId: text("linked_rel_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("canvas_edges_board_idx").on(t.boardId),
    index("canvas_edges_source_idx").on(t.sourceNodeId),
    index("canvas_edges_target_idx").on(t.targetNodeId),
  ]
);

export interface SnapshotPayload {
  boardMeta: {
    name: string;
    description: string;
    viewportX: number;
    viewportY: number;
    viewportZoom: number;
  };
  frames: Array<Record<string, unknown>>;
  nodes: Array<Record<string, unknown>>;
  edges: Array<Record<string, unknown>>;
}

export const canvasSnapshots = pgTable(
  "canvas_snapshots",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => canvasBoards.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    isAuto: boolean("is_auto").notNull().default(false),
    versionNumber: integer("version_number").notNull().default(1),
    payload: jsonb("payload").$type<SnapshotPayload>().notNull(),
    nodeCount: integer("node_count").notNull().default(0),
    edgeCount: integer("edge_count").notNull().default(0),
    frameCount: integer("frame_count").notNull().default(0),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("canvas_snapshots_board_idx").on(t.boardId),
    index("canvas_snapshots_created_idx").on(t.createdAt),
  ]
);

// ── Documents & Attachments ──────────────────────────────────────────────────

export const documents = pgTable(
  "documents",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    parentDocumentId: text("parent_document_id"),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    content: text("content").notNull().default(""),
    icon: text("icon").notNull().default("file-text"),
    status: text("status")
      .$type<"draft" | "in_review" | "published">()
      .notNull()
      .default("draft"),
    fileUrl: text("file_url"),
    mimeType: text("mime_type"),
    fileSize: integer("file_size"),
    storageKey: text("storage_key"),
    category: text("category").$type<"file" | "link" | "spec">().notNull().default("file"),
    linkedEntityType: text("linked_entity_type"),
    linkedEntityId: text("linked_entity_id"),
    uploadedById: text("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    updatedById: text("updated_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("documents_project_idx").on(t.projectId)]
);

export const attachments = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    entityType: text("entity_type")
      .$type<"goal" | "task" | "milestone" | "document" | "comment">()
      .notNull(),
    entityId: text("entity_id").notNull(),
    fileName: text("file_name").notNull(),
    fileUrl: text("file_url").notNull(),
    mimeType: text("mime_type").notNull(),
    fileSize: integer("file_size").notNull(),
    storageKey: text("storage_key").notNull(),
    uploadedById: text("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("attachments_project_idx").on(t.projectId),
    index("attachments_entity_idx").on(t.entityType, t.entityId),
  ]
);

// ── Threaded Comments & Mentions ─────────────────────────────────────────────

export const commentThreads = pgTable(
  "comment_threads",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    entityType: text("entity_type")
      .$type<"goal" | "task" | "canvas_node" | "milestone" | "document">()
      .notNull(),
    entityId: text("entity_id").notNull(),
    resolved: boolean("resolved").notNull().default(false),
    resolvedById: text("resolved_by_id").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("comment_threads_project_idx").on(t.projectId),
    index("comment_threads_entity_idx").on(t.entityType, t.entityId),
  ]
);

export const comments = pgTable(
  "comments",
  {
    id: text("id").primaryKey(),
    threadId: text("thread_id")
      .notNull()
      .references(() => commentThreads.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentCommentId: text("parent_comment_id"),
    content: text("content").notNull(),
    mentionedUserIds: jsonb("mentioned_user_ids").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("comments_thread_idx").on(t.threadId),
    index("comments_project_idx").on(t.projectId),
  ]
);

// ── Notifications & Activity Logs ────────────────────────────────────────────

export const notifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    linkUrl: text("link_url"),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    read: boolean("read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("notifications_user_read_idx").on(t.userId, t.read),
    index("notifications_created_idx").on(t.createdAt),
  ]
);

export const notificationPreferences = pgTable("notification_preferences", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  emailInvites: boolean("email_invites").notNull().default(true),
  inAppAssignments: boolean("in_app_assignments").notNull().default(true),
  inAppMentions: boolean("in_app_mentions").notNull().default(true),
  inAppGoalUpdates: boolean("in_app_goal_updates").notNull().default(true),
  inAppDeadlines: boolean("in_app_deadlines").notNull().default(true),
  inAppComments: boolean("in_app_comments").notNull().default(true),
  inAppMilestones: boolean("in_app_milestones").notNull().default(true),
  inAppUnblocked: boolean("in_app_unblocked").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    entityTitle: text("entity_title"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("activity_workspace_idx").on(t.workspaceId),
    index("activity_project_created_idx").on(t.projectId, t.createdAt),
  ]
);
