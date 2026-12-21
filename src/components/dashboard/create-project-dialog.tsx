"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal, Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { UserInvitePicker, type SearchedUser } from "@/components/team/user-invite-picker";
import { useToast } from "@/components/ui/toast";
import { PROJECT_COVER_COLORS } from "@/lib/utils";

interface MemberOption {
  id: string;
  name: string;
  email: string;
}

export function CreateProjectDialog({
  open,
  onClose,
  workspaceId,
  members,
  currentUserId,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  members: MemberOption[];
  currentUserId: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [coverColor, setCoverColor] = useState(PROJECT_COVER_COLORS[0]);
  const [category, setCategory] = useState("Product");
  const [priority, setPriority] = useState("medium");
  const [visibility, setVisibility] = useState("workspace");
  const [ownerId, setOwnerId] = useState(currentUserId);
  const [startDate, setStartDate] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [tags, setTags] = useState("");
  const [selectedCollabs, setSelectedCollabs] = useState<string[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setOwnerId(currentUserId);
  }, [currentUserId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          name: name.trim(),
          description: description.trim(),
          coverColor,
          category,
          priority,
          visibility,
          ownerId,
          startDate: startDate || null,
          targetDate: targetDate || null,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          collaboratorIds: selectedCollabs,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Failed to create project", "error");
        return;
      }
      toast("Project created", "success");
      setName("");
      setDescription("");
      setTags("");
      setSelectedCollabs([]);
      setSelectedUsers([]);
      onClose();
      router.push(`/projects/${data.project.id}/canvas`);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create new project"
      description="Each project gets its own visual canvas boards, nested goals, tasks, and timeline."
      maxWidth="580px"
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor="proj-name">Project name</Label>
          <Input
            id="proj-name"
            required
            autoFocus
            placeholder="e.g. Mobile App v3 Launch"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="proj-desc">Description</Label>
          <Textarea
            id="proj-desc"
            rows={2}
            placeholder="What is the primary objective and scope of this project?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div>
          <Label>Cover color</Label>
          <div className="flex flex-wrap gap-2">
            {PROJECT_COVER_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setCoverColor(color)}
                aria-label={`Select color ${color}`}
                className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                  coverColor === color
                    ? "ring-2 ring-offset-2 ring-[var(--accent)] scale-110"
                    : "hover:scale-105"
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label htmlFor="proj-category">Category</Label>
            <Input
              id="proj-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="proj-priority">Priority</Label>
            <Select
              id="proj-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="proj-visibility">Visibility</Label>
            <Select
              id="proj-visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value)}
            >
              <option value="workspace">Workspace</option>
              <option value="private">Private</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label htmlFor="proj-owner">Project owner</Label>
            <Select
              id="proj-owner"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="proj-start">Start date</Label>
            <Input
              id="proj-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="proj-target">Target completion</Label>
            <Input
              id="proj-target"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="proj-tags">Tags (comma separated)</Label>
          <Input
            id="proj-tags"
            placeholder="Architecture, Q1, Launch"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label>Initial collaborators</Label>
          <UserInvitePicker
            workspaceId={workspaceId}
            excludeUserIds={[ownerId, ...selectedCollabs]}
            scope="project"
            actionLabel="Select"
            placeholder="Start typing a name or email to add collaborators..."
            onSelectUser={(u: SearchedUser) => {
              setSelectedCollabs((prev) => (prev.includes(u.id) ? prev : [...prev, u.id]));
              setSelectedUsers((prev) =>
                prev.some((x) => x.id === u.id) ? prev : [...prev, { id: u.id, name: u.name }]
              );
            }}
          />
          {selectedUsers.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {selectedUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSelectedCollabs((prev) => prev.filter((id) => id !== u.id));
                    setSelectedUsers((prev) => prev.filter((x) => x.id !== u.id));
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent)] cursor-pointer"
                >
                  {u.name} <span aria-hidden>×</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? "Creating..." : "Create & open canvas"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
