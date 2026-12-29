"use client";

import { useLangBadge } from "@/hooks/useSourceBadge";
import { useState, useRef, useMemo, useCallback, useId } from "react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Image from "next/image";
import { ExternalLink, Volume2, HelpCircle, Upload, GripDotsIcon } from "@/components/icons";
import type { SiteConfigData } from "@/config/site.config";
import ColorPicker from "@/components/ui/ColorPicker";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import HighlightInput from "@/components/ui/HighlightInput";
import Textarea, { type MaxHintPreset } from "@/components/ui/Textarea";
import Tooltip from "@/components/ui/Tooltip";
import { uploadFile, uploadResume } from "@/lib/adminUpload";
import { errorText } from "@/lib/apiError";
import { showToast } from "@/stores/toastStore";
import { useLanguage } from "@/providers/LanguageProvider";
import shared from "../Settings.module.css";
import local from "./SettingsFormFields.module.css";
import Pressable from "@/components/ui/Pressable";
const styles = { ...shared, ...local };

/* ── FieldHelp — 라벨 옆 ? 아이콘 + Tooltip. 필드 값·옵션 설명용 (raw label/Switch 케이스도 재사용). ── */
export function FieldHelp({ content }: { content: React.ReactNode }) {
  const { t } = useLanguage();
  return (
    <Tooltip content={content} placement="top">
      <span className={styles.fieldHelp} role="button" tabIndex={0} aria-label={t("admin.settings.description")}>
        <HelpCircle size={13} />
      </span>
    </Tooltip>
  );
}

/* ── FieldCounter — n / max. count 숫자만 상태별 색상 (warn / over). 슬래시·max 는 tertiary. ── */
function _FieldCounter({ value, hintNum }: { value: number; hintNum: number }) {
  const over = value > hintNum;
  const warn = !over && value >= hintNum * 0.8;
  return (
    <span className={styles.fieldCounter} aria-live="polite">
      <span className={over ? styles.fieldCounterOver : warn ? styles.fieldCounterWarn : undefined}>{value}</span>
      {" / "}{hintNum}
    </span>
  );
}

/* ── Field ── */

interface FieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
  hint?: string;
  labelInline?: boolean;
  required?: boolean;
  /**
   * 자동완성 후보. 자유 입력은 그대로 두되 이미 쓰인 값을 제안한다 —
   * 같은 뜻을 서로 다르게 적는 것("서울" / "Seoul" / "서울특별시")을 줄이는 용도다.
   * 목록에 없는 값도 그대로 입력된다(datalist 는 강제하지 않는다).
   */
  suggestions?: string[];
  /**
   * 칸이 비어 있을 때 Tab 을 누르면 넣을 값 — 영어 칸이 대신 보여 주는 한국어 값처럼 placeholder 가 예시가 아니라
   * "비워 두면 이 값" 일 때만 준다. 채운 뒤에는 포커스를 옮기지 않아 이어서 고칠 수 있다(한 번 더 Tab 이면 다음 칸).
   */
  tabFill?: string;
  /** 언어 배지 — label 옆에 capsule 형태로 표시 (예: "KO" / "EN") */
  langBadge?: "ko" | "en";
  /** Soft 글자수 권장 한도 — 카운터 표시, 80% 부터 warning, 100% 초과 시 over.
   *  - 명시 안 하면 default: multiline=300 / single-line=100 (admin/settings 전반 자동 counter)
   *  - null 명시 → counter 미표시 (URL/email 등 자유 입력) */
  maxHint?: number | MaxHintPreset | null;
  /** Hard 글자수 상한 — 입력/붙여넣기 단계에서 잘라 근본 차단 (single-line 에만 적용). maxHint 와 별개. */
  maxLength?: number;
  /** 라벨 옆 ? 툴팁 내용 — 있으면 FieldHelp 렌더 (additive, 없으면 기존과 동일). */
  help?: React.ReactNode;
  /** 단일행 입력칸(counter 없는 Input)에 얹는 클래스. 자동으로 채운 값을 옅게 보이게 하는 데 쓴다 */
  inputClassName?: string;
  /** 같은 입력칸의 포커스 들고 나감 — 편집 중에는 자동값 대신 적은 값을 보여주는 칸에서 쓴다 */
  onFocus?: () => void;
  onBlur?: () => void;
}

