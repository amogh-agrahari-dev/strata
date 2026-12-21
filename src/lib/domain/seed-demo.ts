import { nanoid } from "nanoid";
import { addDays } from "date-fns";
import { getDb, schema } from "@/db";
import { recalculateProjectProgress } from "./progress";
import { recomputeGoalDependencies, recomputeTaskDependencies } from "./dependencies";
import { captureBoardSnapshot } from "./snapshots";
import { logActivity } from "./activity";
import { hashPassword } from "@/lib/auth/password";
import { eq } from "drizzle-orm";

/**
 * Seeds a realistic, deeply interconnected sample project inside an existing workspace
 * so new users can immediately experience multi-board canvas, 3-level nested goals,
 * typed dependencies, workload utilization, milestones, and snapshots — all stored in Postgres.
 */
export async function seedSampleProject(workspaceId: string, ownerUserId: string) {
  const db = await getDb();
  const now = new Date();

  // Ensure a couple of realistic teammate accounts exist in the workspace for workload/collaboration demos
  const teammateDefs = [
    {
      email: "maya.chen@strata.demo",
      name: "Maya Chen",
      jobTitle: "Staff Frontend Engineer",
      avatarColor: "#0891b2",
      capacity: 40,
      role: "project_manager" as const,
    },
    {
      email: "david.okafor@strata.demo",
      name: "David Okafor",
      jobTitle: "Backend Architect",
      avatarColor: "#059669",
      capacity: 36,
      role: "member" as const,
    },
    {
      email: "elena.rostova@strata.demo",
      name: "Elena Rostova",
      jobTitle: "Product Designer",
      avatarColor: "#7c3aed",
      capacity: 32,
      role: "member" as const,
    },
  ];

  const teammateIds: string[] = [];
  for (const tm of teammateDefs) {
    const [existing] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, tm.email))
      .limit(1);

    let uid = existing?.id;
    if (!uid) {
      uid = `usr_${nanoid(12)}`;
      const pw = await hashPassword("StrataDemo123!");
      await db.insert(schema.users).values({
        id: uid,
        name: tm.name,
        email: tm.email,
        passwordHash: pw,
        avatarColor: tm.avatarColor,
        jobTitle: tm.jobTitle,
        weeklyCapacityHours: tm.capacity,
      });
    }
    teammateIds.push(uid);

    const [memberRow] = await db
      .select()
      .from(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.userId, uid))
      .limit(1);

    const existingInWs = await db
      .select({ id: schema.workspaceMembers.id, workspaceId: schema.workspaceMembers.workspaceId })
      .from(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.userId, uid));

    if (!existingInWs.some((r) => r.workspaceId === workspaceId)) {
      await db.insert(schema.workspaceMembers).values({
        id: `wm_${nanoid(12)}`,
        workspaceId,
        userId: uid,
        role: memberRow ? tm.role : tm.role,
        weeklyCapacityHours: tm.capacity,
      });
    }
  }

  const [mayaId, davidId, elenaId] = teammateIds;
  const projectId = `prj_${nanoid(12)}`;

  await db.insert(schema.projects).values({
    id: projectId,
    workspaceId,
    name: "E-Commerce Platform v2",
    description:
      "End-to-end redesign and architecture of our storefront, checkout engine, auth pipeline, and cloud deployment.",
    icon: "rocket",
    coverColor: "#4f46e5",
    status: "active",
    priority: "high",
    visibility: "workspace",
    category: "Engineering",
    tags: ["Platform", "Q1 Launch", "Architecture"],
    ownerId: ownerUserId,
    startDate: addDays(now, -14),
    targetDate: addDays(now, 45),
    completionRule: "all_required_children",
    computedProgress: 0,
  });

  // Add project members
  for (const [uid, role] of [
    [ownerUserId, "owner"],
    [mayaId, "project_manager"],
    [davidId, "member"],
    [elenaId, "member"],
  ] as const) {
    await db.insert(schema.projectMembers).values({
      id: `pm_${nanoid(12)}`,
      projectId,
      userId: uid,
      role,
    });
  }

  // Deeply nested goals (3 levels)
  const gFrontend = `gol_${nanoid(10)}`;
  const gDesignSys = `gol_${nanoid(10)}`;
  const gProductPages = `gol_${nanoid(10)}`;
  const gBackend = `gol_${nanoid(10)}`;
  const gAuth = `gol_${nanoid(10)}`;
  const gDatabase = `gol_${nanoid(10)}`;
  const gDeployment = `gol_${nanoid(10)}`;
  const gCicd = `gol_${nanoid(10)}`;

  await db.insert(schema.goals).values([
    {
      id: gFrontend,
      projectId,
      parentGoalId: null,
      title: "Frontend Development",
      description: "Accessible, responsive storefront experience with sub-second navigation.",
      status: "in_progress",
      priority: "high",
      ownerId: mayaId,
      collaboratorIds: [elenaId],
      startDate: addDays(now, -10),
      dueDate: addDays(now, 21),
      completionCriteria: "All design tokens and storefront pages pass QA and Lighthouse ≥ 90.",
      sortOrder: 0,
      createdById: ownerUserId,
    },
    {
      id: gDesignSys,
      projectId,
      parentGoalId: gFrontend,
      title: "Design System",
      description: "Color tokens, type scale, and core reusable UI primitives.",
      status: "completed",
      priority: "high",
      ownerId: elenaId,
      startDate: addDays(now, -12),
      dueDate: addDays(now, 2),
      sortOrder: 0,
      createdById: ownerUserId,
    },
    {
      id: gProductPages,
      projectId,
      parentGoalId: gFrontend,
      title: "Product Pages",
      description: "Product catalog grid, filtering, and rich detail view.",
      status: "in_progress",
      priority: "high",
      ownerId: mayaId,
      startDate: addDays(now, -2),
      dueDate: addDays(now, 18),
      sortOrder: 1,
      createdById: ownerUserId,
    },
    {
      id: gBackend,
      projectId,
      parentGoalId: null,
      title: "Backend & Data Platform",
      description: "Secure authentication, relational commerce schema, and REST/SSE APIs.",
      status: "in_progress",
      priority: "urgent",
      ownerId: davidId,
      collaboratorIds: [ownerUserId],
      startDate: addDays(now, -14),
      dueDate: addDays(now, 24),
      sortOrder: 1,
      createdById: ownerUserId,
    },
    {
      id: gAuth,
      projectId,
      parentGoalId: gBackend,
      title: "Authentication & RBAC",
      description: "Session tokens, registration, role permissions, and team invitations.",
      status: "in_progress",
      priority: "urgent",
      ownerId: davidId,
      startDate: addDays(now, -8),
      dueDate: addDays(now, 10),
      sortOrder: 0,
      createdById: ownerUserId,
    },
    {
      id: gDatabase,
      projectId,
      parentGoalId: gBackend,
      title: "Database Architecture",
      description: "Normalized PostgreSQL schema with transactional order integrity.",
      status: "completed",
      priority: "high",
      ownerId: davidId,
      startDate: addDays(now, -14),
      dueDate: addDays(now, -1),
      sortOrder: 1,
      createdById: ownerUserId,
    },
    {
      id: gDeployment,
      projectId,
      parentGoalId: null,
      title: "Production Deployment",
      description: "Cloud provisioning, automated CI/CD, observability, and zero-downtime rollout.",
      status: "not_started",
      priority: "high",
      ownerId: ownerUserId,
      startDate: addDays(now, 15),
      dueDate: addDays(now, 42),
      sortOrder: 2,
      createdById: ownerUserId,
    },
    {
      id: gCicd,
      projectId,
      parentGoalId: gDeployment,
      title: "CI/CD Pipeline",
      description: "Automated lint, typecheck, integration suite, and preview deployments.",
      status: "not_started",
      priority: "medium",
      ownerId: ownerUserId,
      startDate: addDays(now, 18),
      dueDate: addDays(now, 35),
      sortOrder: 0,
      createdById: ownerUserId,
    },
  ]);

  // Goal dependency relationship: Production Deployment depends on Backend (FS) & Frontend (FS)
  const rel1 = `gr_${nanoid(10)}`;
  const rel2 = `gr_${nanoid(10)}`;
  await db.insert(schema.goalRelationships).values([
    {
      id: rel1,
      projectId,
      sourceGoalId: gBackend,
      targetGoalId: gDeployment,
      type: "finish_to_start",
      mandatory: true,
      label: "API Ready",
    },
    {
      id: rel2,
      projectId,
      sourceGoalId: gFrontend,
      targetGoalId: gDeployment,
      type: "finish_to_start",
      mandatory: true,
      label: "UI Freeze",
    },
  ]);

  // Tasks with realistic effort hours (and 1 unestimated to show distinction!)
  const tPalette = `tsk_${nanoid(10)}`;
  const tType = `tsk_${nanoid(10)}`;
  const tComponents = `tsk_${nanoid(10)}`;
  const tPlp = `tsk_${nanoid(10)}`;
  const tPdp = `tsk_${nanoid(10)}`;
  const tSchema = `tsk_${nanoid(10)}`;
  const tMigrations = `tsk_${nanoid(10)}`;
  const tReg = `tsk_${nanoid(10)}`;
  const tLogin = `tsk_${nanoid(10)}`;
  const tDeploy = `tsk_${nanoid(10)}`;

  await db.insert(schema.tasks).values([
    {
      id: tPalette,
      projectId,
      goalId: gDesignSys,
      title: "Create color palette & theme tokens",
      description: "Define light & dark CSS custom properties with WCAG AA contrast.",
      status: "completed",
      priority: "medium",
      assigneeId: elenaId,
      startDate: addDays(now, -12),
      dueDate: addDays(now, -7),
      estimatedHours: 6,
      createdById: ownerUserId,
    },
    {
      id: tType,
      projectId,
      goalId: gDesignSys,
      title: "Build typography scale",
      description: "Geist sans & mono hierarchy with tabular numerals for metrics.",
      status: "completed",
      priority: "medium",
      assigneeId: elenaId,
      startDate: addDays(now, -10),
      dueDate: addDays(now, -4),
      estimatedHours: 4,
      createdById: ownerUserId,
    },
    {
      id: tComponents,
      projectId,
      goalId: gDesignSys,
      title: "Create reusable component kit",
      description: "Buttons, dialogs, popovers, data tables, and status badges.",
      status: "completed",
      priority: "high",
      assigneeId: mayaId,
      startDate: addDays(now, -8),
      dueDate: addDays(now, -1),
      estimatedHours: 14,
      createdById: ownerUserId,
    },
    {
      id: tPlp,
      projectId,
      goalId: gProductPages,
      title: "Product listing page with facets",
      description: "High-speed grid with category filters, sorting, and skeleton states.",
      status: "in_progress",
      priority: "high",
      assigneeId: mayaId,
      startDate: addDays(now, -1),
      dueDate: addDays(now, 8),
      estimatedHours: 18,
      createdById: ownerUserId,
    },
    {
      id: tPdp,
      projectId,
      goalId: gProductPages,
      title: "Product details page & variant selector",
      description: "Gallery, live stock indicator, reviews, and add-to-cart flow.",
      status: "todo",
      priority: "high",
      assigneeId: mayaId,
      startDate: addDays(now, 6),
      dueDate: addDays(now, 16),
      estimatedHours: 16,
      createdById: ownerUserId,
    },
    {
      id: tSchema,
      projectId,
      goalId: gDatabase,
      title: "Design relational commerce schema",
      description: "Products, SKUs, carts, orders, inventory locks, and audit events.",
      status: "completed",
      priority: "urgent",
      assigneeId: davidId,
      startDate: addDays(now, -14),
      dueDate: addDays(now, -8),
      estimatedHours: 10,
      createdById: ownerUserId,
    },
    {
      id: tMigrations,
      projectId,
      goalId: gDatabase,
      title: "Implement idempotent Drizzle migrations",
      description: "Indexes on SKU, order status, and foreign keys for cascade safety.",
      status: "completed",
      priority: "high",
      assigneeId: davidId,
      startDate: addDays(now, -8),
      dueDate: addDays(now, -3),
      estimatedHours: 8,
      createdById: ownerUserId,
    },
    {
      id: tReg,
      projectId,
      goalId: gAuth,
      title: "User registration & email verification",
      description: "scrypt password hashing, duplicate detection, and workspace bootstrap.",
      status: "in_review",
      priority: "urgent",
      assigneeId: davidId,
      startDate: addDays(now, -4),
      dueDate: addDays(now, 3),
      estimatedHours: 12,
      createdById: ownerUserId,
    },
    {
      id: tLogin,
      projectId,
      goalId: gAuth,
      title: "Session rotation & RBAC middleware",
      description: "HttpOnly cookies, session revocation, and workspace role guards.",
      status: "todo",
      priority: "high",
      assigneeId: davidId,
      startDate: addDays(now, 2),
      dueDate: addDays(now, 9),
      estimatedHours: 14,
      createdById: ownerUserId,
    },
    {
      id: tDeploy,
      projectId,
      goalId: gCicd,
      title: "Configure staging & production workflows",
      description: "Preview URLs per PR, automated smoke checks, and rollback script.",
      status: "backlog",
      priority: "medium",
      assigneeId: ownerUserId,
      startDate: addDays(now, 20),
      dueDate: addDays(now, 34),
      estimatedHours: null, // Intentionally unestimated
      createdById: ownerUserId,
    },
  ]);

  // Task checklist sample
  await db.insert(schema.taskChecklists).values([
    { id: `chk_${nanoid(10)}`, taskId: tPlp, title: "Responsive 2/3/4 column grid", completed: true, sortOrder: 0 },
    { id: `chk_${nanoid(10)}`, taskId: tPlp, title: "Price range & tag filter drawer", completed: true, sortOrder: 1 },
    { id: `chk_${nanoid(10)}`, taskId: tPlp, title: "Empty state & pagination controls", completed: false, sortOrder: 2 },
  ]);

  // Task dependencies: tLogin waits on tReg (FS), tPdp waits on tPlp (FS)
  await db.insert(schema.taskDependencies).values([
    {
      id: `td_${nanoid(10)}`,
      projectId,
      predecessorTaskId: tReg,
      successorTaskId: tLogin,
      type: "finish_to_start",
      mandatory: true,
    },
    {
      id: `td_${nanoid(10)}`,
      projectId,
      predecessorTaskId: tPlp,
      successorTaskId: tPdp,
      type: "finish_to_start",
      mandatory: true,
    },
  ]);

  // Milestones
  const mBeta = `ms_${nanoid(10)}`;
  const mLaunch = `ms_${nanoid(10)}`;
  await db.insert(schema.milestones).values([
    {
      id: mBeta,
      projectId,
      title: "Internal Alpha Freeze",
      description: "All core storefront flows and authentication working in staging.",
      targetDate: addDays(now, 14),
      status: "in_progress",
      completionCriteria: "Zero P0 bugs, full checkout happy path tested.",
      ownerId: mayaId,
      associatedGoalIds: [gFrontend, gBackend],
    },
    {
      id: mLaunch,
      projectId,
      title: "Public Launch v2.0",
      description: "Cutover DNS to production stack with monitoring enabled.",
      targetDate: addDays(now, 45),
      status: "upcoming",
      completionCriteria: "99.9% uptime during canary and sign-off from stakeholders.",
      ownerId: ownerUserId,
      associatedGoalIds: [gDeployment],
    },
  ]);

  // Sample Document record
  const docSpec = `doc_${nanoid(10)}`;
  await db.insert(schema.documents).values({
    id: docSpec,
    projectId,
    name: "API & Auth Security Spec v2.md",
    description: "Defines session cookie lifetimes, RBAC matrix, and rate-limiting strategy.",
    category: "spec",
    linkedEntityType: "goal",
    linkedEntityId: gAuth,
    uploadedById: davidId,
  });

  // Multiple Canvas Boards per Project!
  const bRoadmap = `brd_${nanoid(10)}`;
  const bArch = `brd_${nanoid(10)}`;
  await db.insert(schema.canvasBoards).values([
    {
      id: bRoadmap,
      projectId,
      name: "Overall Project Roadmap",
      description: "End-to-end visual hierarchy of goals, key tasks, decisions, and launch milestones.",
      icon: "map",
      isDefault: true,
      viewportX: 80,
      viewportY: 40,
      viewportZoom: 0.78,
      sortOrder: 0,
      version: 1,
      createdById: ownerUserId,
    },
    {
      id: bArch,
      projectId,
      name: "System Architecture",
      description: "Frontend, API gateway, database, and CI/CD architecture diagram.",
      icon: "network",
      isDefault: false,
      viewportX: 100,
      viewportY: 60,
      viewportZoom: 0.85,
      sortOrder: 1,
      version: 1,
      createdById: ownerUserId,
    },
  ]);

  // Board 1: Frames + Real entity-linked nodes!
  const fFrontend = `frm_${nanoid(10)}`;
  const fBackend = `frm_${nanoid(10)}`;
  const fLaunch = `frm_${nanoid(10)}`;
  await db.insert(schema.canvasFrames).values([
    {
      id: fFrontend,
      boardId: bRoadmap,
      projectId,
      title: "Frontend Track",
      color: "#6366f1",
      x: 40,
      y: 40,
      width: 410,
      height: 520,
      collapsed: false,
      zIndex: 0,
    },
    {
      id: fBackend,
      boardId: bRoadmap,
      projectId,
      title: "Backend & Security",
      color: "#0ea5e9",
      x: 500,
      y: 40,
      width: 410,
      height: 520,
      collapsed: false,
      zIndex: 0,
    },
    {
      id: fLaunch,
      boardId: bRoadmap,
      projectId,
      title: "Release & Milestones",
      color: "#10b981",
      x: 960,
      y: 40,
      width: 390,
      height: 520,
      collapsed: false,
      zIndex: 0,
    },
  ]);

  const nGoalFe = `nod_${nanoid(10)}`;
  const nTaskPlp = `nod_${nanoid(10)}`;
  const nGoalBe = `nod_${nanoid(10)}`;
  const nTaskReg = `nod_${nanoid(10)}`;
  const nGoalDep = `nod_${nanoid(10)}`;
  const nMilestone = `nod_${nanoid(10)}`;
  const nDecision = `nod_${nanoid(10)}`;
  const nNote = `nod_${nanoid(10)}`;

  await db.insert(schema.canvasNodes).values([
    {
      id: nGoalFe,
      boardId: bRoadmap,
      projectId,
      frameId: fFrontend,
      nodeType: "goal",
      entityType: "goal",
      entityId: gFrontend,
      x: 70,
      y: 100,
      width: 320,
      height: 150,
      zIndex: 10,
      data: {},
      createdById: ownerUserId,
    },
    {
      id: nTaskPlp,
      boardId: bRoadmap,
      projectId,
      frameId: fFrontend,
      nodeType: "task",
      entityType: "task",
      entityId: tPlp,
      x: 70,
      y: 290,
      width: 320,
      height: 120,
      zIndex: 10,
      data: {},
      createdById: ownerUserId,
    },
    {
      id: nNote,
      boardId: bRoadmap,
      projectId,
      frameId: fFrontend,
      nodeType: "note",
      entityType: null,
      entityId: null,
      x: 70,
      y: 440,
      width: 320,
      height: 95,
      zIndex: 10,
      data: {
        title: "Design Sync Notes",
        content: "- Keep mobile drawer touch targets >= 44px\n- Audit dark mode contrast before Alpha",
        color: "#fef3c7",
      },
      createdById: elenaId,
    },
    {
      id: nGoalBe,
      boardId: bRoadmap,
      projectId,
      frameId: fBackend,
      nodeType: "goal",
      entityType: "goal",
      entityId: gBackend,
      x: 530,
      y: 100,
      width: 320,
      height: 150,
      zIndex: 10,
      data: {},
      createdById: ownerUserId,
    },
    {
      id: nTaskReg,
      boardId: bRoadmap,
      projectId,
      frameId: fBackend,
      nodeType: "task",
      entityType: "task",
      entityId: tReg,
      x: 530,
      y: 290,
      width: 320,
      height: 120,
      zIndex: 10,
      data: {},
      createdById: ownerUserId,
    },
    {
      id: nDecision,
      boardId: bRoadmap,
      projectId,
      frameId: fBackend,
      nodeType: "decision",
      entityType: null,
      entityId: null,
      x: 530,
      y: 435,
      width: 320,
      height: 110,
      zIndex: 10,
      data: {
        title: "Session Strategy",
        context: "Need revocable server-side sessions for RBAC changes.",
        options: ["Stateless JWT", "Opaque DB Session Cookies"],
        finalDecision: "Opaque DB Session Cookies",
        ownerName: "David Okafor",
      },
      createdById: davidId,
    },
    {
      id: nGoalDep,
      boardId: bRoadmap,
      projectId,
      frameId: fLaunch,
      nodeType: "goal",
      entityType: "goal",
      entityId: gDeployment,
      x: 990,
      y: 120,
      width: 320,
      height: 150,
      zIndex: 10,
      data: {},
      createdById: ownerUserId,
    },
    {
      id: nMilestone,
      boardId: bRoadmap,
      projectId,
      frameId: fLaunch,
      nodeType: "milestone",
      entityType: "milestone",
      entityId: mLaunch,
      x: 990,
      y: 330,
      width: 320,
      height: 130,
      zIndex: 10,
      data: {},
      createdById: ownerUserId,
    },
  ]);

  await db.insert(schema.canvasEdges).values([
    {
      id: `edg_${nanoid(10)}`,
      boardId: bRoadmap,
      projectId,
      sourceNodeId: nGoalFe,
      targetNodeId: nGoalDep,
      edgeType: "smoothstep",
      lineStyle: "solid",
      arrowEnd: true,
      color: "#6366f1",
      label: "UI Freeze (FS)",
      semanticType: "depends_on",
      dependencyType: "finish_to_start",
      mandatory: true,
      linkedRelId: rel2,
    },
    {
      id: `edg_${nanoid(10)}`,
      boardId: bRoadmap,
      projectId,
      sourceNodeId: nGoalBe,
      targetNodeId: nGoalDep,
      edgeType: "smoothstep",
      lineStyle: "solid",
      arrowEnd: true,
      color: "#0ea5e9",
      label: "API Ready (FS)",
      semanticType: "depends_on",
      dependencyType: "finish_to_start",
      mandatory: true,
      linkedRelId: rel1,
    },
    {
      id: `edg_${nanoid(10)}`,
      boardId: bRoadmap,
      projectId,
      sourceNodeId: nTaskPlp,
      targetNodeId: nGoalFe,
      edgeType: "bezier",
      lineStyle: "dashed",
      arrowEnd: true,
      color: "#64748b",
      label: "Contributes to",
      semanticType: "contributes_to",
      mandatory: false,
    },
    {
      id: `edg_${nanoid(10)}`,
      boardId: bRoadmap,
      projectId,
      sourceNodeId: nTaskReg,
      targetNodeId: nGoalBe,
      edgeType: "bezier",
      lineStyle: "dashed",
      arrowEnd: true,
      color: "#64748b",
      label: "Contributes to",
      semanticType: "contributes_to",
      mandatory: false,
    },
    {
      id: `edg_${nanoid(10)}`,
      boardId: bRoadmap,
      projectId,
      sourceNodeId: nGoalDep,
      targetNodeId: nMilestone,
      edgeType: "straight",
      lineStyle: "solid",
      arrowEnd: true,
      color: "#10b981",
      label: "Marks completion",
      semanticType: "marks_completion",
      mandatory: true,
    },
  ]);

  // Board 2: System Architecture diagram
  const nArchWeb = `nod_${nanoid(10)}`;
  const nArchApi = `nod_${nanoid(10)}`;
  const nArchDb = `nod_${nanoid(10)}`;
  const nArchRes = `nod_${nanoid(10)}`;
  const nArchGoal = `nod_${nanoid(10)}`;
  await db.insert(schema.canvasNodes).values([
    {
      id: nArchWeb,
      boardId: bArch,
      projectId,
      nodeType: "diagram",
      x: 100,
      y: 160,
      width: 220,
      height: 110,
      zIndex: 10,
      data: { title: "Next.js Storefront", shape: "rectangle", color: "#4f46e5", subtitle: "RSC + Client Canvas" },
      createdById: ownerUserId,
    },
    {
      id: nArchApi,
      boardId: bArch,
      projectId,
      nodeType: "diagram",
      x: 420,
      y: 160,
      width: 220,
      height: 110,
      zIndex: 10,
      data: { title: "Domain API Layer", shape: "diamond", color: "#0ea5e9", subtitle: "RBAC + SSE Hub" },
      createdById: ownerUserId,
    },
    {
      id: nArchDb,
      boardId: bArch,
      projectId,
      nodeType: "diagram",
      x: 740,
      y: 160,
      width: 220,
      height: 110,
      zIndex: 10,
      data: { title: "PostgreSQL (Neon)", shape: "circle", color: "#059669", subtitle: "Drizzle ORM" },
      createdById: ownerUserId,
    },
    {
      id: nArchRes,
      boardId: bArch,
      projectId,
      nodeType: "resource",
      x: 420,
      y: 350,
      width: 260,
      height: 105,
      zIndex: 10,
      data: {
        title: "Drizzle ORM Docs",
        url: "https://orm.drizzle.team/docs/overview",
        resourceType: "documentation",
      },
      createdById: davidId,
    },
    {
      id: nArchGoal,
      boardId: bArch,
      projectId,
      nodeType: "goal",
      entityType: "goal",
      entityId: gBackend, // Linked to the SAME backend goal across multiple boards!
      x: 740,
      y: 330,
      width: 280,
      height: 140,
      zIndex: 10,
      data: {},
      createdById: ownerUserId,
    },
  ]);
  await db.insert(schema.canvasEdges).values([
    {
      id: `edg_${nanoid(10)}`,
      boardId: bArch,
      projectId,
      sourceNodeId: nArchWeb,
      targetNodeId: nArchApi,
      edgeType: "smoothstep",
      lineStyle: "solid",
      arrowEnd: true,
      color: "#4f46e5",
      label: "HTTPS / SSE",
      semanticType: "flow",
      mandatory: false,
    },
    {
      id: `edg_${nanoid(10)}`,
      boardId: bArch,
      projectId,
      sourceNodeId: nArchApi,
      targetNodeId: nArchDb,
      edgeType: "smoothstep",
      lineStyle: "solid",
      arrowEnd: true,
      color: "#059669",
      label: "SQL Pool",
      semanticType: "flow",
      mandatory: false,
    },
    {
      id: `edg_${nanoid(10)}`,
      boardId: bArch,
      projectId,
      sourceNodeId: nArchRes,
      targetNodeId: nArchApi,
      edgeType: "bezier",
      lineStyle: "dotted",
      arrowEnd: true,
      color: "#64748b",
      label: "Reference",
      semanticType: "resource_for",
      mandatory: false,
    },
  ]);

  // Seed a sample threaded comment on the PLP task
  const thrId = `thr_${nanoid(10)}`;
  await db.insert(schema.commentThreads).values({
    id: thrId,
    projectId,
    entityType: "task",
    entityId: tPlp,
    resolved: false,
  });
  await db.insert(schema.comments).values([
    {
      id: `cmt_${nanoid(10)}`,
      threadId: thrId,
      projectId,
      authorId: elenaId,
      content: "Updated the facet drawer spacing in the design tokens. Ready for final responsive review @maya.",
      mentionedUserIds: [mayaId],
    },
  ]);

  // Compute progress & dependency blocking states
  await recomputeTaskDependencies(projectId, workspaceId, ownerUserId);
  await recomputeGoalDependencies(projectId, workspaceId, ownerUserId);
  await recalculateProjectProgress(projectId);

  // Capture initial named snapshot on Roadmap board
  await captureBoardSnapshot({
    boardId: bRoadmap,
    projectId,
    name: "Initial Architecture",
    description: "Baseline project roadmap with Frontend, Backend, and Release frames.",
    isAuto: false,
    createdById: ownerUserId,
  });

  await logActivity({
    workspaceId,
    projectId,
    actorId: ownerUserId,
    action: "created_project",
    entityType: "project",
    entityId: projectId,
    entityTitle: "E-Commerce Platform v2",
    metadata: { seeded: true },
  });

  return projectId;
}
