import { describe, it, expect } from "vitest";
import {
  CONTENT_SUBTAB_KEYS,
  TAB_CONFIG_KEYS,
  getTabForConfigPath,
} from "@/app/admin/(dashboard)/settings/_data/settingsConstants";

/* 배경 음악은 일반 탭과 콘텐츠 > 홈의 푸터에서 함께 고친다 */
describe("푸터의 음원 칸", () => {
  it("콘텐츠 > 홈에서 바꾼 음원도 탭 저장과 변경 감지에 들어간다", () => {
    expect(TAB_CONFIG_KEYS.content).toContain("bgm");
    expect(CONTENT_SUBTAB_KEYS.home).toContain("bgm");
  });

  it("기본값 충돌은 일반 탭 한 곳에만 뜬다", () => {
    expect(getTabForConfigPath("bgm.url")).toBe("general");
  });
});
