"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Quote,
  Code,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Table2,
  Minus,
  Link2,
  ImagePlus,
  Undo2,
  Redo2,
  Info,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";

export function RichDocEditor({
  docId,
  projectId,
  initialHtml,
  editable,
  onChangeHtml,
}: {
  docId: string;
  projectId: string;
  initialHtml: string;
  editable: boolean;
  onChangeHtml: (html: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const [uploadingImage, setUploadingImage] = useState(false);

  // Sync content only when switching to a different document ID
  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialHtml || "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  const emitChange = () => {
    if (!editorRef.current) return;
    onChangeHtml(editorRef.current.innerHTML);
  };

  const exec = (cmd: string, value?: string) => {
    if (!editable) return;
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    emitChange();
  };

  const setBlock = (tag: string) => {
    if (!editable) return;
    editorRef.current?.focus();
    document.execCommand("formatBlock", false, tag);
    emitChange();
  };

  const insertHtml = (snippet: string) => {
    if (!editable) return;
    editorRef.current?.focus();
    document.execCommand("insertHTML", false, snippet);
    emitChange();
  };

  const insertLink = () => {
    const url = window.prompt("Enter URL (https://...)");
    if (!url) return;
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("/")) {
      toast("Please enter a valid http(s) URL", "error");
      return;
    }
    exec("createLink", trimmed);
  };

  const insertTable = () => {
    insertHtml(
      `<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead><tbody><tr><td>Cell</td><td>Cell</td><td>Cell</td></tr><tr><td>Cell</td><td>Cell</td><td>Cell</td></tr></tbody></table><p></p>`
    );
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("projectId", projectId);
      fd.append("entityType", "document");
      fd.append("entityId", docId);
      const res = await fetch("/api/files/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Image upload failed", "error");
        return;
      }
      insertHtml(`<p><img src="${json.attachment.fileUrl}" alt="${file.name.replace(/"/g, "")}" /></p>`);
      toast("Image inserted", "success");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const btnCls =
    "inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--st-fg-muted)] transition-colors hover:bg-[var(--st-surface-2)] hover:text-[var(--st-fg)] cursor-pointer disabled:opacity-40";

  return (
    <div className="space-y-4">
      {editable && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 rounded-[8px] border border-[var(--st-border)] bg-[var(--st-surface)] p-1.5">
          <button type="button" onClick={() => exec("undo")} className={btnCls} title="Undo">
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => exec("redo")} className={btnCls} title="Redo">
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--st-border)]" />

          <select
            aria-label="Block format"
            defaultValue="p"
            onChange={(e) => {
              setBlock(e.target.value);
              e.target.value = "p";
            }}
            className="h-7 rounded-[6px] border border-[var(--st-border)] bg-[var(--st-page)] px-1.5 text-[12px] font-medium text-[var(--st-fg)] focus:outline-none focus:border-[var(--st-accent)] cursor-pointer"
          >
            <option value="p">Paragraph</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
            <option value="blockquote">Quote</option>
            <option value="pre">Code block</option>
          </select>

          <div className="mx-1 h-4 w-px bg-[var(--st-border)]" />

          <button type="button" onClick={() => exec("bold")} className={btnCls} title="Bold (⌘B)">
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => exec("italic")} className={btnCls} title="Italic (⌘I)">
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => exec("underline")} className={btnCls} title="Underline (⌘U)">
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => exec("strikeThrough")} className={btnCls} title="Strikethrough">
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertHtml(`<code>code</code>`)}
            className={btnCls}
            title="Inline code"
          >
            <Code className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--st-border)]" />

          <button type="button" onClick={() => exec("justifyLeft")} className={btnCls} title="Align left">
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => exec("justifyCenter")} className={btnCls} title="Align center">
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => exec("justifyRight")} className={btnCls} title="Align right">
            <AlignRight className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--st-border)]" />

          <button type="button" onClick={() => exec("insertUnorderedList")} className={btnCls} title="Bullet list">
            <List className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => exec("insertOrderedList")} className={btnCls} title="Numbered list">
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => setBlock("blockquote")} className={btnCls} title="Quote">
            <Quote className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--st-border)]" />

          <button type="button" onClick={insertTable} className={btnCls} title="Insert table">
            <Table2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertHtml(`<div class="doc-callout"><strong>Note:</strong> Write key context here...</div><p></p>`)}
            className={btnCls}
            title="Insert info callout"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertHtml(`<div class="doc-callout doc-callout-warn"><strong>Warning:</strong> Note risk or caveat here...</div><p></p>`)}
            className={btnCls}
            title="Insert warning callout"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => exec("insertHorizontalRule")} className={btnCls} title="Insert divider">
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={insertLink} className={btnCls} title="Insert link">
            <Link2 className="h-3.5 w-3.5" />
          </button>
          <label className={btnCls} title="Upload & insert image">
            {uploadingImage ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" />
            )}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageUpload}
              disabled={uploadingImage}
            />
          </label>
        </div>
      )}

      <div
        ref={editorRef}
        contentEditable={editable}
        suppressContentEditableWarning
        data-placeholder="Start writing your project doc, PRD, architecture spec, or meeting notes..."
        onInput={emitChange}
        onBlur={emitChange}
        className="studio-doc-content min-h-[380px] pb-10"
      />
    </div>
  );
}
