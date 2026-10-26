import { json, corsHeaders } from "../_shared/cors.ts";
import { requireUser } from "../_shared/supabase.ts";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type FocusSession = {
  id: string;
  title: string | null;
  status: "planned" | "active" | "completed" | "cancelled";
  started_at: string;
  ended_at: string | null;
  planned_minutes: number;
  actual_seconds: number | null;
  notes: string | null;
  summary: Record<string, unknown>;
};

function buildSummary(session: FocusSession) {
  const actualSeconds = Math.max(0, session.actual_seconds ?? (
    session.ended_at
      ? Math.floor((Date.parse(session.ended_at) - Date.parse(session.started_at)) / 1000)
      : 0
  ));
  const actualMinutes = Math.round((actualSeconds / 60) * 10) / 10;
  const plannedMinutes = session.planned_minutes;
  const completionRatio = plannedMinutes > 0
    ? Number(Math.min(1, actualMinutes / plannedMinutes).toFixed(3))
    : 0;

  return {
    version: 1,
    status: session.status,
    actualSeconds,
    actualMinutes,
    plannedMinutes,
    completionRatio,
    completedPlan: session.status === "completed" && actualMinutes >= plannedMinutes,
    title: session.title,
    hasNotes: Boolean(session.notes?.trim()),
    nextStep: session.status === "completed"
      ? "Choose one small next action while the session is still fresh."
      : "Finish or cancel the session before requesting a final summary.",
    generatedAt: new Date().toISOString(),
  };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json({ error: "Use POST" }, 405);
  }

  try {
    const { supabase, user } = await requireUser(request);
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";

    if (!uuidPattern.test(sessionId)) {
      return json({ error: "sessionId must be a valid UUID" }, 400);
    }

    const { data: session, error: sessionError } = await supabase
      .from("focus_sessions")
      .select("id, title, status, started_at, ended_at, planned_minutes, actual_seconds, notes, summary")
      .eq("id", sessionId)
      .eq("profile_id", user.id)
      .single();

    if (sessionError || !session) {
      return json({ error: "Focus session not found" }, 404);
    }

    const summary = buildSummary(session as FocusSession);
    const { error: updateError } = await supabase
      .from("focus_sessions")
      .update({ summary })
      .eq("id", sessionId)
      .eq("profile_id", user.id);

    if (updateError) throw updateError;

    return json({ sessionId, summary });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("session summary failed", error);
    return json({ error: "Unable to summarize focus session" }, 500);
  }
});
