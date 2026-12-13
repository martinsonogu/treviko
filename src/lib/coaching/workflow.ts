import {
  progressionPlanRequestMessage,
  workoutHistoryRequest,
} from "../coach/workout-history-intent";
import { loadWorkoutEvidence } from "../coach/workout-history";
import "server-only";
import type { AuthContext } from "../auth/session";
import { ApiError } from "../api/http";
import { logPlanDiagnostic, planFailure, planStep } from "./errors";
import { preferenceFingerprint } from "./preferences";
import { includesNutrition, includesTraining, type PlanScope } from "./scope";
import type { UserProfile } from "../profile/schema";
import type { Food, Recipe } from "../nutrition/schema";
import { getProfile } from "../profile/service";
import { profileForCoach } from "../profile/personalisation";
import { getCoachConfig, type CoachConfig } from "../coach/config";
import { workoutRequest } from "../coach/context";
import { preflightScope } from "../coach/scope";
import { safetyMessages } from "../coach/safety";
import { listFoods, listRecipes } from "../nutrition/service";
import { createConversation, getConversation, containsSecret } from "../persistence/conversations";
import { buildCoachHistory } from "../coach/history";
import { acquireSharedRequest, persistentUsageMonitor } from "../persistence/shared-ai";
import { appendCoachTurn } from "../persistence/coach-turn";
import type { WorkoutEvidence } from "../coach/workout-evidence";
import {
  getActivePlan,
  getProfileGuard,
  getProposal,
  storeProposal,
  publishProposal,
} from "./service";
import type { ConversationPreferences } from "./conversation-preferences";
import { latestProposalReference } from "./proposal-reference";
import { hasTargetedSwap, targetedSwap } from "./targeted-swap";
import { generatePlanProposal } from "./generation";
import { validatePlanPayload } from "./validation";
import { getTrainingState } from "../workouts/training-read";
import { workoutBlocks } from "../workouts/eligibility";
import { workoutActionForState, type WorkoutAction } from "../coach/workout-action";

