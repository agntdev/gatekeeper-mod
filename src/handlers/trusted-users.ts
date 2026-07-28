import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, registerMainMenuItem } from "../toolkit/index.js";
import { appendLog, configFor, parseUserId, requireAdmin, resetFlow } from "../moderation-helpers.js";
import { loadMember, saveMember } from "../moderation-store.js";
import { now } from "../time.js";

registerMainMenuItem({ label: "Trusted users", data: "trusted:manage", order: 40 });
const composer = new Composer<Ctx>();

composer.callbackQuery("trusted:manage", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  ctx.session.step = "trust_target";
  await ctx.reply("Send the member’s numeric Telegram ID to add or remove trusted status.", { reply_markup: inlineKeyboard([[inlineButton("Cancel", "flow:cancel")]]) });
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step !== "trust_target") return next();
  const target = parseUserId(ctx.message.text);
  if (!target) {
    await ctx.reply("That isn’t a valid member ID. Send the number, or tap Cancel.");
    return;
  }
  if (!(await requireAdmin(ctx))) return;
  const config = await configFor(ctx);
  if (!config) {
    await ctx.reply("Moderation storage isn’t set up yet.");
    return;
  }
  const member = await loadMember(ctx, target);
  if (!member) {
    resetFlow(ctx);
    await ctx.reply("That member hasn’t joined while GroupGuardian was active.");
    return;
  }
  member.trusted = !member.trusted;
  await saveMember(ctx, member);
  config.trusted_users = member.trusted
    ? [...new Set([...config.trusted_users, target])]
    : config.trusted_users.filter((id) => id !== target);
  await appendLog(ctx, config, { timestamp: now().getTime(), actor: ctx.from!.id, target, action_type: "trusted", reason: member.trusted ? "Trusted status granted by an admin." : "Trusted status removed by an admin.", source: "admin" });
  resetFlow(ctx);
  await ctx.reply(member.trusted ? "Trusted status is on. Spam checks will skip this member." : "Trusted status is off. Normal spam checks now apply.");
});

export default composer;
