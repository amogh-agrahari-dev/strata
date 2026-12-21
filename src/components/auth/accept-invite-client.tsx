"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Mail } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

export function AcceptInviteClient({ token }: { token: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  async function accept() {
    setLoading(true);
    try {
      const res = await fetch(`/api/invitations/${token}/accept`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Failed to accept invite", "error");
        return;
      }
      toast("Invitation accepted!", "success");
      router.push(data.projectId ? `/projects/${data.projectId}` : "/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
        <Mail className="h-5 w-5" />
      </div>
      <p className="text-xs text-[var(--fg-muted)]">
        Accept this invitation to join the workspace and collaborate in real time.
      </p>
      <Button onClick={accept} disabled={loading} className="w-full h-9.5">
        <Check className="h-4 w-4" />
        {loading ? "Joining workspace..." : "Accept invitation"}
      </Button>
    </div>
  );
}
