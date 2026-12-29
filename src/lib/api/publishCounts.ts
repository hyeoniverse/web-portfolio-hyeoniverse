import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublishCounts } from "@/types/common";

/**
 * 관리 목록 제목 옆에 붙는 전체 · 발행 개수. 검색이나 필터와 상관없이 휴지통을 뺀 전체를 센다.
 * 예약 글은 아직 published=false 라 발행에 들어가지 않는다.
 * 세션 클라이언트를 받으므로 저자에게는 자기 글만 센 값이 간다. 세지 못하면 null.
 */
export async function fetchPublishCounts(
  supabase: SupabaseClient,
  table: "posts" | "works",
): Promise<PublishCounts | null> {
  const countRows = () => supabase.from(table).select("id", { count: "exact", head: true }).is("deleted_at", null);
  const [all, published] = await Promise.all([countRows(), countRows().eq("published", true)]);
  if (all.error || published.error || all.count === null || published.count === null) return null;
  return { total: all.count, published: published.count };
}
