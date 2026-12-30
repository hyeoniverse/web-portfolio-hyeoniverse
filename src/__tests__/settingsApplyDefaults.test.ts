// @vitest-environment node
import { describe, it, expect } from "vitest";
import { buildDeltaPayload, keepPendingDefaults, pendingAfterSave, setByPath } from "@/lib/settingsDelta";
import { detectConflicts } from "@/app/admin/(dashboard)/settings/_data/settingsConstants";

/** 기본값이 바뀐 항목 가운데 고른 것만 반영하고, 나머지는 계속 알려야 한다 */
describe("기본값이 바뀐 항목 반영", () => {
  const defaults = { footer: { title: "새 곡", url: "new" }, comments: { giscus: { repo: "new/repo", theme: "light" } } };
  const oldDefaults = { footer: { title: "옛 곡", url: "old" }, comments: { giscus: { repo: "old/repo" } } };
  const stored = { footer: { title: "내 곡", url: "mine" }, comments: { giscus: { repo: "my/repo", theme: "dark" } } };
  const conflicts = detectConflicts(stored, oldDefaults, defaults);

  const apply = (path: string) => {
    const picked = conflicts.find((c) => c.path === path)!;
    const payload = buildDeltaPayload(stored, setByPath(stored, path, picked.codeDefault), defaults, [path]);
    return { ...payload, savedDefaults: keepPendingDefaults(payload.savedDefaults, conflicts.filter((c) => c !== picked)) };
  };

  it("고르지 않은 항목은 저장한 뒤에도 다시 감지된다", () => {
    const { delta, savedDefaults } = apply("footer.url");
    expect(delta.footer).toEqual({ title: "내 곡" });
    expect(detectConflicts(delta, savedDefaults, defaults).map((c) => c.path)).toEqual(["footer.title", "comments.giscus.repo"]);
  });

  it("깊은 항목을 반영해도 같은 묶음의 다른 값은 그대로다", () => {
    expect(apply("comments.giscus.repo").delta.comments).toEqual({ giscus: { theme: "dark" } });
  });

  const save = (path: string, value: unknown) => {
    const next = setByPath(stored, path, value);
    const payload = buildDeltaPayload(stored, next, defaults, [path.split(".")[0]]);
    const savedDefaults = keepPendingDefaults(payload.savedDefaults, pendingAfterSave(conflicts, stored, next));
    return detectConflicts(payload.delta, savedDefaults, defaults).map((c) => c.path);
  };

  it("같은 섹션의 다른 칸을 저장해도 알림이 남는다", () => {
    expect(save("comments.giscus.theme", "blue")).toEqual(["footer.title", "footer.url", "comments.giscus.repo"]);
  });

  it("값을 직접 고쳐 저장한 항목은 알림에서 빠진다", () => {
    expect(save("footer.title", "고친 곡")).toEqual(["footer.url", "comments.giscus.repo"]);
  });
});
