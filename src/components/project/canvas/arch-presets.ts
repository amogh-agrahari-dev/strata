import type { Edge, Node } from "@xyflow/react";
import { MarkerType } from "@xyflow/react";
import { nanoid } from "nanoid";

export type ArchKind =
  | "client"
  | "mobile"
  | "gateway"
  | "lb"
  | "service"
  | "worker"
  | "database"
  | "cache"
  | "queue"
  | "storage"
  | "auth"
  | "cloud"
  | "router";

export type DiagramShape =
  | "rectangle"
  | "circle"
  | "diamond"
  | "database"
  | "queue";

export interface ArchComponentPreset {
  kind: ArchKind;
  label: string;
  defaultTitle: string;
  subtitle: string;
  shape: DiagramShape;
  color: string;
  width: number;
  height: number;
  category: "Entry" | "Compute" | "Data" | "Infra";
}

export const ARCH_COMPONENTS: ArchComponentPreset[] = [
  {
    kind: "client",
    label: "Web Client",
    defaultTitle: "Web App",
    subtitle: "Browser / Next.js",
    shape: "rectangle",
    color: "#4f46e5",
    width: 196,
    height: 92,
    category: "Entry",
  },
  {
    kind: "mobile",
    label: "Mobile App",
    defaultTitle: "Mobile Client",
    subtitle: "iOS / Android",
    shape: "rectangle",
    color: "#6366f1",
    width: 186,
    height: 92,
    category: "Entry",
  },
  {
    kind: "gateway",
    label: "API Gateway",
    defaultTitle: "API Gateway",
    subtitle: "TLS · Rate Limit",
    shape: "rectangle",
    color: "#0ea5e9",
    width: 196,
    height: 92,
    category: "Entry",
  },
  {
    kind: "lb",
    label: "Load Balancer",
    defaultTitle: "Load Balancer",
    subtitle: "L7 Reverse Proxy",
    shape: "diamond",
    color: "#0284c7",
    width: 180,
    height: 112,
    category: "Entry",
  },
  {
    kind: "service",
    label: "API / Service",
    defaultTitle: "Core API Service",
    subtitle: "REST / gRPC :8080",
    shape: "rectangle",
    color: "#2563eb",
    width: 204,
    height: 96,
    category: "Compute",
  },
  {
    kind: "worker",
    label: "Worker / Job",
    defaultTitle: "Async Worker",
    subtitle: "Queue Consumer",
    shape: "rectangle",
    color: "#7c3aed",
    width: 196,
    height: 92,
    category: "Compute",
  },
  {
    kind: "router",
    label: "Router / Logic",
    defaultTitle: "Route / Check",
    subtitle: "Conditional",
    shape: "diamond",
    color: "#8b5cf6",
    width: 174,
    height: 110,
    category: "Compute",
  },
  {
    kind: "database",
    label: "SQL Database",
    defaultTitle: "PostgreSQL",
    subtitle: "Primary DB",
    shape: "database",
    color: "#059669",
    width: 186,
    height: 108,
    category: "Data",
  },
  {
    kind: "cache",
    label: "Cache / Redis",
    defaultTitle: "Redis Cache",
    subtitle: "In-Memory KV",
    shape: "circle",
    color: "#e11d48",
    width: 148,
    height: 104,
    category: "Data",
  },
  {
    kind: "queue",
    label: "Queue / Kafka",
    defaultTitle: "Message Queue",
    subtitle: "Pub/Sub Topics",
    shape: "queue",
    color: "#d97706",
    width: 204,
    height: 82,
    category: "Data",
  },
  {
    kind: "storage",
    label: "Object Storage",
    defaultTitle: "S3 / R2 Bucket",
    subtitle: "Files & Assets",
    shape: "database",
    color: "#0d9488",
    width: 184,
    height: 104,
    category: "Data",
  },
  {
    kind: "auth",
    label: "Auth / IAM",
    defaultTitle: "Auth Service",
    subtitle: "OAuth / Sessions",
    shape: "rectangle",
    color: "#9333ea",
    width: 190,
    height: 92,
    category: "Infra",
  },
  {
    kind: "cloud",
    label: "External API",
    defaultTitle: "3P API / LLM",
    subtitle: "Webhook / SaaS",
    shape: "rectangle",
    color: "#64748b",
    width: 190,
    height: 92,
    category: "Infra",
  },
];

export interface FlowPreset {
  id: string;
  label: string;
  color: string;
  lineStyle: "solid" | "dashed" | "dotted";
  edgeStyleType: "smoothstep" | "bezier" | "straight";
  arrowStart: boolean;
  arrowEnd: boolean;
  animated: boolean;
}

