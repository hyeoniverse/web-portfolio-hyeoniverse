import React, { createContext, forwardRef, useContext, type ButtonHTMLAttributes, type ReactNode } from "react";
import Tooltip from "@/components/ui/Tooltip";
import styles from "../RichTextEditor.module.css";
import Pressable from "@/components/ui/Pressable";

/** 이 안의 도구는 아이콘 옆에 이름을 함께 적는다(＋ 메뉴의 목록) — 같은 도구가 막대에서는 아이콘만, 메뉴에서는 이름까지 보인다 */
export const ToolLabelScope = createContext(false);

// ── Toolbar button with Tooltip ──
type TBtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { tooltip?: ReactNode; active?: boolean; square?: boolean };

const TBtn = forwardRef<HTMLButtonElement, TBtnProps>(function TBtn(
  { tooltip, active, square: squareProp, className, children, ...props },
  ref,
) {
  /* 이름은 tooltip 의 첫 줄이고, 그때 툴팁은 띄우지 않는다 */
  const labeled = useContext(ToolLabelScope);
  const label = labeled && typeof tooltip === "string" ? tooltip.split("\n")[0] : null;
  const square = squareProp && !label;
  const cls = [styles.toolbarBtn, label && styles.toolbarBtnLabeled, active && styles.toolbarBtnActive, square && styles.toolbarBtnSquare, className]
    .filter(Boolean).join(" ");
  /* 아이콘만 있는 버튼은 스크린리더에 읽을 이름이 없다 — 시각 툴팁으로만 쓰던 라벨을
     aria-label 로도 붙인다. 단, 글자(B·H1 등)가 이미 이름이 되는 버튼은 덮지 않는다
     (음성 입력이 보이는 글자와 이름을 맞추도록 — label-content-name-mismatch). 호출부가
     직접 준 aria-label 은 존중한다. 단축키 줄바꿈은 읽기 좋게 쉼표로 바꾼다. */
  const hasTextName = typeof children === "string" || typeof children === "number";
  const ariaLabel =
    (props["aria-label"] as string | undefined) ??
    (!hasTextName && !label && typeof tooltip === "string" ? tooltip.replace(/\n+/g, ", ") : undefined);
  const btn = (
    <Pressable
      ref={ref}
      className={cls}
      onMouseDown={(e) => { e.preventDefault(); props.onMouseDown?.(e as React.MouseEvent<HTMLButtonElement>); }}
      {...props}
      aria-label={ariaLabel}
      aria-pressed={active ? true : undefined}
      style={{ ...props.style, ...(props.disabled ? { opacity: 0.35, cursor: "not-allowed" } : {}) }}
    >
      {label ? <><span className={styles.menuIcon} aria-hidden>{children}</span><span>{label}</span></> : children}
    </Pressable>
  );
  if (!tooltip || label) return btn;
  return <Tooltip content={tooltip} delay={500} placement="top">{btn}</Tooltip>;
});

export default TBtn;
