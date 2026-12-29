// @vitest-environment node
import { describe, it, expect, vi } from "vitest";

/** 모듈을 새로 불러오면 탭 번호도 새로 생긴다 — 다른 탭을 흉내 낸다 */
const openTab = async () => {
  vi.resetModules();
  return import("@/lib/settingsBroadcast");
};

describe("설정 저장 알림", () => {
  it("다른 탭만 받고, 저장한 탭은 받지 않는다", async () => {
    const saver = await openTab();
    const other = await openTab();
    const onSaver = vi.fn();
    const onOther = vi.fn();
    const offs = [saver.onSettingsUpdated(onSaver), other.onSettingsUpdated(onOther)];

    saver.notifySettingsUpdated();
    await vi.waitFor(() => expect(onOther).toHaveBeenCalledTimes(1));
    expect(onSaver).not.toHaveBeenCalled();
    offs.forEach((off) => off());
  });
});
