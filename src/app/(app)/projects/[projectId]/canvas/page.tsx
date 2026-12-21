import { Suspense } from "react";
import { CanvasWorkspace } from "@/components/project/canvas/canvas-workspace";

export default function ProjectCanvasPage() {
  return (
    <div className="canvas-frozen-scope h-full w-full overflow-hidden">
      <Suspense fallback={<div className="p-8 text-xs text-[var(--fg-muted)]">Loading canvas...</div>}>
        <CanvasWorkspace />
      </Suspense>
    </div>
  );
}
