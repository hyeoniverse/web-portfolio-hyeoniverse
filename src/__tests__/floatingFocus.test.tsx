import { afterEach, describe, it, expect } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/providers/LanguageProvider";
import Popover from "@/components/ui/Popover";
import { rememberFocus } from "@/lib/focusScope";

/* 메뉴는 body 끝에 그려진다. 초점을 옮기지 않으면 키보드로 연 메뉴를 바로 쓸 수 없고 Tab 이 뒤 화면으로 간다 */

function openMenu(detail: number) {
  render(
    <LanguageProvider>
      <Popover trigger={<button type="button">열기</button>}>
        {({ close }) => (<><button type="button" onClick={close}>첫째</button><button type="button">둘째</button></>)}
      </Popover>
      <button type="button">뒤 화면</button>
    </LanguageProvider>,
  );
  const trigger = screen.getByText("열기");
  act(() => trigger.focus());
  fireEvent.click(trigger, { detail });
  return trigger;
}

afterEach(() => { cleanup(); document.body.innerHTML = ""; });

describe("공용 Popover 의 초점", () => {
  it("키보드로 열면 첫 항목으로 들어가고 Esc 로 닫으면 연 단추로 돌아온다", async () => {
    const trigger = openMenu(0);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText("첫째")));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("마지막 항목에서 Tab, 첫 항목에서 Shift+Tab 은 안에서 돈다", async () => {
    openMenu(0);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText("첫째")));
    fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(screen.getByText("둘째"));
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByText("첫째"));
  });

  it("마우스로 열면 초점을 옮기지 않는다", async () => {
    const trigger = openMenu(1);
    await new Promise((r) => requestAnimationFrame(r));
    expect(document.activeElement).toBe(trigger);
  });
});

describe("rememberFocus", () => {
  it("연 단추가 지워졌으면 가장 가까이 남은 것으로 간다", () => {
    document.body.innerHTML = `<div id="field"><ol><li id="row"><button id="del"></button></li></ol><button id="add"></button></div>`;
    const $ = (id: string) => document.getElementById(id)!;
    $("del").focus();
    const restore = rememberFocus();
    $("row").remove();
    restore();
    expect(document.activeElement).toBe($("add"));
  });

  it("그사이 다른 칸으로 옮겼으면 빼앗지 않는다", () => {
    document.body.innerHTML = `<button id="a"></button><button id="b"></button>`;
    document.getElementById("a")!.focus();
    const restore = rememberFocus();
    document.getElementById("b")!.focus();
    restore();
    expect(document.activeElement!.id).toBe("b");
  });
});