const MAX_HINT_PRESETS: Record<MaxHintPreset, number> = {
  short: 200,
  basic: 500,
  long: 2000,
};
const DEFAULT_MAX_HINT_SINGLE = 100;
const DEFAULT_MAX_HINT_MULTI = 300;

function resolveMaxHint(v: number | MaxHintPreset | undefined | null, multiline: boolean): number | undefined {
  if (v === null) return undefined; // 명시적 opt-out
  if (v === undefined) return multiline ? DEFAULT_MAX_HINT_MULTI : DEFAULT_MAX_HINT_SINGLE;
  return typeof v === "string" ? MAX_HINT_PRESETS[v] : v;
}

/** input·textarea 는 selection 으로, contenteditable(HighlightInput·편집형 Textarea)은 Range 로 커서를 끝에 둔다 */
function placeCaretAtEnd(el: HTMLElement) {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const end = el.value.length;
    el.setSelectionRange(end, end);
    return;
  }
  const editable = el.isContentEditable ? el : el.querySelector<HTMLElement>("[contenteditable]");
  if (!editable) return;
  const range = document.createRange();
  range.selectNodeContents(editable);
  range.collapse(false);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

export default function Field({ label, value, onChange, multiline, placeholder, hint, labelInline, required, langBadge, maxHint, maxLength, help, suggestions, inputClassName, onFocus, onBlur, tabFill }: FieldProps) {
  const badgeOf = useLangBadge();
  const { t } = useLanguage();
  const listId = useId();
  /* 라벨은 텍스트만 담고 입력칸은 형제라 htmlFor 로 연결한다 — 안 하면 스크린리더가 필드 이름을 못 읽는다 */
  const fieldId = useId();
  const options = suggestions?.filter(Boolean) ?? [];
  const badgeStr = langBadge ? badgeOf(langBadge) : undefined;
  const hintNum = resolveMaxHint(maxHint, !!multiline);
  /* langBadge 는 입력칸·여러 줄 칸 모두 칸 안 배지로(여러 줄 칸은 오른쪽 위, 입력 중엔 숨김) */
  const control = multiline ? (
        <Textarea id={fieldId} size="md" value={value} onChange={onChange} placeholder={placeholder} maxHint={hintNum} inlineLabel={badgeStr} />
      ) : hintNum != null ? (
        /* HighlightInput 은 role="textbox" div 라 htmlFor 로 안 묶인다 — aria-labelledby 로 라벨을 가리킨다 */
        <HighlightInput
          id={fieldId}
          ariaLabelledby={`${fieldId}-label`}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          inlineLabel={badgeStr}
          maxHint={hintNum}
          maxLength={maxLength}
        />
      ) : (
        <>
          <Input
            id={fieldId}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            inlineLabel={badgeStr}
            className={inputClassName}
            onFocus={onFocus}
            onBlur={onBlur}
            list={options.length > 0 ? listId : undefined}
          />
          {options.length > 0 && (
            <datalist id={listId}>
              {options.map((o) => <option key={o} value={o} />)}
            </datalist>
          )}
        </>
      );
  return (
    <div
      className={`${styles.fieldRow} ${labelInline ? styles.fieldRowInline : ""}`}
      onKeyDownCapture={tabFill ? (e) => {
        if (e.key !== "Tab" || e.shiftKey || e.nativeEvent.isComposing || value !== "") return;
        e.preventDefault();
        onChange(tabFill);
        /* 채운 뒤 커서를 글 끝으로 — 값이 그려진 다음 프레임에 옮긴다 */
        const target = e.target as HTMLElement;
        requestAnimationFrame(() => placeCaretAtEnd(target));
      } : undefined}
    >
      <label className={styles.fieldLabel} htmlFor={fieldId}>
        <span className={styles.fieldLabelText} id={`${fieldId}-label`}>
          {label}
          {required && <span className={styles.fieldRequiredDot} role="img" aria-label={t("admin.common.required")} />}
          {help && <FieldHelp content={help} />}
        </span>
        {hint && <span className={styles.fieldLabelHint}>{hint}</span>}
      </label>
      {control}
    </div>
  );
}

/* ── ColorField ── */

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
}

