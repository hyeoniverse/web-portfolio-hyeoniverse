import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AdminDict } from "./_adminDict";
import ReportsList from "@/app/admin/(dashboard)/reports/_components/ReportsList";

/* 신고 목록을 불러오지 못했는데 "신고 내역이 없습니다" 로 보이면 처리할 신고가 없다고 오해한다 */
describe("신고 목록 불러오기 실패", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("빈 목록 대신 오류를 보이고, 다시 시도하면 불러온다", async () => {
    const fetchMock = vi.fn(async () => Response.json({ error: "x" }, { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<AdminDict><ReportsList /></AdminDict>);

    expect((await screen.findByRole("alert")).textContent).toBe("목록을 불러오지 못했습니다");
    expect(screen.queryByText("신고 내역이 없습니다.")).toBeNull();

    fetchMock.mockImplementation(async () => Response.json({ reports: [], pendingCount: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("신고 내역이 없습니다.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("먼저 보낸 요청이 늦게 실패해도 새로 불러온 목록을 덮지 않는다", async () => {
    let failOld = () => {};
    vi.stubGlobal("fetch", vi.fn((url: string) =>
      url.endsWith("status=resolved")
        ? new Promise<Response>((r) => { failOld = () => r(Response.json({ error: "x" }, { status: 500 })); })
        : Promise.resolve(Response.json({ reports: [], pendingCount: 0 }))));
    const { rerender } = render(<AdminDict><ReportsList filter="resolved" /></AdminDict>);
    rerender(<AdminDict><ReportsList filter="all" /></AdminDict>);
    expect(await screen.findByText("신고 내역이 없습니다.")).toBeTruthy();

    await act(async () => { failOld(); });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("신고 내역이 없습니다.")).toBeTruthy();
  });
});
