import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Action } from "./Action";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState("");
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(""), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API が使えない場合は最前面のダイアログ内で選択する。
      const field = document.createElement("textarea");
      field.className = "sr-only";
      field.value = text;
      ref.current?.parentElement?.appendChild(field);
      field.select();
      try {
        if (!document.execCommand("copy")) throw new Error();
      } catch {
        setStatus("コードを選択してコピーしてください");
        return;
      } finally {
        field.remove();
        ref.current?.focus();
      }
    }
    setStatus("コピーしました");
  };

  return (
    <>
      <Action ref={ref} kind="icon" onClick={copy} aria-label={status || label} title={label}>
        {status === "コピーしました" ? <Check size={18} /> : <Copy size={17} />}
      </Action>
      <span role="status" className="text-sm font-medium tracking-normal">{status}</span>
    </>
  );
}