export async function proposePlan(
  context: AuthContext,
  body: {
    message: string;
    conversationId?: string;
    proposalId?: string;
    scope?: PlanScope;
    goal?: UserProfile["goals"][number];
  },
  request: Pick<Request, "signal">,
  admission?: {
    conversationId: string;
    config: CoachConfig;
    conversationPreferences?: ConversationPreferences;
    conversationGoal?: UserProfile["goals"][number];
    workoutEvidence?: WorkoutEvidence;
  },
) {
  if (containsSecret(body))
    throw new ApiError(400, "CREDENTIALS_REJECTED", "Do not submit credentials.");
  const workout = workoutRequest(body.message);
  if (body.scope !== "nutrition_only" && (workout.temporary || workout.profileChange))
    throw new ApiError(
      422,
      "CHANGE_SCOPE",
      "Use Coach for a one-session adjustment or open Profile to change saved preferences.",
    );
  const config = await planStep("configuration", () => admission?.config ?? getCoachConfig());
  let release: (() => Promise<void>) | undefined;
  let createdConversationId: string | undefined;
  let proposalReady = false;
  try {
    // Reuse the existing user/global concurrency and admission controls, including for new plans.
    const savedConversation = body.conversationId
      ? await planStep("conversation", () => getConversation(context, body.conversationId!, 10))
      : null;
    const conversation =
      savedConversation ??
      (await planStep("conversation", () => createConversation(context, "Personal coaching plan")));
    if (!savedConversation) createdConversationId = conversation.id;
    if (admission?.conversationId !== conversation.id)
      release = await planStep("admission", () =>
        acquireSharedRequest(context.userId, conversation.id, config),
      );
    const profileGuard = await planStep("profile", () => getProfileGuard(context));
    const [profile, existing] = await Promise.all([
      planStep("profile", () => getProfile(context)),
      planStep("active_plan", () => getActivePlan(context)),
    ]);
    const reference =
      body.proposalId ??
      (savedConversation ? latestProposalReference(savedConversation.messages) : undefined);
    let pending = null;
    if (reference) {
      try {
        pending = await planStep("pending_proposal", () => getProposal(context, reference));
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404 && !body.proposalId)) throw error;
      }
    }
    const history = savedConversation
      ? buildCoachHistory(savedConversation.messages, body.message)
      : [];
    let workoutEvidence = admission?.workoutEvidence;
    // Both HTTP entry points must ground explicit progress-based requests before generation.
    // Reuse a correctly resolved Coach context; direct callers cannot silently omit it.
    const progressionMessage = progressionPlanRequestMessage(body.message, history);
    if (
      progressionMessage &&
      !preflightScope({ message: body.message, history, profile: profileForCoach(profile) })
    ) {
      const selection = workoutHistoryRequest(progressionMessage, history);
      if (!workoutEvidence?.progression && selection?.progression)
        workoutEvidence = await loadWorkoutEvidence(
          context,
          conversation.id,
          savedConversation?.messages ?? [],
          selection,
          profile.timeZone,
          {
            trainingDays:
              existing?.status === "active" && existing.payload.days.length
                ? existing.payload.days.length
                : profile.trainingDays,
          },
        );
      if (workoutEvidence?.status !== "found" || !workoutEvidence.progression)
        throw new ApiError(
          422,
          "PROGRESSION_EVIDENCE_REQUIRED",
          "I could not obtain the relevant workout progression for this adjustment. Please identify the workouts or review your saved history before retrying. Your active plan has not changed.",
        );
    }
    const preview =
      pending?.status === "pending" &&
      new Date(pending.expires_at).getTime() > Date.now() &&
      pending.base_version === (existing?.version ?? 0)
        ? pending.payload
        : undefined;
    const swapSource = /\bin this proposal\b/i.test(body.message)
      ? preview
      : existing?.payload.days.length
        ? existing.payload
        : preview;
    const swap = body.scope !== "nutrition_only" && hasTargetedSwap(body.message);
    if (swap) {
      const risk = preflightScope({
        message: body.message,
        profile: profileForCoach(profile),
        history,
      });
      if (risk)
        throw new ApiError(
          422,
          "SWAP_UNAVAILABLE",
          "Kivo could not safely process this exercise swap.",
        );
      if (!swapSource?.days.length)
        throw new ApiError(
          422,
          "SWAP_EXERCISE_NOT_FOUND",
          "Open a training programme or pending proposal to swap an exercise.",
        );
    }
    const payload =
      swap && swapSource
        ? targetedSwap(body.message, swapSource, profile)
        : await generatePlanProposal(
            {
              message: body.message,
              scope: body.scope,
              goal: body.goal,
              profile,
              existing,
              conversationPreferences: admission?.conversationPreferences,
              conversationGoal: admission?.conversationGoal,
              proposalUnderReview: preview,
              foods: [],
              recipes: [],
              loadNutrition: async () => {
                const [{ foods }, recipes] = await Promise.all([
                  listFoods(context),
                  listRecipes(context),
                ]);
                return { foods, recipes };
              },
              history,
              workoutEvidence,
            },
            config,
            await planStep("admission", () => persistentUsageMonitor(context.userId, config)),
            AbortSignal.any([request.signal, AbortSignal.timeout(config.requestTimeoutMs)]),
          );
    const proposal = await planStep("persistence", () =>
      storeProposal(
        context,
        payload,
        existing?.version ?? 0,
        preferenceFingerprint(profile),
        profileGuard,
      ),
    );
    proposalReady = true;
    let historySaved = true;
    try {
      const { error } = await appendCoachTurn(
        {
          p_user: context.userId,
          p_conversation: conversation.id,
          p_message: body.message,
          p_reply: `Proposed plan (not active): ${payload.rationale}\nReview proposal ${proposal.id} in the plan preview before confirming.`,
          p_category: "mixed",
          p_status: "ok",
          p_mode: "live",
          p_exercise_ids: [],
        },
        workoutEvidence,
      );
      if (error) throw new ApiError(503, "HISTORY_NOT_SAVED", "Conversation update unavailable.");
    } catch (error) {
      historySaved = false;
      logPlanDiagnostic("history", error, 1, "warning");
    }
    // A valid stored preview can still be reviewed if optional chat synchronisation fails.
    return { proposal, conversationId: conversation.id, historySaved };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logPlanDiagnostic("persistence", error);
    throw planFailure("persistence", error);
  } finally {
    if (release)
      await release().catch((error) => logPlanDiagnostic("cleanup", error, 1, "warning"));
    if (createdConversationId && !proposalReady) {
      try {
        const { error } = await context.db
          .from("coach_conversations")
          .delete()
          .eq("id", createdConversationId)
          .eq("user_id", context.userId);
        if (error)
          logPlanDiagnostic(
            "cleanup",
            new ApiError(503, "EMPTY_CONVERSATION_CLEANUP_FAILED", "Cleanup unavailable."),
            1,
            "warning",
          );
      } catch (error) {
        logPlanDiagnostic("cleanup", error, 1, "warning");
      }
    }
  }
}
export async function confirmPlan(context: AuthContext, proposalId: string) {
  const proposal = await getProposal(context, proposalId);
  async function publishWithNextAction(profile?: UserProfile) {
    const plan = await publishProposal(context, proposalId);
    if (!plan || !includesTraining(proposal.payload.scope)) return plan;
    let workoutAction: WorkoutAction = { kind: "programme" };
    try {
      const saved = profile ?? (await getProfile(context));
      const state = await getTrainingState(
        context,
        {
          plan,
          timeZone: saved.timeZone,
          blocks: workoutBlocks(plan, saved),
        },
        { todayOnly: true },
      );
      if (state.primary.kind === "recovery") workoutAction = { kind: "recovery" };
      else if (state.primary.kind !== "no_plan") workoutAction = workoutActionForState(state);
    } catch {
      // Confirmation was already saved. Keep a usable destination when session lookup fails.
    }
    return { ...plan, workoutAction };
  }

  if (proposal.status === "confirmed") return publishWithNextAction();
  if (proposal.status !== "pending" || new Date(proposal.expires_at).getTime() <= Date.now())
    throw new ApiError(
      409,
      "PROPOSAL_UNAVAILABLE",
      "This proposal expired or was cancelled. Request a fresh one.",
    );
  const [profile, [{ foods }, recipes]] = await Promise.all([
    getProfile(context),
    includesNutrition(proposal.payload.scope)
      ? Promise.all([listFoods(context), listRecipes(context)])
      : Promise.resolve([{ foods: [] as Food[] }, [] as Recipe[]] as [{ foods: Food[] }, Recipe[]]),
  ]);
  if (preferenceFingerprint(profile) !== proposal.preference_fingerprint)
    throw new ApiError(
      409,
      "PREFERENCES_CHANGED",
      "Your preferences changed. Generate a new proposal with your current restrictions.",
    );
  const risk = preflightScope({
    message: "Review my training and meal plan.",
    profile: profileForCoach(profile),
    history: [],
  });
  if (risk?.safety && risk.safety !== "none")
    throw new ApiError(422, "SAFETY_REVIEW", safetyMessages[risk.safety]);
  validatePlanPayload(proposal.payload, profile, foods, recipes);
  return publishWithNextAction(profile);
}
