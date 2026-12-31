import { describe, it, expect, vi } from "vitest";
import { render, fireEvent, screen } from "@testing-library/react";
import { LanguageProvider } from "@/providers/LanguageProvider";
import AdminEditorShell from "@/components/admin/AdminEditorShell";
import type { AdminEditorShellProps } from "@/components/admin/AdminEditorShell/types";

/* 좁은 화면의 ⋯ 메뉴 — 상단 바에서 숨긴 보조 동작을 모두 여기서 할 수 있어야 한다 */

const labels = {
  delete: "삭제", deleting: "삭제 중", saving: "저장 중", saveDraft: "임시저장", update: "업데이트", publish: "발행",
  preview: "미리보기", revisionHistory: "저장 기록", revert: "되돌리기", retranslate: "재번역", retranslateDisabled: "번역 키 없음",
};

function openMenu(props: Partial<AdminEditorShellProps> = {}) {
  const { container } = render(
    <LanguageProvider>
      <AdminEditorShell
        backHref="/admin/works" backLabel="작업 목록" editorLang="ko" onEditorLangChange={() => {}}
        isEdit={false} saving={false} deleting={false} published={false}
        onSaveDraft={() => {}} onPublish={() => {}} labels={labels}
        {...props}
      >
        <div />
      </AdminEditorShell>
    </LanguageProvider>,
  );
  const trigger = container.querySelector("[class*='narrowOnly'] button");
  if (trigger) fireEvent.click(trigger);
  return trigger;
}

/* 메뉴는 body 로 옮겨 그린다 — 상단 바에 있는 같은 이름의 단추와 헷갈리지 않게 메뉴 항목만 찾는다 */
const item = (name: string) =>
  screen.getAllByText(name).map((el) => el.closest("button")).find((b) => b && /item/.test(b.className)) as HTMLButtonElement;

describe("편집 화면 ⋯ 메뉴", () => {
  it("미리보기와 되돌리기를 누르면 그 동작을 한다", () => {
    const onPreview = vi.fn();
    const onRevert = vi.fn();
    const trigger = openMenu({ onPreview, onRevert, isDirty: true });
    fireEvent.click(item("미리보기"));
    expect(onPreview).toHaveBeenCalledTimes(1);
    fireEvent.click(trigger!);
    fireEvent.click(item("되돌리기"));
    expect(onRevert).toHaveBeenCalledTimes(1);
  });

  it("저장 기록을 누르면 기록 목록이 열린다", () => {
    openMenu({ revisions: [{ timestamp: 1, title: "첫 판" }] });
    expect(screen.queryByText("첫 판")).toBeNull();
    fireEvent.click(item("저장 기록"));
    expect(screen.getByText("첫 판")).toBeTruthy();
  });

  it("재번역을 누르면 항목 고르기가 열린다", () => {
    const onRetranslate = vi.fn();
    openMenu({ onRetranslate, retranslateOptions: [{ key: "title", label: "제목만" }] });
    fireEvent.click(item("재번역"));
    fireEvent.click(screen.getByText("제목만"));
    expect(onRetranslate).toHaveBeenCalledWith(["title"]);
  });

  it("번역 키가 없으면 이유를 적고 누를 수 없게 한다", () => {
    openMenu({ retranslateDisabled: true, retranslateOptions: [] });
    expect(item("번역 키 없음").disabled).toBe(true);
  });

  it("모을 동작이 없으면 ⋯ 단추도 없다", () => {
    expect(openMenu()).toBeNull();
  });
});
