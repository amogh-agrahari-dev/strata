"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Upload, FileText, ExternalLink, Link2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Modal,
} from "@/components/ui/primitives";
import { useProject } from "../project-context";
import { useToast } from "@/components/ui/toast";
import { formatBytes, formatRelativeTime, safeUrl } from "@/lib/utils";

interface DocItem {
  id: string;
  name: string;
  description: string;
  fileUrl: string | null;
  mimeType: string | null;
  fileSize: number | null;
  category: string;
  createdAt: string;
}

export function DocumentsView() {
  const { data, canEdit } = useProject();
  const { toast } = useToast();
  const [docs, setDocs] = useState<DocItem[]>(data.documents);
  const [uploading, setUploading] = useState(false);
  const [linkModal, setLinkModal] = useState(false);
  const [linkName, setLinkName] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkDesc, setLinkDesc] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${data.project.id}/documents`);
    if (res.ok) {
      const json = await res.json();
      setDocs(json.documents ?? []);
    }
  }, [data.project.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("projectId", data.project.id);
      fd.append("entityType", "document");
      const res = await fetch("/api/files/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Upload failed", "error");
        return;
      }
      toast("File uploaded", "success");
      await load();
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function addLink(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/projects/${data.project.id}/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: linkName.trim(),
        fileUrl: linkUrl.trim(),
        description: linkDesc.trim(),
        category: "link",
      }),
    });
    if (!res.ok) {
      toast("Could not add document link", "error");
      return;
    }
    setLinkName("");
    setLinkUrl("");
    setLinkDesc("");
    setLinkModal(false);
    toast("Document link added", "success");
    await load();
  }

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Documents & Attachments</h2>
          <p className="text-xs text-[var(--fg-muted)]">
            Specs, uploaded files, and external references linked to this project.
          </p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setLinkModal(true)}>
              <Link2 className="h-3.5 w-3.5" /> Add link
            </Button>
            <label className="inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)]">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Uploading..." : "Upload file"}
              <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploading} />
            </label>
          </div>
        )}
      </div>

      {docs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="No documents yet"
          description="Upload specs, diagrams, PDFs, or link external documentation."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {docs.map((doc) => {
            const href = safeUrl(doc.fileUrl);
            const isImg = doc.mimeType?.startsWith("image/");
            return (
              <Card key={doc.id} className="overflow-hidden flex flex-col">
                {isImg && href && (
                  <img
                    src={href}
                    alt={doc.name}
                    className="h-32 w-full object-cover border-b border-[var(--border)]"
                  />
                )}
                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[13px] font-semibold line-clamp-1">{doc.name}</span>
                      <Badge tone="slate">{doc.category}</Badge>
                    </div>
                    {doc.description && (
                      <p className="text-xs text-[var(--fg-muted)] line-clamp-2">
                        {doc.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-[11px] text-[var(--fg-subtle)]">
                    <span>
                      {doc.fileSize ? formatBytes(doc.fileSize) : formatRelativeTime(doc.createdAt)}
                    </span>
                    {href && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={linkModal} onClose={() => setLinkModal(false)} title="Add external document link">
        <form onSubmit={addLink} className="space-y-3.5">
          <div>
            <Label>Name</Label>
            <Input
              required
              autoFocus
              placeholder="e.g. API Specification"
              value={linkName}
              onChange={(e) => setLinkName(e.target.value)}
            />
          </div>
          <div>
            <Label>URL</Label>
            <Input
              required
              type="url"
              placeholder="https://..."
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
            />
          </div>
          <div>
            <Label>Description</Label>
            <Input value={linkDesc} onChange={(e) => setLinkDesc(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setLinkModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add link</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
