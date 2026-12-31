"use client";

import { useRef, useState, type ReactNode } from "react";
import { useDepsChanged } from "@/hooks/useDepsChanged";
import {
  Image as ImageIcon,
  Smile,
  Upload,
  ArrowRight,
  Trash2,
  Move,
  ZoomIn,
  ZoomOut,
  Check,
  X,
  Plus,
} from "@/components/icons";
import { useLanguage } from "@/providers/LanguageProvider";
import { isVideoUrl } from "@/lib/isVideoUrl";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Popover from "@/components/ui/Popover";
import EmojiPicker, { EmojiIcon } from "@/components/ui/EmojiPicker";
import styles from "./CoverBanner.module.css";
import Pressable from "@/components/ui/Pressable";
import { ControlSizeScope } from "@/components/ui/controlSize";

interface CoverBannerProps {
  /** 현재 커버 이미지/비디오 URL ("" 면 비어있음) */
  cover: string;
  /** 커버 URL 변경 — "" 전달 시 제거 */
  onCoverChange: (url: string) => void;
  /** 업로드 트리거 — caller 가 파일 선택 후 onCoverChange 로 url 반영 */
  onUpload: () => void;
  /** 페이지 이모지 (native / img:url / icon:id), null 이면 미설정. onEmojiChange 를 주지 않으면 이모지 칸을 그리지 않는다 */
  emoji?: string | null;
  onEmojiChange?: (e: string | null) => void;
  /** 커버 세로 위치 % (object-position, 0~100) — 저장값 */
  position?: number;
  /** 커버 확대 배율 (scale, 1~2.5) — 저장값 */
  zoom?: number;
  /** 위치 조정 저장 시 호출 (DB 반영) — 주지 않으면 위치 조정 단추를 그리지 않는다 */
  onPositionChange?: (position: number) => void;
  onZoomChange?: (zoom: number) => void;
  /** 커버가 없을 때 빈 띠 대신 작은 단추 한 줄로 그린다 — 제목 바로 위에 둔다 */
  compact?: boolean;
  /** compact 줄 끝에 함께 놓는 시작 동작(템플릿 삽입) */
  extraAction?: { label: string; icon: ReactNode; onClick: () => void };
}

/**
 * 커버 배너 + 페이지 이모지.
 * 에디터 콘텐츠 최상단(title 위)에 렌더되어 full-width 배너를 제공.
 * - 컨트롤은 hover 시에만 노출 (subtle).
 * - 커버는 기존 cover_image / image 필드를 그대로 편집 (별도 저장 없음).
 */
