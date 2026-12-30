import { describe, it, expect } from "vitest";
import { createPlateEditor } from "platejs/react";
import { EditorKit } from "@/components/posts/plate/editor-kit";
import { slateToHtml, type SlateNode } from "@/components/posts/plateSerializer";

/* 임베드는 불러와 다시 저장해도 같은 HTML 이어야 한다. 최대 폭(min(100%,550px))을 작성자가 정한 폭으로 읽으면
   다시 저장할 때 크기가 굳는다 */
const save = (el: Record<string, unknown>) => slateToHtml([{ type: "media_embed", children: [{ text: "" }], ...el }] as SlateNode[]);
function roundtrip(html: string): string {
  const editor = createPlateEditor({ plugins: EditorKit, value: [{ type: "p", children: [{ text: "" }] }] as never });
  editor.tf.setValue(editor.api.html.deserialize({ element: html }) as never);
  return slateToHtml(editor.children as SlateNode[]);
}

describe("임베드 왕복", () => {
  it.each([
    [{ url: "https://x.com/me/status/12" }],
    [{ url: "https://soundcloud.com/a/b" }],
    [{ url: "https://www.tiktok.com/@a/video/9", width: 400, align: "right" }],
    [{ url: "https://youtu.be/abc", ytStart: 30, ytLoop: true, ytControls: false }],
    [{ url: "https://www.youtube.com/embed/abc?start=30" }],
    [{ url: "https://www.youtube.com/embed/abc?autoplay=1&start=30", ytAutoplay: false, ytStart: 0 }],
    [{ url: "https://www.google.com/maps/place/N+Seoul+Tower/@37.55,126.98,17z" }],
  ])("%j", (el) => {
    const html = save(el);
    expect(html).toContain("<iframe");
    expect(roundtrip(html)).toContain(html);
  });
});