export const FLOW_PRESETS: FlowPreset[] = [
  {
    id: "https",
    label: "HTTPS / REST",
    color: "#4f46e5",
    lineStyle: "solid",
    edgeStyleType: "smoothstep",
    arrowStart: false,
    arrowEnd: true,
    animated: true,
  },
  {
    id: "grpc",
    label: "gRPC",
    color: "#0ea5e9",
    lineStyle: "solid",
    edgeStyleType: "smoothstep",
    arrowStart: true,
    arrowEnd: true,
    animated: true,
  },
  {
    id: "graphql",
    label: "GraphQL",
    color: "#e11d48",
    lineStyle: "solid",
    edgeStyleType: "bezier",
    arrowStart: false,
    arrowEnd: true,
    animated: true,
  },
  {
    id: "ws",
    label: "WebSocket / SSE",
    color: "#7c3aed",
    lineStyle: "dashed",
    edgeStyleType: "bezier",
    arrowStart: true,
    arrowEnd: true,
    animated: true,
  },
  {
    id: "sql",
    label: "SQL Query",
    color: "#059669",
    lineStyle: "solid",
    edgeStyleType: "smoothstep",
    arrowStart: false,
    arrowEnd: true,
    animated: false,
  },
  {
    id: "cache",
    label: "Cache R/W",
    color: "#e11d48",
    lineStyle: "dashed",
    edgeStyleType: "smoothstep",
    arrowStart: true,
    arrowEnd: true,
    animated: true,
  },
  {
    id: "async",
    label: "Async Event",
    color: "#d97706",
    lineStyle: "dashed",
    edgeStyleType: "bezier",
    arrowStart: false,
    arrowEnd: true,
    animated: true,
  },
  {
    id: "auth",
    label: "Verify JWT",
    color: "#9333ea",
    lineStyle: "dotted",
    edgeStyleType: "smoothstep",
    arrowStart: false,
    arrowEnd: true,
    animated: false,
  },
];

export interface ArchTemplate {
  id: string;
  name: string;
  description: string;
  build: (originX: number, originY: number) => { nodes: Node[]; edges: Edge[] };
}

function makeArchNode(
  kind: ArchKind,
  x: number,
  y: number,
  title?: string,
  subtitle?: string,
  frameId?: string
): Node {
  const preset = ARCH_COMPONENTS.find((p) => p.kind === kind) ?? ARCH_COMPONENTS[4];
  return {
    id: `nod_${nanoid(10)}`,
    type: "diagram",
    position: { x, y },
    width: preset.width,
    height: preset.height,
    style: { width: preset.width, height: preset.height },
    zIndex: 10,
    data: {
      nodeType: "diagram",
      archKind: preset.kind,
      shape: preset.shape,
      color: preset.color,
      title: title ?? preset.defaultTitle,
      subtitle: subtitle ?? preset.subtitle,
      ...(frameId ? { frameId } : {}),
    },
  };
}

function makeFlowEdge(
  source: string,
  target: string,
  label: string,
  opts: Partial<{
    sourceHandle: string;
    targetHandle: string;
    color: string;
    lineStyle: "solid" | "dashed" | "dotted";
    edgeStyleType: "smoothstep" | "bezier" | "straight";
    arrowStart: boolean;
    arrowEnd: boolean;
    animated: boolean;
  }> = {}
): Edge {
  const color = opts.color ?? "#4f46e5";
  const arrowEnd = opts.arrowEnd !== false;
  const arrowStart = Boolean(opts.arrowStart);
  return {
    id: `edg_${nanoid(10)}`,
    source,
    target,
    sourceHandle: opts.sourceHandle ?? "right",
    targetHandle: opts.targetHandle ?? "left",
    type: "semantic",
    markerEnd: arrowEnd
      ? { type: MarkerType.ArrowClosed, color, width: 15, height: 15 }
      : undefined,
    markerStart: arrowStart
      ? { type: MarkerType.ArrowClosed, color, width: 15, height: 15 }
      : undefined,
    data: {
      edgeStyleType: opts.edgeStyleType ?? "smoothstep",
      lineStyle: opts.lineStyle ?? "solid",
      color,
      label,
      semanticType: "flow",
      mandatory: false,
      arrowEnd,
      arrowStart,
      animated: opts.animated ?? true,
    },
  };
}

function makeFrame(
  title: string,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number
): Node {
  return {
    id: `frm_${nanoid(10)}`,
    type: "frame",
    position: { x, y },
    width,
    height,
    style: { width, height },
    zIndex: 0,
    data: {
      frameTitle: title,
      frameColor: color,
      collapsed: false,
      originalHeight: height,
    },
  };
}

