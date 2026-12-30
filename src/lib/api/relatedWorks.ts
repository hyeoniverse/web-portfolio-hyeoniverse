import type { SupabaseClient } from "@supabase/supabase-js";

/** 글에 연결된 작업물을 통째로 바꾼다. 실패하면 오류를 돌려준다. */
export async function replaceRelatedWorks(supabase: SupabaseClient, postId: string, ids: unknown) {
  const workIds = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  const { error: deleteError } = await supabase.from("post_work_relations").delete().eq("post_id", postId);
  if (deleteError || workIds.length === 0) return { workIds, error: deleteError };
  const { error } = await supabase.from("post_work_relations").insert(workIds.map((workId) => ({ post_id: postId, work_id: workId })));
  return { workIds, error };
}
