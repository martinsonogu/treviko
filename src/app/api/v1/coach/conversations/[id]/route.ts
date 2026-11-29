import { preflightScope } from "@/lib/coach/scope";
import { profileForCoach } from "@/lib/profile/personalisation";
import { getProfile } from "@/lib/profile/service";
import { getActivePlan } from "@/lib/coaching/service";
import { workoutRequest } from "@/lib/coach/context";
import { currentWorkout } from "@/lib/coach/current-workout";
import { proposalIdFromMessage } from "@/lib/coaching/proposal-reference";
import { privateRoute, readJson } from "@/lib/api/http";
import {
  getConversation,
  deleteConversation,
  renameConversation,
  conversationSchema,
} from "@/lib/persistence/conversations";
type Context = { params: Promise<{ id: string }> };
export async function GET(r: Request, c: Context) {
  const { id } = await c.params;
  return privateRoute(async (_request, user) => {
    const chat = await getConversation(user, id);
    const reply = chat.messages.at(-1);
    const question = chat.messages.at(-2);
    if (
      reply?.role !== "assistant" ||
      reply.response_status !== "ok" ||
      proposalIdFromMessage(reply.content) ||
      question?.role !== "user"
    )
      return chat;
    const turn = workoutRequest(question.content);
    if (!turn.relevant || turn.temporary || turn.persistent || turn.profileChange) return chat;
    try {
      const [profile, plan] = await Promise.all([getProfile(user), getActivePlan(user)]);
      if (
        preflightScope({
          message: question.content,
          history: [],
          profile: profileForCoach(profile),
        })
      )
        return chat;
      const { action } = await currentWorkout(user, plan, profile, turn);
      return {
        ...chat,
        messages: [...chat.messages.slice(0, -1), { ...reply, current_workout_action: action }],
      };
    } catch {
      return chat;
    }
  })(r);
}
export async function DELETE(r: Request, c: Context) {
  const { id } = await c.params;
  return privateRoute(async (_r, user) => deleteConversation(user, id))(r);
}
export async function PATCH(r: Request, c: Context) {
  const { id } = await c.params;
  return privateRoute(async (r, user) =>
    renameConversation(user, id, (await readJson(r, conversationSchema)).title),
  )(r);
}
