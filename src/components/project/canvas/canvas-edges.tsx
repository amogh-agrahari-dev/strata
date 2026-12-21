"use client";

import React, { useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from "@xyflow/react";

export interface SemanticEdgeData extends Record<string, unknown> {
  edgeStyleType?: "straight" | "bezier" | "smoothstep";
  lineStyle?: "solid" | "dashed" | "dotted";
  color?: string;
  label?: string;
  semanticType?: string;
  dependencyType?: string | null;
  mandatory?: boolean;
  arrowEnd?: boolean;
  arrowStart?: boolean;
  animated?: boolean;
  onRenameLabel?: (edgeId: string, label: string) => void;
}

export function SemanticEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  markerEnd,
  markerStart,
  data,
}: EdgeProps) {
  const d = (data ?? {}) as SemanticEdgeData;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(d.label ?? "");

  const edgeStyle = d.edgeStyleType || "smoothstep";
  const color = selected ? "#4f46e5" : d.color || "#64748b";
  const isAnimated = Boolean(
    d.animated ?? (d.semanticType === "flow" && d.lineStyle === "dashed")
  );
  const dash =
    d.lineStyle === "dashed"
      ? "7 5"
      : d.lineStyle === "dotted"
        ? "2.5 5"
        : isAnimated
          ? "8 6"
          : undefined;

  let path = "";
  let labelX = 0;
  let labelY = 0;

  if (edgeStyle === "straight") {
    [path, labelX, labelY] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  } else if (edgeStyle === "bezier") {
    [path, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
    });
  } else {
    [path, labelX, labelY] = getSmoothStepPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
      borderRadius: 12,
    });
  }

  const labelText =
    d.label && d.label.trim().length > 0
      ? d.label
      : d.semanticType
        ? d.semanticType.replaceAll("_", " ")
        : "";

  const commitLabel = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed !== (d.label ?? "")) {
      d.onRenameLabel?.(id, trimmed);
    }
  };

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        markerStart={markerStart}
        interactionWidth={24}
        className={isAnimated ? "flow-edge-animated" : undefined}
        style={{
          stroke: color,
          strokeWidth: selected ? 2.6 : 1.9,
          strokeDasharray: dash,
        }}
      />
      {(labelText || editing || selected) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: "all",
            }}
            className="nodrag nopan"
          >
            {editing ? (
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitLabel}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitLabel();
                  if (e.key === "Escape") {
                    setDraft(d.label ?? "");
                    setEditing(false);
                  }
                }}
                placeholder="Flow label..."
                className="h-5.5 w-32 rounded-full border border-[var(--accent)] bg-[var(--surface)] px-2 text-center text-[10px] font-medium text-[var(--fg)] shadow-sm focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setDraft(d.label ?? labelText);
                  setEditing(true);
                }}
                title="Double-click to edit label"
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium shadow-xs transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                }`}
              >
                {labelText || "+ label"}
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const canvasEdgeTypes = {
  semantic: SemanticEdge,
};
