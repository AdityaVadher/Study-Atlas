"use client";

import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Download,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Save,
  UnderlineIcon,
} from "lucide-react";
import { useEffect, useState, useTransition } from "react";

function safeFileName(title: string) {
  return title.replace(/[^\w.-]+/g, "_").replace(/_+/g, "_");
}

export function NotebookEditor({
  materialId,
  title,
  initialHtml,
}: {
  materialId: string;
  title: string;
  initialHtml: string;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Underline,
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder: "Start building your notebook...",
      }),
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        class:
          "min-h-[680px] rounded-b-2xl bg-[color:var(--panel-strong)] px-8 py-10 text-[color:var(--foreground)] outline-none sm:px-10",
      },
    },
  });

  useEffect(() => {
    if (!editor) {
      return;
    }

    editor.commands.setContent(initialHtml);
  }, [editor, initialHtml, materialId]);

  function saveNotebook() {
    if (!editor) {
      return;
    }

    setError(null);
    setStatus(null);
    const html = editor.getHTML();
    startTransition(() => {
      void fetch(`/api/notebooks/${materialId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "Notebook save failed.");
          }
          setStatus("Saved");
        })
        .catch((saveError: unknown) => {
          setError(saveError instanceof Error ? saveError.message : "Notebook save failed.");
        });
    });
  }

  function exportDocx() {
    if (!editor) {
      return;
    }

    setError(null);
    setStatus(null);
    const html = editor.getHTML();
    startTransition(() => {
      void fetch(`/api/notebooks/${materialId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, html }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "Notebook export failed.");
          }
          return response.blob();
        })
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = `${safeFileName(title)}_notebook.docx`;
          anchor.click();
          URL.revokeObjectURL(url);
          setStatus("Exported .docx");
        })
        .catch((exportError: unknown) => {
          setError(exportError instanceof Error ? exportError.message : "Notebook export failed.");
        });
    });
  }

  const buttons = [
    {
      label: "H1",
      icon: Heading1,
      active: editor?.isActive("heading", { level: 1 }) ?? false,
      onClick: () => editor?.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      label: "H2",
      icon: Heading2,
      active: editor?.isActive("heading", { level: 2 }) ?? false,
      onClick: () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "Bold",
      icon: Bold,
      active: editor?.isActive("bold") ?? false,
      onClick: () => editor?.chain().focus().toggleBold().run(),
    },
    {
      label: "Italic",
      icon: Italic,
      active: editor?.isActive("italic") ?? false,
      onClick: () => editor?.chain().focus().toggleItalic().run(),
    },
    {
      label: "Underline",
      icon: UnderlineIcon,
      active: editor?.isActive("underline") ?? false,
      onClick: () => editor?.chain().focus().toggleUnderline().run(),
    },
    {
      label: "Bullets",
      icon: List,
      active: editor?.isActive("bulletList") ?? false,
      onClick: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      label: "Numbers",
      icon: ListOrdered,
      active: editor?.isActive("orderedList") ?? false,
      onClick: () => editor?.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "Left",
      icon: AlignLeft,
      active: editor?.isActive({ textAlign: "left" }) ?? false,
      onClick: () => editor?.chain().focus().setTextAlign("left").run(),
    },
    {
      label: "Center",
      icon: AlignCenter,
      active: editor?.isActive({ textAlign: "center" }) ?? false,
      onClick: () => editor?.chain().focus().setTextAlign("center").run(),
    },
    {
      label: "Right",
      icon: AlignRight,
      active: editor?.isActive({ textAlign: "right" }) ?? false,
      onClick: () => editor?.chain().focus().setTextAlign("right").run(),
    },
  ];

  return (
    <div className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--panel)] p-2">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-3 py-3">
        <div className="flex flex-wrap gap-1">
          {buttons.map((button) => {
            const Icon = button.icon;
            return (
              <button
                key={button.label}
                type="button"
                title={button.label}
                onClick={button.onClick}
                className={`rounded-lg p-2 transition ${
                  button.active
                    ? "bg-[color:var(--accent)] text-white"
                    : "text-[color:var(--muted)] hover:bg-[color:var(--accent-soft)] hover:text-[color:var(--accent)]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={saveNotebook}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--panel-strong)] px-4 py-2 text-sm font-semibold disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            Save
          </button>
          <button
            type="button"
            onClick={exportDocx}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-full bg-[color:var(--accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            Export .docx
          </button>
        </div>
      </div>
      <div className="notebook-prose overflow-hidden rounded-b-xl bg-[color:var(--panel-strong)]">
        <EditorContent editor={editor} />
      </div>
      {status ? <p className="px-3 py-2 text-xs text-[color:var(--accent)]">{status}</p> : null}
      {error ? <p className="px-3 py-2 text-xs text-rose-500">{error}</p> : null}
    </div>
  );
}
