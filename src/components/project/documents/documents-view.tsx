"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  Plus,
  Upload,
  Link2,
  Search,
  ExternalLink,
  Trash2,
  Download,
  Printer,
  Cloud,
  HardDrive,
  Check,
  Loader2,
  ChevronRight,
  ChevronDown,
  FolderOpen,
  File as FileIcon,
} from "lucide-react";
import {
  StudioBadge,
  StudioButton,
  StudioDialog,
  StudioEmptyState,
  StudioInput,
  StudioLabel,
  StudioPanel,
  StudioSelect,
} from "@/components/ui/studio";
import { useProject } from "../project-context";
import { CommentsThread } from "../comments-thread";
import { useToast } from "@/components/ui/toast";
import { cn, formatBytes, formatRelativeTime, safeUrl } from "@/lib/utils";
import { stripHtmlToText } from "@/lib/sanitize";
import { RichDocEditor } from "./rich-doc-editor";
import { DOC_TEMPLATES, type DocTemplate } from "./doc-templates";

interface DocItem {
  id: string;
  projectId: string;
  parentDocumentId?: string | null;
  name: string;
  description: string;
  content?: string;
  icon?: string;
  status?: "draft" | "in_review" | "published";
  fileUrl: string | null;
  mimeType: string | null;
  fileSize: number | null;
  storageProvider?: "appwrite" | "local" | null;
  category: "file" | "link" | "spec";
  linkedEntityType: string | null;
  linkedEntityId: string | null;
  authorName?: string | null;
  updatedByName?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export function DocumentsView() {
  const { data, canEdit } = useProject();
  const { toast } = useToast();
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [storageProvider, setStorageProvider] = useState<"appwrite" | "local">("local");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Page editor local state
  const [titleDraft, setTitleDraft] = useState("");
  const [contentDraft, setContentDraft] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved">("saved");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modals
  const [templateModal, setTemplateModal] = useState<{ open: boolean; parentId: string | null }>({
    open: false,
    parentId: null,
  });
  const [linkModal, setLinkModal] = useState(false);
  const [linkName, setLinkName] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkDesc, setLinkDesc] = useState("");
  const [expandedPages, setExpandedPages] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${data.project.id}/documents`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        const list = (json.documents ?? []) as DocItem[];
        setDocs(list);
        setStorageProvider(json.storageProvider === "appwrite" ? "appwrite" : "local");
        setSelectedId((prev) => (prev && list.some((d) => d.id === prev) ? prev : list[0]?.id ?? null));
      }
    } finally {
      setLoading(false);
    }
  }, [data.project.id]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedDoc = docs.find((d) => d.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedDoc) {
      setTitleDraft(selectedDoc.name);
      setContentDraft(selectedDoc.content ?? "");
      setSaveState("saved");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDoc?.id]);

  const savePage = useCallback(
    async (docId: string, patch: Record<string, unknown>) => {
      if (!canEdit) return;
      setSaveState("saving");
      const res = await fetch(`/api/projects/${data.project.id}/documents/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        setSaveState("unsaved");
        toast("Failed to save document", "error");
        return;
      }
      const json = await res.json();
      setDocs((prev) =>
        prev.map((d) =>
          d.id === docId ? { ...d, ...json.document } : d
        )
      );
      setSaveState("saved");
    },
    [canEdit, data.project.id, toast]
  );

  const scheduleSave = useCallback(
    (docId: string, patch: Record<string, unknown>) => {
      if (!canEdit) return;
      setSaveState("unsaved");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        savePage(docId, patch);
      }, 750);
    },
    [canEdit, savePage]
  );

  async function createFromTemplate(tpl: DocTemplate) {
    const res = await fetch(`/api/projects/${data.project.id}/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tpl.defaultTitle,
        content: tpl.html,
        category: "spec",
        status: "draft",
        icon: tpl.icon,
        parentDocumentId: templateModal.parentId,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not create page", "error");
      return;
    }
    if (templateModal.parentId) {
      setExpandedPages((prev) => new Set([...prev, templateModal.parentId!]));
    }
    setTemplateModal({ open: false, parentId: null });
    setDocs((prev) => [json.document, ...prev]);
    setSelectedId(json.document.id);
    toast(`Created "${tpl.defaultTitle}"`, "success");
  }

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
      toast(
        storageProvider === "appwrite"
          ? "Uploaded to Appwrite Storage"
          : "File uploaded",
        "success"
      );
      await load();
      if (json.document?.id) setSelectedId(json.document.id);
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
    const json = await res.json();
    if (!res.ok) {
      toast("Could not add link", "error");
      return;
    }
    setLinkName("");
    setLinkUrl("");
    setLinkDesc("");
    setLinkModal(false);
    await load();
    if (json.document?.id) setSelectedId(json.document.id);
    toast("External link added", "success");
  }

  async function deleteDoc(doc: DocItem) {
    const res = await fetch(`/api/projects/${data.project.id}/documents/${doc.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast("Could not delete document", "error");
      return;
    }
    const next = docs.filter((d) => d.id !== doc.id);
    setDocs(next);
    setSelectedId(next[0]?.id ?? null);
    toast(`Deleted "${doc.name}"`, "success");
  }

  function exportAsWordDoc(doc: DocItem) {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${doc.name}</title><style>body{font-family:Segoe UI,Arial,sans-serif;line-height:1.6;color:#111;max-width:760px;margin:24px auto;}h1{border-bottom:2px solid #e4e4de;padding-bottom:6px;}table{border-collapse:collapse;width:100%;margin:12px 0;}th,td{border:1px solid #ccc;padding:6px 10px;text-align:left;}th{background:#f2f2f2;}blockquote{border-left:3px solid #3650e0;padding:6px 12px;background:#f7f7f4;}</style></head><body><h1>${titleDraft || doc.name}</h1>${contentDraft || doc.content || ""}</body></html>`;
    const blob = new Blob(["\ufeff", html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(titleDraft || doc.name).replace(/[^a-zA-Z0-9_-]/g, "_")}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.description || "").toLowerCase().includes(q)
    );
  }, [docs, query]);

  const pages = filteredDocs.filter((d) => d.category === "spec");
  const files = filteredDocs.filter((d) => d.category === "file");
  const links = filteredDocs.filter((d) => d.category === "link");

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, DocItem[]>();
    const validIds = new Set(pages.map((p) => p.id));
    for (const p of pages) {
      const key = p.parentDocumentId && validIds.has(p.parentDocumentId) ? p.parentDocumentId : null;
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    }
    return map;
  }, [pages]);

  function renderPageTree(parentId: string | null, depth: number): React.ReactNode[] {
    const list = childrenByParent.get(parentId) ?? [];
    const nodes: React.ReactNode[] = [];
    for (const p of list) {
      const kids = childrenByParent.get(p.id) ?? [];
      const open = expandedPages.has(p.id);
      nodes.push(
        <div key={p.id}>
          <div
            className={cn(
              "group flex items-center gap-1 rounded-[6px] px-2 py-1.5 text-[12.5px] transition-colors",
              selectedId === p.id
                ? "bg-[var(--st-accent-soft)] text-[var(--st-accent)] font-medium"
                : "text-[var(--st-fg-muted)] hover:bg-[var(--st-surface-2)] hover:text-[var(--st-fg)]"
            )}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
          >
            <button
              type="button"
              onClick={() =>
                setExpandedPages((prev) => {
                  const next = new Set(prev);
                  if (next.has(p.id)) next.delete(p.id);
                  else next.add(p.id);
                  return next;
                })
              }
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-black/5 cursor-pointer"
            >
              {kids.length > 0 ? (
                open ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )
              ) : (
                <FileText className="h-3 w-3 opacity-60" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSelectedId(p.id)}
              className="min-w-0 flex-1 truncate text-left cursor-pointer"
            >
              {p.name}
            </button>
            {canEdit && (
              <button
                type="button"
                title="Add sub-page"
                onClick={() => setTemplateModal({ open: true, parentId: p.id })}
                className="opacity-0 group-hover:opacity-100 rounded p-0.5 hover:bg-black/10 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
              </button>
            )}
          </div>
          {open && kids.length > 0 && renderPageTree(p.id, depth + 1)}
        </div>
      );
    }
    return nodes;
  }

  const wordCount = useMemo(() => {
    const text = stripHtmlToText(contentDraft);
    return text ? text.split(/\s+/).length : 0;
  }, [contentDraft]);
  const readMinutes = Math.max(1, Math.ceil(wordCount / 200));

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-110px)] bg-[var(--st-page)]">
      {/* Left Docs & Files Navigation Sidebar */}
      <aside className="flex w-full lg:w-68 shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-[var(--st-border)] bg-[var(--st-surface)]">
        <div className="p-3 space-y-2.5 border-b border-[var(--st-border)]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--st-fg-subtle)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter docs & files..."
              className="h-8 w-full rounded-[6px] border border-[var(--st-border)] bg-[var(--st-page)] pl-8 pr-2.5 text-[12px] text-[var(--st-fg)] placeholder:text-[var(--st-fg-subtle)] focus:border-[var(--st-accent)] focus:outline-none"
            />
          </div>
          {canEdit && (
            <div className="flex items-center gap-1.5">
              <StudioButton
                size="sm"
                className="flex-1 h-7.5"
                onClick={() => setTemplateModal({ open: true, parentId: null })}
              >
                <Plus className="h-3.5 w-3.5" /> New page
              </StudioButton>
              <label
                title="Upload file to cloud storage"
                className="inline-flex h-7.5 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface)] text-[var(--st-fg-muted)] hover:bg-[var(--st-surface-2)] hover:text-[var(--st-fg)]"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploading} />
              </label>
              <button
                type="button"
                title="Add external link"
                onClick={() => setLinkModal(true)}
                className="inline-flex h-7.5 w-8 items-center justify-center rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface)] text-[var(--st-fg-muted)] hover:bg-[var(--st-surface-2)] hover:text-[var(--st-fg)] cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
          {/* Pages Tree */}
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
              Pages ({pages.length})
            </div>
            {pages.length === 0 ? (
              <p className="px-2 py-1 text-[11px] text-[var(--st-fg-subtle)]">
                No project pages yet.
              </p>
            ) : (
              renderPageTree(null, 0)
            )}
          </div>

          {/* Uploaded Files */}
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
              Files ({files.length})
            </div>
            {files.length === 0 ? (
              <p className="px-2 py-1 text-[11px] text-[var(--st-fg-subtle)]">
                No files uploaded.
              </p>
            ) : (
              files.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[12.5px] transition-colors cursor-pointer",
                    selectedId === f.id
                      ? "bg-[var(--st-accent-soft)] text-[var(--st-accent)] font-medium"
                      : "text-[var(--st-fg-muted)] hover:bg-[var(--st-surface-2)] hover:text-[var(--st-fg)]"
                  )}
                >
                  <FileIcon className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  <span className="truncate flex-1">{f.name}</span>
                </button>
              ))
            )}
          </div>

          {/* External Links */}
          {links.length > 0 && (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--st-fg-subtle)]">
                Links ({links.length})
              </div>
              {links.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setSelectedId(l.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[12.5px] transition-colors cursor-pointer",
                    selectedId === l.id
                      ? "bg-[var(--st-accent-soft)] text-[var(--st-accent)] font-medium"
                      : "text-[var(--st-fg-muted)] hover:bg-[var(--st-surface-2)] hover:text-[var(--st-fg)]"
                  )}
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  <span className="truncate flex-1">{l.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Storage Provider Indicator */}
        <div className="border-t border-[var(--st-border)] px-3 py-2 text-[11px] text-[var(--st-fg-muted)] flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            {storageProvider === "appwrite" ? (
              <>
                <Cloud className="h-3.5 w-3.5 text-[var(--st-green)]" />
                Appwrite Cloud
              </>
            ) : (
              <>
                <HardDrive className="h-3.5 w-3.5 text-[var(--st-amber)]" />
                Local disk storage
              </>
            )}
          </span>
        </div>
      </aside>

      {/* Right Main Editor / File Preview Pane */}
      <div className="flex-1 min-w-0 bg-[var(--st-surface)]">
        {loading ? (
          <div className="p-12 text-center text-[13px] text-[var(--st-fg-muted)]">
            Loading documents...
          </div>
        ) : !selectedDoc ? (
          <div className="p-8 max-w-xl mx-auto pt-16">
            <StudioEmptyState
              icon={<FolderOpen className="h-5 w-5" />}
              title="Project docs & wiki"
              description="Write Word-style project briefs, technical specs, and meeting notes — or upload PDFs and assets directly to cloud storage."
              action={
                canEdit && (
                  <div className="flex items-center gap-2">
                    <StudioButton onClick={() => setTemplateModal({ open: true, parentId: null })}>
                      <Plus className="h-3.5 w-3.5" /> Create first page
                    </StudioButton>
                    <label className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface)] px-3 text-[13px] font-medium text-[var(--st-fg)] hover:bg-[var(--st-surface-2)]">
                      <Upload className="h-3.5 w-3.5" /> Upload file
                      <input type="file" className="hidden" onChange={handleFileUpload} />
                    </label>
                  </div>
                )
              }
            />
          </div>
        ) : selectedDoc.category === "spec" ? (
          <div className="mx-auto max-w-[820px] px-5 py-6 sm:px-8 space-y-5">
            {/* Page Meta & Actions Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--st-border)] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <StudioSelect
                  disabled={!canEdit}
                  className="h-7 w-28 text-[11px]"
                  value={selectedDoc.status ?? "draft"}
                  onChange={(e) => savePage(selectedDoc.id, { status: e.target.value })}
                >
                  <option value="draft">Draft</option>
                  <option value="in_review">In Review</option>
                  <option value="published">Published</option>
                </StudioSelect>

                <span className="text-[11px] text-[var(--st-fg-muted)] tabular-nums">
                  {wordCount} words · {readMinutes} min read
                </span>

                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--st-fg-subtle)]">
                  {saveState === "saving" ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" /> Saving...
                    </>
                  ) : saveState === "unsaved" ? (
                    "Unsaved..."
                  ) : (
                    <>
                      <Check className="h-3 w-3 text-[var(--st-green)]" /> Saved
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <StudioButton
                  size="sm"
                  variant="ghost"
                  onClick={() => exportAsWordDoc(selectedDoc)}
                  title="Download as Word (.doc)"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">.doc</span>
                </StudioButton>
                <StudioButton
                  size="sm"
                  variant="ghost"
                  onClick={() => window.print()}
                  title="Print or save as PDF"
                >
                  <Printer className="h-3.5 w-3.5" />
                </StudioButton>
                {canEdit && (
                  <StudioButton
                    size="sm"
                    variant="ghost"
                    onClick={() => deleteDoc(selectedDoc)}
                    title="Delete page"
                    className="hover:text-[var(--st-red)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </StudioButton>
                )}
              </div>
            </div>

            {/* Editable Title */}
            <div className="space-y-2">
              <input
                value={titleDraft}
                disabled={!canEdit}
                onChange={(e) => {
                  setTitleDraft(e.target.value);
                  scheduleSave(selectedDoc.id, { name: e.target.value.trim() || "Untitled Page" });
                }}
                placeholder="Page title"
                className="font-display w-full bg-transparent text-[30px] sm:text-[34px] font-semibold tracking-tight leading-tight text-[var(--st-fg)] placeholder:text-[var(--st-fg-subtle)] focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--st-fg-muted)]">
                <span>
                  Author: <strong className="text-[var(--st-fg)] font-medium">{selectedDoc.authorName ?? "Team member"}</strong>
                </span>
                <span>·</span>
                <span>
                  Updated {formatRelativeTime(selectedDoc.updatedAt ?? selectedDoc.createdAt)}
                </span>
                {canEdit && (
                  <>
                    <span>·</span>
                    <select
                      aria-label="Link to goal"
                      className="bg-transparent text-[12px] text-[var(--st-accent)] font-medium focus:outline-none cursor-pointer"
                      value={selectedDoc.linkedEntityType === "goal" ? (selectedDoc.linkedEntityId ?? "") : ""}
                      onChange={(e) =>
                        savePage(selectedDoc.id, {
                          linkedEntityType: e.target.value ? "goal" : null,
                          linkedEntityId: e.target.value || null,
                        })
                      }
                    >
                      <option value="">Link to a goal...</option>
                      {data.goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          Goal: {g.title}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            </div>

            {/* Word-style Rich Document Editor */}
            <RichDocEditor
              docId={selectedDoc.id}
              projectId={data.project.id}
              initialHtml={selectedDoc.content ?? ""}
              editable={canEdit}
              onChangeHtml={(html) => {
                setContentDraft(html);
                scheduleSave(selectedDoc.id, { content: html });
              }}
            />

            {/* Comments below document */}
            <div className="border-t border-[var(--st-border)] pt-6">
              <CommentsThread entityType="document" entityId={selectedDoc.id} />
            </div>
          </div>
        ) : selectedDoc.category === "file" ? (
          <div className="mx-auto max-w-4xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--st-border)] pb-4">
              <div className="space-y-1 min-w-0">
                <h2 className="font-display text-[22px] font-semibold truncate text-[var(--st-fg)]">
                  {selectedDoc.name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--st-fg-muted)]">
                  <StudioBadge tone={selectedDoc.storageProvider === "appwrite" ? "green" : "amber"}>
                    {selectedDoc.storageProvider === "appwrite" ? "Appwrite Cloud" : "Local Storage"}
                  </StudioBadge>
                  <span>{selectedDoc.mimeType ?? "file"}</span>
                  <span>·</span>
                  <span>{formatBytes(selectedDoc.fileSize)}</span>
                  <span>·</span>
                  <span>{formatRelativeTime(selectedDoc.createdAt)}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {safeUrl(selectedDoc.fileUrl) && (
                  <a
                    href={safeUrl(selectedDoc.fileUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-[var(--st-accent)] px-3 text-[12px] font-medium text-white hover:bg-[var(--st-accent-hover)]"
                  >
                    <Download className="h-3.5 w-3.5" /> Open / Download
                  </a>
                )}
                {canEdit && (
                  <StudioButton size="sm" variant="outline" onClick={() => deleteDoc(selectedDoc)}>
                    <Trash2 className="h-3.5 w-3.5 text-[var(--st-red)]" />
                  </StudioButton>
                )}
              </div>
            </div>

            {selectedDoc.mimeType?.startsWith("image/") && safeUrl(selectedDoc.fileUrl) ? (
              <StudioPanel className="overflow-hidden bg-[var(--st-page)] p-4 flex justify-center">
                <img
                  src={safeUrl(selectedDoc.fileUrl)!}
                  alt={selectedDoc.name}
                  className="max-h-[65vh] rounded-[6px] object-contain"
                />
              </StudioPanel>
            ) : selectedDoc.mimeType === "application/pdf" && safeUrl(selectedDoc.fileUrl) ? (
              <StudioPanel className="overflow-hidden">
                <iframe
                  src={safeUrl(selectedDoc.fileUrl)!}
                  title={selectedDoc.name}
                  className="h-[68vh] w-full"
                />
              </StudioPanel>
            ) : (
              <StudioPanel className="p-10 text-center space-y-2">
                <FileIcon className="h-8 w-8 mx-auto text-[var(--st-fg-subtle)]" />
                <p className="text-[13px] font-medium text-[var(--st-fg)]">
                  Preview unavailable for this file type
                </p>
                <p className="text-[12px] text-[var(--st-fg-muted)]">
                  Use Open / Download above to inspect this file.
                </p>
              </StudioPanel>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-2xl p-8 space-y-4">
            <StudioPanel className="p-6 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <StudioBadge tone="cobalt">External Link</StudioBadge>
                  <h2 className="font-display text-[22px] font-semibold text-[var(--st-fg)]">
                    {selectedDoc.name}
                  </h2>
                </div>
                {canEdit && (
                  <StudioButton size="sm" variant="ghost" onClick={() => deleteDoc(selectedDoc)}>
                    <Trash2 className="h-3.5 w-3.5 text-[var(--st-red)]" />
                  </StudioButton>
                )}
              </div>
              {selectedDoc.description && (
                <p className="text-[13px] text-[var(--st-fg-muted)]">{selectedDoc.description}</p>
              )}
              {safeUrl(selectedDoc.fileUrl) && (
                <a
                  href={safeUrl(selectedDoc.fileUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-[6px] bg-[var(--st-accent)] px-3.5 text-[13px] font-medium text-white hover:bg-[var(--st-accent-hover)]"
                >
                  Open resource <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </StudioPanel>
          </div>
        )}
      </div>

      {/* Template Picker Dialog */}
      <StudioDialog
        open={templateModal.open}
        onClose={() => setTemplateModal({ open: false, parentId: null })}
        title={templateModal.parentId ? "Create sub-page" : "Create project page"}
        description="Choose a structured template or start from a blank document."
        maxWidth="540px"
      >
        <div className="grid gap-2">
          {DOC_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => createFromTemplate(tpl)}
              className="flex flex-col gap-0.5 rounded-[8px] border border-[var(--st-border)] bg-[var(--st-page)] px-4 py-3 text-left transition-colors hover:border-[var(--st-accent)] hover:bg-[var(--st-accent-soft)]/50 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[var(--st-fg)]">{tpl.name}</span>
                <span className="text-[11px] font-medium text-[var(--st-accent)]">Use template →</span>
              </div>
              <span className="text-[12px] text-[var(--st-fg-muted)]">{tpl.description}</span>
            </button>
          ))}
        </div>
      </StudioDialog>

      {/* External Link Dialog */}
      <StudioDialog
        open={linkModal}
        onClose={() => setLinkModal(false)}
        title="Add external document link"
        maxWidth="460px"
      >
        <form onSubmit={addLink} className="space-y-3.5">
          <div>
            <StudioLabel>Name</StudioLabel>
            <StudioInput
              required
              autoFocus
              placeholder="e.g. Figma Design Spec"
              value={linkName}
              onChange={(e) => setLinkName(e.target.value)}
            />
          </div>
          <div>
            <StudioLabel>URL</StudioLabel>
            <StudioInput
              required
              type="url"
              placeholder="https://..."
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
            />
          </div>
          <div>
            <StudioLabel>Description</StudioLabel>
            <StudioInput value={linkDesc} onChange={(e) => setLinkDesc(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <StudioButton type="button" variant="secondary" onClick={() => setLinkModal(false)}>
              Cancel
            </StudioButton>
            <StudioButton type="submit">Add link</StudioButton>
          </div>
        </form>
      </StudioDialog>
    </div>
  );
}