export const ARCH_TEMPLATES: ArchTemplate[] = [
  {
    id: "three-tier",
    name: "3-Tier Web & API",
    description: "Client → API Gateway → Backend Service → PostgreSQL & Redis Cache",
    build: (ox, oy) => {
      const f = makeFrame("Backend VPC", "#0ea5e9", ox + 260, oy - 40, 820, 390);
      const client = makeArchNode("client", ox, oy + 110, "Web Client", "React / Next.js");
      const gw = makeArchNode("gateway", ox + 290, oy + 110, "API Gateway", "TLS · Rate Limit", f.id);
      const api = makeArchNode("service", ox + 560, oy + 110, "Backend API", "REST / Node.js", f.id);
      const db = makeArchNode("database", ox + 850, oy + 20, "PostgreSQL", "Primary DB", f.id);
      const cache = makeArchNode("cache", ox + 868, oy + 200, "Redis", "Hot Cache", f.id);
      return {
        nodes: [f, client, gw, api, db, cache],
        edges: [
          makeFlowEdge(client.id, gw.id, "HTTPS / REST", { color: "#4f46e5" }),
          makeFlowEdge(gw.id, api.id, "Internal HTTP", { color: "#0ea5e9" }),
          makeFlowEdge(api.id, db.id, "SQL Pool", { color: "#059669", animated: false }),
          makeFlowEdge(api.id, cache.id, "Cache R/W", {
            color: "#e11d48",
            lineStyle: "dashed",
            arrowStart: true,
          }),
        ],
      };
    },
  },
  {
    id: "event-driven",
    name: "Event-Driven Microservices",
    description: "Gateway → Auth + Order APIs → Kafka Queue → Async Worker → DB & S3",
    build: (ox, oy) => {
      const f = makeFrame("Event Mesh", "#6366f1", ox + 260, oy - 40, 1080, 440);
      const client = makeArchNode("client", ox, oy + 135, "Web / Mobile", "Client Apps");
      const gw = makeArchNode("gateway", ox + 290, oy + 135, "API Gateway", "Routing", f.id);
      const auth = makeArchNode("auth", ox + 560, oy + 10, "Auth Service", "JWT / RBAC", f.id);
      const orders = makeArchNode("service", ox + 560, oy + 145, "Order Service", "gRPC / REST", f.id);
      const queue = makeArchNode("queue", ox + 558, oy + 290, "Kafka Bus", "order.created", f.id);
      const worker = makeArchNode("worker", ox + 845, oy + 285, "Fulfill Worker", "Async Consumer", f.id);
      const db = makeArchNode("database", ox + 860, oy + 115, "PostgreSQL", "Orders DB", f.id);
      const s3 = makeArchNode("storage", ox + 1110, oy + 275, "S3 Bucket", "Invoices & PDFs", f.id);

      return {
        nodes: [f, client, gw, auth, orders, queue, worker, db, s3],
        edges: [
          makeFlowEdge(client.id, gw.id, "HTTPS", { color: "#4f46e5" }),
          makeFlowEdge(gw.id, auth.id, "Verify JWT", {
            color: "#9333ea",
            lineStyle: "dotted",
            animated: false,
          }),
          makeFlowEdge(gw.id, orders.id, "POST /orders", { color: "#2563eb" }),
          makeFlowEdge(orders.id, db.id, "Write TX", { color: "#059669", animated: false }),
          makeFlowEdge(orders.id, queue.id, "Publish", {
            sourceHandle: "bottom",
            targetHandle: "top",
            color: "#d97706",
            lineStyle: "dashed",
          }),
          makeFlowEdge(queue.id, worker.id, "Consume", {
            color: "#d97706",
            lineStyle: "dashed",
          }),
          makeFlowEdge(worker.id, s3.id, "Upload PDF", { color: "#0d9488" }),
          makeFlowEdge(worker.id, db.id, "Update Status", {
            sourceHandle: "top",
            targetHandle: "bottom",
            color: "#059669",
            animated: false,
          }),
        ],
      };
    },
  },
  {
    id: "ai-rag",
    name: "AI / RAG Backend Pipeline",
    description: "Client → API Server → Auth + Vector DB + Redis + LLM Gateway",
    build: (ox, oy) => {
      const f = makeFrame("Inference Pipeline", "#7c3aed", ox + 260, oy - 40, 840, 410);
      const client = makeArchNode("client", ox, oy + 120, "Chat UI", "Streaming SSE");
      const api = makeArchNode("service", ox + 290, oy + 120, "RAG API Server", "Orchestrator", f.id);
      const router = makeArchNode("router", ox + 560, oy + 112, "Cache Hit?", "Router", f.id);
      const cache = makeArchNode("cache", ox + 575, oy + 265, "Semantic Cache", "Redis", f.id);
      const vec = makeArchNode("database", ox + 835, oy + 15, "Vector DB", "Embeddings", f.id);
      const llm = makeArchNode("cloud", ox + 835, oy + 185, "LLM Provider", "Stream Tokens", f.id);
      return {
        nodes: [f, client, api, router, cache, vec, llm],
        edges: [
          makeFlowEdge(client.id, api.id, "SSE Stream", {
            color: "#7c3aed",
            lineStyle: "dashed",
            arrowStart: true,
          }),
          makeFlowEdge(api.id, router.id, "Query", { color: "#2563eb" }),
          makeFlowEdge(router.id, cache.id, "Check", {
            sourceHandle: "bottom",
            targetHandle: "top",
            color: "#e11d48",
            lineStyle: "dashed",
            arrowStart: true,
          }),
          makeFlowEdge(router.id, vec.id, "Top-K Search", { color: "#059669" }),
          makeFlowEdge(router.id, llm.id, "Prompt + Context", { color: "#64748b" }),
        ],
      };
    },
  },
];
