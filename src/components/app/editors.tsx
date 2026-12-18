"use client";
import * as React from "react";
import { toast } from "sonner";
import { Eye, Pencil } from "lucide-react";
import { Textarea } from "@/components/ui/input";
import { Markdown } from "./markdown";
import { cn, errorMessage } from "@/lib/utils";

type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * Debounced autosave hook: calls `save` 800 ms after the last change and on unmount/blur.
 * Returns the current local value and status.
 */
export function useAutosave(initial: string, save: (v: string) => Promise<void>, delay = 800) {
  const [value, setValue] = React.useState(initial);
  const [state, setState] = React.useState<SaveState>("idle");
  const last = React.useRef(initial);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = React.useRef(save);
  saveRef.current = save;

  // Sync when the source value changes externally (e.g. loaded later)
  React.useEffect(() => {
    if (initial !== last.current && state !== "saving") {
      setValue(initial);
      last.current = initial;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const flush = React.useCallback(async (v: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (v === last.current) return;
    setState("saving");
    try {
      await saveRef.current(v);
      last.current = v;
      setState("saved");
    } catch (e) {
      setState("error");
      toast.error(`Could not save: ${errorMessage(e)}`);
    }
  }, []);

  const onChange = (v: string) => {
    setValue(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(v), delay);
  };

  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return { value, onChange, flush: () => flush(value), state };
}

export function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "idle") return null;
  const text = { saving: "Saving…", saved: "Saved", error: "Not saved" }[state];
  return <span className={cn("text-[11px]", state === "error" ? "text-danger" : "text-muted-foreground")}>{text}</span>;
}

/** Markdown editor with write / preview toggle and autosave. */
export function MarkdownEditor({
  label,
  value,
  onSave,
  placeholder,
  minRows = 4,
  hint,
}: {
  label?: string;
  value: string;
  onSave: (v: string) => Promise<void>;
  placeholder?: string;
  minRows?: number;
  hint?: string;
}) {
  const { value: v, onChange, flush, state } = useAutosave(value, onSave);
  const [preview, setPreview] = React.useState(false);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        {label ? <span className="text-xs font-medium text-muted-foreground">{label}</span> : <span />}
        <div className="flex items-center gap-2">
          <SaveIndicator state={state} />
          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted cursor-pointer"
          >
            {preview ? <Pencil className="size-3" /> : <Eye className="size-3" />}
            {preview ? "Edit" : "Preview"}
          </button>
        </div>
      </div>
      {preview ? (
        <div className="min-h-20 rounded-md border bg-surface-2 px-3 py-2">
          {v.trim() ? <Markdown>{v}</Markdown> : <p className="text-xs text-muted-foreground">Nothing yet.</p>}
        </div>
      ) : (
        <Textarea
          value={v}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => void flush()}
          placeholder={placeholder}
          rows={minRows}
          className="font-mono text-[13px] leading-relaxed"
        />
      )}
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Lightweight code editor: monospace, tab inserts 4 spaces, line count, autosave. */
export function CodeEditor({ value, onSave, language = "java", rows = 18 }: { value: string; onSave: (v: string) => Promise<void>; language?: string; rows?: number }) {
  const { value: v, onChange, flush, state } = useAutosave(value, onSave, 1200);
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const lines = v.split("\n").length;
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const { selectionStart: s, selectionEnd: en } = el;
      const next = v.slice(0, s) + "    " + v.slice(en);
      onChange(next);
      requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = s + 4; });
    }
  };
  return (
    <div className="overflow-hidden rounded-md border bg-surface-2">
      <div className="flex items-center justify-between border-b px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="font-mono">{language} · {lines} lines</span>
        <SaveIndicator state={state} />
      </div>
      <div className="flex">
        <div aria-hidden className="select-none border-r px-2 py-2 text-right font-mono text-[12px] leading-[1.6] text-muted-foreground/60">
          {Array.from({ length: Math.max(lines, rows) }, (_, i) => <div key={i}>{i + 1}</div>)}
        </div>
        <textarea
          ref={ref}
          value={v}
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => void flush()}
          rows={Math.max(lines, rows)}
          className="w-full resize-none bg-transparent px-3 py-2 font-mono text-[12px] leading-[1.6] outline-none"
          placeholder={`// Write your ${language} solution here`}
        />
      </div>
    </div>
  );
}

export function CodeBlock({ code, className }: { code: string; className?: string }) {
  return (
    <pre className={cn("overflow-x-auto rounded-md border bg-surface-2 p-3 font-mono text-[12px] leading-relaxed scroll-thin", className)}>
      <code>{code}</code>
    </pre>
  );
}