export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const { t } = useLanguage();
  return (
    <div className={styles.fieldRow}>
      <label className={styles.fieldLabel}>{label}</label>
      <ColorPicker value={value} onChange={(c) => onChange(c.hex)}>
        {({ open, toggle }) => (
          <span className={styles.colorField}>
            <Pressable
              className={styles.colorPicker}
              style={{ background: value }}
              onClick={toggle}
              aria-label={t("admin.settings.colorPickerOpen")}
            />
            <Input
              className={styles.colorInput}
              value={value}
              onChange={onChange}
              maxLength={7}
              onFocus={() => { if (!open) toggle(); }}
            />
          </span>
        )}
      </ColorPicker>
    </div>
  );
}

/* ── UploadField ──
   로고(이미지)·이력서(PDF)·BGM(오디오) 업로드를 하나로 통합. kind 별로 업로드 폴더·
   accept·미리보기 방식만 프리셋에서 갈라진다. (기존 LogoUpload/ResumeUpload/AudioUpload
   세 벌 복제를 대체) */

type UploadKind = "logo" | "resume" | "audio";

interface UploadPreset {
  folder: string;
  accept: string;
  /** image: 썸네일 미리보기 / file: 파일명 링크 */
  preview: "image" | "file";
  /** file 미리보기 링크 앞 아이콘 */
  icon?: React.ReactNode;
  /** URL 에서 파일명을 못 뽑을 때 표시할 기본값 */
  fallbackName?: string;
}

const UPLOAD_PRESETS: Record<UploadKind, UploadPreset> = {
  logo: { folder: "logos", accept: "image/*", preview: "image" },
  resume: { folder: "resume", accept: "application/pdf", preview: "file", icon: <ExternalLink size={14} />, fallbackName: "resume.pdf" },
  audio: { folder: "bgm", accept: "audio/*", preview: "file", icon: <Volume2 size={14} />, fallbackName: "audio.mp3" },
};

interface UploadFieldProps {
  kind: UploadKind;
  label: string;
  url: string;
  uploadLabel: string;
  removeLabel: string;
  onUploaded: (url: string) => void;
  onRemove: () => void;
  hint?: string;
  /** 업로드 이미지 리컬러 색 (config 값, "" = 원본). onTintChange 와 함께 있으면 카드에 색 피커 노출 */
  tint?: string;
  /** 리컬러 색 변경 콜백 — config 에 저장되게 update 로 연결 (저장 표시 뜨게) */
  onTintChange?: (color: string) => void;
  /** 원본 상태에서 피커를 열 때 초기 색 */
  defaultTint?: string;
  /** 리컬러 피커 title, 원본 리셋 라벨 */
  recolorLabel?: string;
  originalLabel?: string;
  /** 미리보기 받침 — 로고가 실제로 쓰일 사이트 테마의 배경을 화면 테마와 무관하게 깐다 */
  previewBg?: "light" | "dark";
  /** 미리보기 틀을 정사각형으로 — 숏로고(favicon · 네비 마크)처럼 정사각 자산 */
  previewSquare?: boolean;
  /** 기본 미리보기 대신 그릴 노드 — favicon 필드는 실제 탭 아이콘 렌더를 하나로 통일해 보여준다 */
  previewNode?: React.ReactNode;
  /** 한 줄 배치 — [미리보기] [이름 · 로고 색] [업로드 · 삭제]. 브랜드처럼 라이트/다크를 위아래로 쌓을 때 */
  compact?: boolean;
}

