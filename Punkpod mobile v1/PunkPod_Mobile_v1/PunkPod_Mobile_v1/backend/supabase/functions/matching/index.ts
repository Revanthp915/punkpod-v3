import { json, corsHeaders } from "../_shared/cors.ts";
import { requireUser } from "../_shared/supabase.ts";

type Goal = {
  goal_id: string;
  priority: number;
  study_goals?: { category_id?: string } | { category_id?: string }[] | null;
};
type LanguagePreference = {
  language_code: string;
  proficiency: "beginner" | "intermediate" | "advanced" | "native";
  is_learning: boolean;
};
type Candidate = {
  id: string;
  handle: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  timezone: string;
  profile_study_goals: Goal[] | null;
  profile_language_preferences: LanguagePreference[] | null;
};

const proficiencyWeight: Record<LanguagePreference["proficiency"], number> = {
  beginner: 0.25,
  intermediate: 0.5,
  advanced: 0.75,
  native: 1,
};

function scoreCandidate(
  currentGoals: Set<string>,
  currentLanguages: Map<string, LanguagePreference>,
  currentTimezone: string,
  candidate: Candidate,
) {
  const candidateGoals = new Set(
    (candidate.profile_study_goals ?? []).map((goal) => goal.goal_id),
  );
  const sharedGoalIds = [...candidateGoals].filter((goalId) => currentGoals.has(goalId));
  const candidateLanguages = new Map(
    (candidate.profile_language_preferences ?? []).map((preference) => [preference.language_code, preference]),
  );
  const sharedLanguageCodes = [...candidateLanguages.keys()].filter((code) => currentLanguages.has(code));

  const goalScore = currentGoals.size === 0 ? 0 : sharedGoalIds.length / currentGoals.size;
  const languageScore = currentLanguages.size === 0
    ? 0
    : sharedLanguageCodes.reduce((total, code) => {
      const left = currentLanguages.get(code);
      const right = candidateLanguages.get(code);
      if (!left || !right) return total;
      return total + Math.min(proficiencyWeight[left.proficiency], proficiencyWeight[right.proficiency]);
    }, 0) / currentLanguages.size;
  const timezoneScore = currentTimezone && currentTimezone === candidate.timezone ? 1 : 0;
  const rawScore = goalScore * 0.5 + languageScore * 0.35 + timezoneScore * 0.15;

  return {
    matchScore: Number(rawScore.toFixed(3)),
    sharedGoalIds,
    sharedLanguageCodes,
  };
}

function parseLimit(value: unknown): number {
  const parsed = Number(value ?? 10);
  if (!Number.isFinite(parsed)) return 10;
  return Math.min(25, Math.max(1, Math.floor(parsed)));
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
    const limit = parseLimit(body.limit);
    const requestedLanguage = typeof body.languageCode === "string" ? body.languageCode : null;
    const requestedGoalId = typeof body.goalId === "string" ? body.goalId : null;
    const requestedCategoryId = typeof body.categoryId === "string" ? body.categoryId : null;

    const [{ data: profile, error: profileError }, { data: blocked, error: blockedError }] = await Promise.all([
      supabase
        .from("profiles")
        .select("timezone, profile_study_goals(goal_id, priority, study_goals(category_id)), profile_language_preferences(language_code, proficiency, is_learning)")
        .eq("id", user.id)
        .single(),
      supabase
        .from("profile_blocks")
        .select("blocked_id, blocker_id")
        .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
    ]);

    if (profileError) throw profileError;
    if (blockedError) throw blockedError;

    const excludedIds = new Set<string>([user.id]);
    for (const row of blocked ?? []) {
      if (row.blocker_id === user.id) excludedIds.add(row.blocked_id);
      if (row.blocked_id === user.id) excludedIds.add(row.blocker_id);
    }

    const { data: candidates, error: candidatesError } = await supabase
      .from("profiles")
      .select("id, handle, display_name, bio, avatar_url, timezone, profile_study_goals(goal_id, priority, study_goals(category_id)), profile_language_preferences(language_code, proficiency, is_learning)")
      .eq("is_public", true)
      .neq("id", user.id)
      .limit(100);

    if (candidatesError) throw candidatesError;

    const currentGoals = new Set<string>(
      ((profile?.profile_study_goals ?? []) as Goal[]).map((goal) => goal.goal_id),
    );
    const currentLanguages = new Map<string, LanguagePreference>(
      ((profile?.profile_language_preferences ?? []) as LanguagePreference[])
        .filter((preference) => preference.is_learning)
        .map((preference) => [preference.language_code, preference]),
    );
    const currentTimezone = typeof profile?.timezone === "string" ? profile.timezone : "";

    const matches = ((candidates ?? []) as Candidate[])
      .filter((candidate) => !excludedIds.has(candidate.id))
      .filter((candidate) => {
        if (requestedLanguage) {
          return (candidate.profile_language_preferences ?? []).some(
            (preference) => preference.language_code === requestedLanguage,
          );
        }
        return true;
      })
      .filter((candidate) => {
        if (requestedGoalId && !(candidate.profile_study_goals ?? []).some((goal) => goal.goal_id === requestedGoalId)) {
          return false;
        }
        if (!requestedCategoryId) return true;
        return (candidate.profile_study_goals ?? []).some((goal) => {
          const related = goal.study_goals;
          const categoryIds = Array.isArray(related)
            ? related.map((item) => item.category_id)
            : [related?.category_id];
          return categoryIds.includes(requestedCategoryId);
        });
      })
      .map((candidate) => ({
        ...candidate,
        ...scoreCandidate(currentGoals, currentLanguages, currentTimezone, candidate),
      }))
      .sort((left, right) => right.matchScore - left.matchScore)
      .slice(0, limit);

    return json({ matches, generatedAt: new Date().toISOString() });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("matching failed", error);
    return json({ error: "Unable to generate matches" }, 500);
  }
});
