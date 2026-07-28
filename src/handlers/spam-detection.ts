import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { appendLog, configFor, isGroup } from "../moderation-helpers.js";
import { loadMember, saveMember } from "../moderation-store.js";
import { now } from "../time.js";

const composer = new Composer<Ctx>();

composer.on("message:text", async (ctx, next) => {
  await next();
  if (!isGroup(ctx) || !ctx.from || ctx.message.text.startsWith("/")) return;
  const config = await configFor(ctx);
  const member = await loadMember(ctx, ctx.from.id);
  if (!config || !member || member.trusted || !config.auto_actions_enabled) return;
  const at = now().getTime();
  const windowStart = at - config.spam_thresholds.floodWindowSeconds * 1000;
  const recent = [...member.recent_messages.filter((item) => item.at >= windowStart), { text: ctx.message.text.trim().slice(0, 1000), at }].slice(-50);
  member.recent_messages = recent;
  await saveMember(ctx, member);
  const latest = recent[recent.length - 1].text;
  const repeated = recent.filter((item) => item.text === latest).length >= config.spam_thresholds.repeated;
  const flooded = recent.length >= config.spam_thresholds.flood;
  // Telegram intentionally does not expose account creation time. We preserve it as unknown
  // rather than guessing; repeated and flood signals remain fully enforceable.
  if (!repeated && !flooded) return;
  const reason = repeated ? "Repeated messages reached the configured limit." : "Message volume reached the configured limit.";
  await ctx.reply("This looks like spam. Please slow down and avoid repeated messages.");
  await appendLog(ctx, config, { timestamp: at, actor: "system", target: ctx.from.id, action_type: "warned", reason, source: "automatic" });
});

export default composer;
