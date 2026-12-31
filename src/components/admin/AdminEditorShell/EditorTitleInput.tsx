"use client";

import { useLayoutEffect, type RefObject, type TextareaHTMLAttributes } from "react";
import { cn } from "@/utils/cn";
import styles from "./AdminEditorShell.module.css";

interface EditorTitleInputProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value" | "rows"> {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}

/** 글 · 작업물의 제목 칸 — 긴 제목은 줄을 바꿔 다 보이고, 폰에서는 고칠 때만 펼쳐지고 그 밖에는 한 줄로 접힌다 */
export default function EditorTitleInput({ inputRef, value, onChange, invalid, className, ...rest }: EditorTitleInputProps) {
  /* field-sizing 을 모르는 브라우저(파이어폭스)에서는 줄 수만큼 높이를 직접 맞춘다 */
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    const fit = () => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 1}px`; };
    fit();
    /* 폰에서는 제목을 고칠 때만 여러 줄로 펼쳐진다 */
    el.addEventListener("focus", fit);
    el.addEventListener("blur", fit);
    window.addEventListener("resize", fit);
    return () => {
      el.removeEventListener("focus", fit);
      el.removeEventListener("blur", fit);
      window.removeEventListener("resize", fit);
    };
  }, [inputRef, value]);

  return (
    <textarea
      {...rest}
      ref={inputRef}
      className={cn(styles.titleInput, className, invalid && styles.titleInputError)}
      rows={1}
      value={value}
      /* 제목은 한 줄 값이다 — 붙여 넣은 줄바꿈은 빈칸으로 바꾼다 */
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
      onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) e.preventDefault(); }}
      aria-required
      aria-invalid={invalid || undefined}
    />
  );
}
