import { describe, it, expect } from "vitest";
import {
  CONTENT_SUBTAB_KEYS,
  TAB_CONFIG_KEYS,
  getContentSubTabForKey,
  getTabForConfigPath,
} from "@/app/admin/(dashboard)/settings/_data/settingsConstants";

/* 배경 음악은 콘텐츠 > HOME 의 푸터에서만 고친다. 탭 저장과 충돌 알림도 그 탭이 맡아야 한다 */
describe("푸터의 음원 칸", () => {
  it("콘텐츠 > HOME 의 탭 저장과 변경 감지에 들어간다", () => {
    expect(TAB_CONFIG_KEYS.content).toContain("bgm");
    expect(CONTENT_SUBTAB_KEYS.home).toContain("bgm");
    expect(TAB_CONFIG_KEYS.general).not.toContain("bgm");
  });

  it("기본값 충돌이 칸이 있는 탭에 뜬다", () => {
    expect(getTabForConfigPath("bgm.url")).toBe("content");
    expect(getContentSubTabForKey("bgm")).toBe("home");
  });
});
