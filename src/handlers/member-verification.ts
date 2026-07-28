import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { appendLog, configFor } from "../moderation-helpers.js";
import { cancelVerification, loadMember, saveMember, scheduleVerification, type Member } from "../moderation-store.js";
import { now } from "../time.js";

const composer = new Composer<Ctx>();

composer.on("chat_join_request", async (ctx) => {
  try {
    await ctx.api.approveChatJoinRequest(ctx.chat.id, ctx.chatJoinRequest.from.id);
  } catch {
    await ctx.reply("Couldn’t approve that join request. Check the bot’s group permissions.");
  }
});

composer.on("message:new_chat_members", async (ctx) => {
  const config = await configFor(ctx);
  if (!config || !ctx.message.new_chat_members) return;
  for (const joined of ctx.message.new_chat_members) {
    if (joined.is_bot) continue;
    const joinedAt = now().getTime();
    const member: Member = { user_id: joined.id, join_time: joinedAt, account_age: null, verified: false, trusted: false, recent_messages: [] };
    await saveMember(ctx, member);
    await scheduleVerification(ctx, member, joinedAt + 5 * 60 * 1000);
    await ctx.reply(`${config.welcome_message}\n\n${config.rules_text}\n\nTap Verify within five minutes to stay in the group.`, {
      reply_markup: inlineKeyboard([[inlineButton("Verify", "verification:self")]]),
    });
  }
});

// A member who leaves has no verification to complete. Removing the timer also
// prevents a later timeout from trying to remove someone who is already gone.
composer.on("chat_member", async (ctx) => {
  const update = ctx.chatMember;
  const wasPresent = update.old_chat_member.status !== "left" && update.old_chat_member.status !== "kicked";
  const isGone = update.new_chat_member.status === "left" || update.new_chat_member.status === "kicked";
  if (wasPresent && isGone) await cancelVerification(ctx, update.new_chat_member.user.id);
});

composer.callbackQuery("verification:self", async (ctx) => {
  await ctx.answerCallbackQuery();
  const userId = ctx.from?.id;
  if (!userId) return;
  const member = await loadMember(ctx, userId);
  const config = await configFor(ctx);
  if (!member || !config) {
    await ctx.reply("Your verification isn’t available here. Ask a group admin for help.");
    return;
  }
  member.verified = true;
  await saveMember(ctx, member);
  await cancelVerification(ctx, userId);
  await appendLog(ctx, config, { timestamp: now().getTime(), actor: userId, target: userId, action_type: "approved", reason: "Member completed verification.", source: "verification" });
  await ctx.reply("You’re verified. Welcome to the group.");
});

export default composer;
