import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, registerMainMenuItem } from "../toolkit/index.js";
import { appendLog, configFor, parseUserId, requireAdmin, resetFlow } from "../moderation-helpers.js";
import { now } from "../time.js";

registerMainMenuItem({ label: "Moderation actions", data: "moderation:actions", order: 20 });
const composer = new Composer<Ctx>();

function actionMenu() {
  return inlineKeyboard([
    [inlineButton("Warn", "action:warn"), inlineButton("Mute", "action:mute")],
    [inlineButton("Kick", "action:kick"), inlineButton("Ban", "action:ban")],
    [inlineButton("Back to menu", "menu:main")],
  ]);
}

composer.callbackQuery("moderation:actions", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  await ctx.reply("Choose the action you need.", { reply_markup: actionMenu() });
});

composer.callbackQuery(/^(action:warn|action:mute|action:kick|action:ban)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  const action = ctx.callbackQuery.data.slice("action:".length);
  ctx.session.moderationAction = ({ warn: "warned", mute: "muted", kick: "kicked", ban: "banned" } as const)[action as "warn" | "mute" | "kick" | "ban"];
  ctx.session.step = "moderation_target";
  await ctx.reply("Send the member’s numeric Telegram ID, or tap Cancel.", {
    reply_markup: inlineKeyboard([[inlineButton("Cancel", "flow:cancel")]]),
  });
});

composer.command("warn", async (ctx) => {
  if (!(await requireAdmin(ctx))) return;
  const input = ctx.match.trim();
  const space = input.indexOf(" ");
  const target = parseUserId(space < 0 ? input : input.slice(0, space));
  const reason = space < 0 ? "" : input.slice(space + 1).trim();
  if (!target || !reason) {
    await ctx.reply("Use /warn followed by a member ID and a short reason.");
    return;
  }
  ctx.session.targetUserId = target;
  ctx.session.reason = reason.slice(0, 300);
  ctx.session.moderationAction = "warned";
  await ctx.reply("Send this warning?", { reply_markup: inlineKeyboard([[inlineButton("Confirm", "action:confirm"), inlineButton("Cancel", "flow:cancel")]]) });
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step === "moderation_target") {
    const target = parseUserId(ctx.message.text);
    if (!target) {
      await ctx.reply("That isn’t a valid member ID. Send the number, or tap Cancel.");
      return;
    }
    ctx.session.targetUserId = target;
    ctx.session.step = "moderation_reason";
    await ctx.reply("Briefly explain why this action is needed.");
    return;
  }
  if (ctx.session.step === "moderation_reason") {
    const reason = ctx.message.text.trim();
    if (!reason) {
      await ctx.reply("Add a short reason so the action is clear.");
      return;
    }
    ctx.session.reason = reason.slice(0, 300);
    await ctx.reply("Review the action, then confirm it.", { reply_markup: inlineKeyboard([[inlineButton("Confirm", "action:confirm"), inlineButton("Cancel", "flow:cancel")]]) });
    return;
  }
  return next();
});

composer.callbackQuery("action:confirm", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  const target = ctx.session.targetUserId;
  const action = ctx.session.moderationAction;
  const reason = ctx.session.reason;
  const config = await configFor(ctx);
  if (!target || !action || !reason || !config) {
    resetFlow(ctx);
    await ctx.reply("That action has expired. Start again from Moderation actions.");
    return;
  }
  try {
    if (action === "muted") await ctx.api.restrictChatMember(ctx.chat!.id, target, { can_send_messages: false }, { until_date: Math.floor(now().getTime() / 1000) + 3600 });
    if (action === "kicked") await ctx.api.banChatMember(ctx.chat!.id, target);
    if (action === "banned") await ctx.api.banChatMember(ctx.chat!.id, target);
  } catch {
    await ctx.reply("Telegram couldn’t complete that action. Check the bot’s admin permissions and try again.");
    return;
  }
  if (action === "warned") await ctx.reply("A moderator warning has been issued in this group.");
  await appendLog(ctx, config, { timestamp: now().getTime(), actor: ctx.from!.id, target, action_type: action, reason, source: "admin" });
  resetFlow(ctx);
  await ctx.reply(`${action === "warned" ? "Warning" : "Action"} recorded for the member.`);
});

export default composer;
