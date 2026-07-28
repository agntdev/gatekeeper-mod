import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { registerMainMenuItem, inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { cancelVerification, loadMember, saveMember } from "../moderation-store.js";
import { appendLog, configFor, parseUserId, requireAdmin, resetFlow } from "../moderation-helpers.js";
import { now } from "../time.js";

registerMainMenuItem({ label: "Approve members", data: "moderation:approve", order: 10 });
const composer = new Composer<Ctx>();

composer.callbackQuery("moderation:approve", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  ctx.session.step = "approve_target";
  await ctx.reply("Send the pending member’s numeric Telegram ID, or tap Cancel.", {
    reply_markup: inlineKeyboard([[inlineButton("Cancel", "flow:cancel")]]),
  });
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step !== "approve_target") return next();
  const userId = parseUserId(ctx.message.text);
  if (!userId) {
    await ctx.reply("That isn’t a valid member ID. Send the number from Telegram, or tap Cancel.");
    return;
  }
  if (!(await requireAdmin(ctx))) return;
  const member = await loadMember(ctx, userId);
  if (!member) {
    resetFlow(ctx);
    await ctx.reply("No pending member was found for that ID.");
    return;
  }
  ctx.session.targetUserId = userId;
  await ctx.reply("Approve this pending member?", {
    reply_markup: inlineKeyboard([[inlineButton("Approve", "approve:yes"), inlineButton("Cancel", "flow:cancel")]]),
  });
});

composer.callbackQuery("approve:yes", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  const userId = ctx.session.targetUserId;
  if (!userId) {
    await ctx.reply("That approval has expired. Open Approve members and try again.");
    return;
  }
  const member = await loadMember(ctx, userId);
  const config = await configFor(ctx);
  if (!member || !config) {
    resetFlow(ctx);
    await ctx.reply("Couldn’t find that pending member. Try again.");
    return;
  }
  member.verified = true;
  await saveMember(ctx, member);
  await cancelVerification(ctx, userId);
  await appendLog(ctx, config, { timestamp: now().getTime(), actor: ctx.from!.id, target: userId, action_type: "approved", reason: "Membership approved by an admin.", source: "admin" });
  resetFlow(ctx);
  await ctx.reply("The member is verified and can stay in the group.");
});

composer.callbackQuery("flow:cancel", async (ctx) => {
  await ctx.answerCallbackQuery();
  resetFlow(ctx);
  await ctx.reply("Cancelled. Tap /start when you’re ready.");
});

export default composer;