export function UploadField({ kind, label, url, uploadLabel, removeLabel, onUploaded, onRemove, hint, tint, onTintChange, defaultTint, recolorLabel, originalLabel, previewBg, previewSquare, previewNode, compact = false }: UploadFieldProps) {
  const { folder, accept, preview, icon, fallbackName } = UPLOAD_PRESETS[kind];
  const { t } = useLanguage();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      /* 이력서는 서버 본문 한도(4.5MB)를 넘는 크기까지 받아야 해서 Storage 에 직접 올린다 */
      onUploaded(kind === "resume" ? await uploadResume(file) : await uploadFile(file, folder));
    } catch (err) {
      /* 너무 크거나 형식이 다르면 이유를 알린다 — 예전에는 조용히 삼켜, 골라도 아무 일이 없었다 */
      showToast(errorText(err, t, t("admin.common.uploadFailed")), "error");
    } finally {
      setUploading(false);
    }
  };

  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      accept={accept}
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) handleUpload(file);
        e.target.value = "";
      }}
    />
  );

  // 이미지(로고) — 넓은 dropzone. 클릭/드래그 업로드, 파일 있으면 미리보기 + 교체/삭제.
  if (preview === "image") {
    const openPicker = () => fileRef.current?.click();
    const previewEl = url ? previewNode ?? (
    <div className={`${styles.logoPreview}${previewSquare ? ` ${styles.logoPreviewSquare}` : ""}${previewBg === "dark" ? ` ${styles.logoPreviewOnDark}` : ""}${previewBg === "light" ? ` ${styles.logoPreviewOnLight}` : ""}`}>
      {tint ? (
        /* 숨긴 img 로 원본 비율의 폭을 잡고 그 형태를 mask 로 tint 색 채움 —
           span 100% 채움 방식은 원본과 크기가 달라져 색만 바꿔도 로고가 커졌다 */
        <span
          className={styles.logoPreviewTint}
          style={{ maskImage: `url("${url}")`, WebkitMaskImage: `url("${url}")`, backgroundColor: tint }}
          role="img"
          aria-label={label}
        >
          <Image src={url} alt="" width={120} height={48} unoptimized className={styles.logoPreviewImage} />
        </span>
      ) : (
        <Image src={url} alt={label} width={120} height={48} unoptimized className={styles.logoPreviewImage} />
      )}
    </div>
    ) : null;
    const tintEl = url ? (onTintChange && (
      /* 정체불명 색상원이던 것 — 라벨을 붙이고, 빈 값(원본)은 사선으로 표시,
         기능 설명은 hover 툴팁이 말한다 */
      <Tooltip content={t("admin.settings.logoRecolorHint")} placement="top" delay={250}>
        <div className={styles.logoTintControl}>
          <span className={styles.logoTintLabel}>{recolorLabel}</span>
          <span className={`${styles.logoPreviewColor}${!tint ? ` ${styles.logoPreviewColorEmpty}` : ""}`}>
            <ColorPicker value={tint || defaultTint || "#000000"} onChange={(c) => onTintChange(c.hex)} triggerClassName={styles.logoPreviewColorBtn} />
          </span>
          {tint && (
            <Pressable className={styles.logoTintReset} onClick={() => onTintChange("")}>
              {originalLabel}
            </Pressable>
          )}
        </div>
      </Tooltip>
    )) : null;
    if (compact) {
      return (
        <div
          className={`${styles.logoCompact}${dragOver ? ` ${styles.logoCompactOver}` : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleUpload(file);
          }}
        >
          {previewEl ?? (
            <Pressable className={styles.logoCompactEmpty} onClick={openPicker} aria-label={uploadLabel}>
              <Upload size={16} />
            </Pressable>
          )}
          <div className={styles.logoCompactMeta}>
            <span className={styles.fieldLabel}>{label}</span>
            {tintEl}
          </div>
          <div className={styles.logoActions}>
            <Button variant="outline" onClick={openPicker} loading={uploading}>{uploadLabel}</Button>
            {url && <Button variant="outline" tone="danger" onClick={onRemove}>{removeLabel}</Button>}
          </div>
          {fileInput}
        </div>
      );
    }
    return (
      <div className={styles.fieldRow}>
        {/* 라벨 라인 우측에 업로드/삭제 — 드롭존 안에 두면 카드가 두 줄로 커진다 */}
        <div className={styles.logoLabelRow}>
          <label className={styles.fieldLabel}>
            {label}
            {hint && <span className={styles.fieldLabelHint}>{hint}</span>}
          </label>
          {url && (
            <div className={styles.logoActions}>
              <Button variant="outline" onClick={openPicker} loading={uploading}>
                {uploadLabel}
              </Button>
              <Button variant="outline" tone="danger" onClick={onRemove}>
                {removeLabel}
              </Button>
            </div>
          )}
        </div>
        <div
          className={`${styles.logoDropzone}${dragOver ? ` ${styles.logoDropzoneOver}` : ""}${url ? ` ${styles.logoDropzoneFilled}` : ""}`}
          role="button"
          tabIndex={0}
          onClick={url ? undefined : openPicker}
          onKeyDown={(e) => {
            if (!url && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openPicker(); }
          }}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleUpload(file);
          }}
        >
          {url ? (
            <>
              <div className={styles.logoPreviewRow}>
                {previewEl}
                {tintEl}
              </div>
            </>
          ) : (
            <div className={styles.logoDropzoneEmpty}>
              <Upload size={18} />
              <span className={styles.logoDropzoneHint}>{uploadLabel}</span>
            </div>
          )}
          {fileInput}
        </div>
      </div>
    );
  }

  // 파일(이력서·BGM) — 파일명 링크 + 버튼
  return (
    <div className={styles.fieldRow}>
      <label className={`${styles.fieldLabel} ${styles.fileLabel}`}>
        {label}
        {hint && <span className={styles.fieldLabelHint}>{hint}</span>}
      </label>
      <div className={styles.fileRow}>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className={styles.resumeFile}>
            {icon}
            <span>{decodeURIComponent(url.split("/").pop() ?? fallbackName ?? "")}</span>
          </a>
        )}
        <div className={styles.logoActions}>
          <Button variant="outline" onClick={() => fileRef.current?.click()} loading={uploading}>
            {uploadLabel}
          </Button>
          {url && (
            <Button variant="outline" tone="danger" onClick={onRemove}>
              {removeLabel}
            </Button>
          )}
        </div>
        {fileInput}
      </div>
    </div>
  );
}

export { default as TagField } from "@/components/ui/TagListField";

/* ── ServiceItemsEditor ── */

interface ServiceItemsEditorProps {
  items: SiteConfigData["services"]["items"];
  onChange: (items: SiteConfigData["services"]["items"]) => void;
}

export function ServiceItemsEditor({ items, onChange }: ServiceItemsEditorProps) {
  const { t } = useLanguage();
  const updateItem = (index: number, key: string, value: string) => {
    const next = items.map((item, i) =>
      i === index ? { ...item, [key]: value } : item,
    );
    onChange(next);
  };

  const ids = useMemo(() => items.map((_, i) => `svc-${i}`), [items]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = ids.indexOf(String(active.id));
    const newIdx = ids.indexOf(String(over.id));
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = arrayMove([...items], oldIdx, newIdx).map((item, i) => ({
      ...item,
      num: String(i + 1).padStart(2, "0"),
    }));
    onChange(reordered as typeof items);
  }, [ids, items, onChange]);

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className={styles.serviceItems}>
          {items.map((item, i) => (
            <SortableServiceItem key={ids[i]} id={ids[i]}>
              <SlotNumber value={i + 1} />
              <div className={styles.serviceItemFields}>
                <div className={styles.fieldPair}>
                  <Field label={t("admin.settings.fieldTitle")} langBadge="en" value={item.title} onChange={(v) => updateItem(i, "title", v)} />
                  <Field label={t("admin.settings.fieldTitle")} langBadge="ko" value={item.title_ko} onChange={(v) => updateItem(i, "title_ko", v)} />
                </div>
                <div className={styles.fieldPair}>
                  <Field label={t("admin.settings.fieldDesc")} langBadge="en" value={item.desc} onChange={(v) => updateItem(i, "desc", v)} />
                  <Field label={t("admin.settings.fieldDesc")} langBadge="ko" value={item.desc_ko} onChange={(v) => updateItem(i, "desc_ko", v)} />
                </div>
              </div>
            </SortableServiceItem>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function SortableServiceItem({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`${styles.serviceItem} ${isDragging ? styles.serviceItemDragging : ""}`}
      {...attributes}
    >
      <Pressable className={styles.serviceItemDrag} {...listeners} aria-label="Drag">
        <GripDotsIcon />
      </Pressable>
      {children}
    </div>
  );
}

/* ── Slot machine number animation ── */
function SlotNumber({ value }: { value: number }) {
  const display = String(value).padStart(2, "0");
  return (
    <span className={styles.serviceItemNum}>
      {display.split("").map((digit, i) => (
        <span key={i} className={styles.slotDigit}>
          <span
            className={styles.slotReel}
            style={{ transform: `translateY(-${Number(digit) * 10}%)` }}
          >
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <span key={n} className={styles.slotChar}>{n}</span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