export default function CoverBanner({
  cover,
  onCoverChange,
  onUpload,
  emoji,
  onEmojiChange,
  position: positionProp = 50,
  zoom: zoomProp = 1,
  onPositionChange,
  onZoomChange,
  compact = false,
  extraAction,
}: CoverBannerProps) {
  const { t } = useLanguage();
  const [urlDraft, setUrlDraft] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  /* 피커 위치 기준 — 주면 피커가 top layer 로 떠서 아래 편집기 툴바 단추에 가리지 않는다 */
  const emojiBtnRef = useRef<HTMLButtonElement>(null);

  // ── 커버 위치/줌 (드래그 중 로컬 상태, 저장값은 props) ──
  const [position, setPosition] = useState(positionProp); // object-position 세로 % (0~100)
  const [zoom, setZoom] = useState(zoomProp); // scale 배율 (1~2.5)
  const [reposition, setReposition] = useState(false); // 위치 조정 모드 여부
  // 부모 값(prop)이 바뀌면(draft 복원 등) 로컬 상태 동기화 — 단 위치 조정 중(드래그)엔 사용자 입력 보호
  // reposition 은 일부러 비교에서 뺀다 — 드래그를 마쳤다고 부모 값으로 되돌리면 안 된다.
  const coverPropsChanged = useDepsChanged([positionProp, zoomProp]);
  if (coverPropsChanged && !reposition) { setPosition(positionProp); setZoom(zoomProp); }

  // 드래그 추적용 ref (position 백업 + 시작 좌표)
  const dragRef = useRef<{ startY: number; startPos: number } | null>(null);
  // 위치 조정 진입 시점 백업 (취소 시 복원용)
  const backupRef = useRef<{ position: number; zoom: number } | null>(null);

  const ZOOM_MIN = 1;
  const ZOOM_MAX = 2.5;
  const ZOOM_STEP = 0.25;

  const clamp = (v: number, min: number, max: number) =>
    Math.min(max, Math.max(min, v));

  const hasCover = !!cover.trim();

  // 위치 조정 모드 진입 — 취소 대비 현재값 백업
  const enterReposition = () => {
    backupRef.current = { position, zoom };
    setReposition(true);
  };
  // 저장 — 로컬 값을 props(DB)로 반영
  const saveReposition = () => {
    onPositionChange?.(position);
    onZoomChange?.(zoom);
    backupRef.current = null;
    setReposition(false);
    dragRef.current = null;
  };
  // 취소 — 진입 시점 값으로 복원
  const cancelReposition = () => {
    if (backupRef.current) { setPosition(backupRef.current.position); setZoom(backupRef.current.zoom); }
    backupRef.current = null;
    setReposition(false);
    dragRef.current = null;
  };

  // 드래그로 세로 위치 변경 (배너 높이 대비 이동 비율 → position %)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!reposition || !hasCover) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startPos: position };
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const { startY, startPos } = dragRef.current;
    const h = e.currentTarget.clientHeight || 1;
    // 위로 끌면 아래쪽이 보이도록(0→100), 자연스러운 방향: dy 음수 → position 증가
    const deltaPct = ((startY - e.clientY) / h) * 100;
    setPosition(clamp(startPos + deltaPct, 0, 100));
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragRef.current = null;
    }
  };

  const zoomIn = () => setZoom((z) => clamp(z + ZOOM_STEP, ZOOM_MIN, ZOOM_MAX));
  const zoomOut = () => setZoom((z) => clamp(z - ZOOM_STEP, ZOOM_MIN, ZOOM_MAX));

  // 커버 미디어에 적용할 인라인 스타일 (기본값일 때 기존과 동일하게 렌더)
  const mediaStyle: React.CSSProperties = {
    objectFit: "cover",
    objectPosition: `50% ${position}%`,
    transform: `scale(${zoom})`,
    transformOrigin: "center",
  };

  // 커버 변경 / 추가 Popover 내용 — 올리기, 주소 붙여 넣기(입력 안 적용 단추), 지우기
  const applyUrl = (close: () => void) => {
    const url = urlDraft.trim();
    if (!url) return;
    onCoverChange(url);
    setUrlDraft("");
    close();
  };
  /* 커버 패널 — 위: 올리기 · 지우기 한 줄, 아래: 라벨 아래 주소 칸(적용 화살표가 붙은 알약). 메뉴 목록 모양 대신
     편집 화면의 "라벨 아래 값" 결로 짠다 */
  const coverMenu = ({ close }: { close: () => void }) => (
    <div className={styles.menu}>
      <div className={styles.menuActions}>
        <Button
          variant="outline"
          size="sm"
          className={styles.menuBtn}
          icon={<Upload size={14} strokeWidth={2} />}
          onClick={() => { onUpload(); close(); }}
          soundDisabled
        >
          {t("editor.cover.upload")}
        </Button>
        {hasCover && (
          <Button
            variant="outline"
            size="sm"
            tone="danger"
            className={styles.menuBtn}
            icon={<Trash2 size={14} strokeWidth={2} />}
            onClick={() => { onCoverChange(""); close(); }}
            soundDisabled
          >
            {t("editor.cover.remove")}
          </Button>
        )}
      </div>
      <div className={styles.urlField}>
        <span className={styles.urlLabel}>{t("editor.cover.urlLabel")}</span>
        <Input
          variant="capsule"
          size="sm"
          value={urlDraft}
          placeholder="https://"
          onChange={setUrlDraft}
          className={styles.urlInput}
          clearable={false}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) applyUrl(close);
          }}
          trailingAction={{
            icon: <ArrowRight size={14} strokeWidth={2} />,
            onClick: () => applyUrl(close),
            ariaLabel: t("editor.cover.applyUrl"),
            disabled: !urlDraft.trim(),
          }}
        />
      </div>
    </div>
  );

  /* EmojiPicker — 단추 아래 top layer 팝업. 예전의 부모 기준 absolute(z-index 3)는 아래 툴바 단추가 위로 보였다 */
  const emojiPicker = onEmojiChange && (
    <EmojiPicker
      open={emojiOpen}
      getAnchorRect={() => emojiBtnRef.current?.getBoundingClientRect() ?? null}
      onClose={() => setEmojiOpen(false)}
      onSelect={(val) => onEmojiChange(val || null)}
      currentValue={emoji ?? undefined}
    />
  );

  if (compact && !hasCover) {
    return (
      <div className={styles.compact}>
        {emoji && onEmojiChange && (
          <Pressable noTapScale ref={emojiBtnRef} className={styles.compactEmoji} onClick={() => setEmojiOpen(true)} aria-label={t("editor.cover.changeIcon")} title={t("editor.cover.changeIcon")}>
            <EmojiIcon value={emoji} size={56} />
          </Pressable>
        )}
        <ControlSizeScope size="sm">
          <div className={styles.compactActions}>
            <Popover
              placement="bottom-start"
              variant="solid"
              sheetTitle={t("editor.cover.add")}
              trigger={<Button variant="ghost" soundDisabled className={styles.compactBtn} icon={<ImageIcon size={14} strokeWidth={2} />}>{t("editor.cover.add")}</Button>}
            >
              {coverMenu}
            </Popover>
            {!emoji && onEmojiChange && (
              <Button ref={emojiBtnRef} variant="ghost" soundDisabled className={styles.compactBtn} icon={<Smile size={14} strokeWidth={2} />} onClick={() => setEmojiOpen(true)}>
                {t("editor.cover.addIcon")}
              </Button>
            )}
            {extraAction && (
              <Button variant="ghost" soundDisabled className={styles.compactBtn} icon={extraAction.icon} onClick={extraAction.onClick}>
                {extraAction.label}
              </Button>
            )}
          </div>
        </ControlSizeScope>
        {emojiPicker}
      </div>
    );
  }

  return (
    /* 커버가 없으면 "커버 추가" 단추를 늘 보인다 — 빈 띠 위에 hover 해야만 나타나면 찾을 수 없다 */
    <div className={`${styles.wrap}${reposition ? ` ${styles.wrapRepositioning}` : ""}${hasCover ? "" : ` ${styles.wrapEmpty}`}`}>
      {/* ── 커버 배너 ── */}
      <div
        className={`${styles.banner}${hasCover ? "" : ` ${styles.bannerEmpty}`}${
          reposition ? ` ${styles.bannerRepositioning}` : ""
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {/* key 를 주소로 — 커버를 바꾸면 요소를 새로 만든다. 사파리는 mask 가 걸린 배너 안의 <img> 가 src 만
            바뀌면 다시 그리지 않아, 새 커버를 올려도 예전 그림이 남았다 */}
        {hasCover &&
          (isVideoUrl(cover) ? (
            <video
              key={cover}
              className={styles.media}
              style={mediaStyle}
              src={cover}
              muted
              playsInline
              autoPlay
              loop
              preload="metadata"
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={cover}
              className={styles.media}
              style={mediaStyle}
              src={cover}
              alt={t("editor.cover.label")}
              draggable={false}
            />
          ))}

        {/* 위치 조정 모드 안내 힌트 */}
        {reposition && (
          <div className={styles.repositionHint}>{t("editor.cover.repositionHint")}</div>
        )}

      </div>

      {/* ── 커버 단추 (오른쪽 아래, hover · 빈 커버면 늘) ──
          배너 밖에 둔다 — 배너는 아래로 흐려지는 mask 를 쓰는데, mask 가 걸린 조상 안에서는 backdrop-filter 가
          보이지 않는다. 유리판 알약 하나에 단추를 모아 밝은 커버 · 어두운 커버 어디서나 읽히게 한다.
          단추는 작은 높이(sm)로 묶는다 — 편집 화면 전체의 md 범위를 여기서만 줄인다 */}
      <div className={styles.controls}>
        <ControlSizeScope size="sm">
          {reposition ? (
            /* ── 위치 조정 모드: 줌 +/− + 저장/취소 ── */
            <>
              <Button
                variant="ghost"
                shape="circle"
                soundDisabled
                className={`${styles.ctrlBtn} ${styles.ctrlBtnIcon}`}
                icon={<ZoomOut size={14} strokeWidth={2} />}
                onClick={zoomOut}
                disabled={zoom <= ZOOM_MIN}
                title={t("editor.cover.zoomOut")}
              />
              <Button
                variant="ghost"
                shape="circle"
                soundDisabled
                className={`${styles.ctrlBtn} ${styles.ctrlBtnIcon}`}
                icon={<ZoomIn size={14} strokeWidth={2} />}
                onClick={zoomIn}
                disabled={zoom >= ZOOM_MAX}
                title={t("editor.cover.zoomIn")}
              />
              <Button
                variant="ghost"
                shape="capsule"
                soundDisabled
                className={`${styles.ctrlBtn} ${styles.ctrlBtnPrimary}`}
                icon={<Check size={14} strokeWidth={2} />}
                onClick={saveReposition}
              >
                {t("editor.cover.savePosition")}
              </Button>
              <Button
                variant="ghost"
                shape="capsule"
                soundDisabled
                className={styles.ctrlBtn}
                icon={<X size={14} strokeWidth={2} />}
                onClick={cancelReposition}
              >
                {t("editor.cover.cancel")}
              </Button>
            </>
          ) : (
            /* ── 기본 컨트롤 ── */
            <>
              <Popover
                placement="bottom-end"
                /* 불투명 패널 — 반투명(glass)이면 뒤의 상단 막대 단추가 비쳐 겹쳐 보였다. 여백은 패널 안(.menu)이 맡는다 */
                variant="solid"
                sheetTitle={hasCover ? t("editor.cover.change") : t("editor.cover.add")}
                trigger={
                  <Button
                    variant="ghost"
                    shape="capsule"
                    soundDisabled
                    className={styles.ctrlBtn}
                    icon={<ImageIcon size={14} strokeWidth={2} />}
                  >
                    {hasCover ? t("editor.cover.change") : t("editor.cover.add")}
                  </Button>
                }
              >
                {coverMenu}
              </Popover>

              {/* 커버가 있을 때만 위치 조정 진입 */}
              {hasCover && onPositionChange && (
                <Button
                  variant="ghost"
                  shape="capsule"
                  soundDisabled
                  className={styles.ctrlBtn}
                  icon={<Move size={14} strokeWidth={2} />}
                  onClick={enterReposition}
                >
                  {t("editor.cover.reposition")}
                </Button>
              )}
            </>
          )}
        </ControlSizeScope>
      </div>

      {/* ── 페이지 이모지 ── */}
      {onEmojiChange && (
      <div className={`${styles.emojiRow}${hasCover ? "" : ` ${styles.emojiRowNoCover}`}`}>
        <div className={styles.emojiAnchor}>
          {/* 단일 버튼 — emoji 유무에 따라 내용만 바뀌도록(엘리먼트 유지) 해서
              active→normal frost transition 이 끊기지 않게 */}
          <Pressable noTapScale
            ref={emojiBtnRef}
            className={`${styles.emojiBtn}${emoji ? "" : ` ${styles.addEmojiBtn}`}${
              hasCover ? ` ${styles.emojiBtnOverlay}` : ""
            }${emojiOpen ? ` ${styles.emojiBtnActive}` : ""}`}
            onClick={() => setEmojiOpen(true)}
            title={emoji ? t("editor.cover.changeIcon") : t("editor.cover.addIcon")}
          >
            {emoji ? (
              <EmojiIcon value={emoji} size={56} />
            ) : (
              <>
                <Smile size={32} strokeWidth={1.75} />
                <span className={styles.addPlusBadge}>
                  <Plus size={13} strokeWidth={3} />
                </span>
              </>
            )}
          </Pressable>

          {emojiPicker}
        </div>
      </div>
      )}
    </div>
  );
}
