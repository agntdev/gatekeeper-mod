import type { Ctx } from "./bot.js";
import { defaultConfig, loadConfig, saveConfig, type ActionLogEntry, type Config } from "./moderation-store.js";

export function isGroup(ctx: Ctx): boolean {
  return ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
}

export async function isAdmin(ctx: Ctx): Promise<boolean> {
  if (!ctx.chat || !ctx.from || !isGroup(ctx)) return false;
  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
    return member.status === "administrator" || member.status === "creator";
  } catch {
    return false;
  }
}

export async function requireAdmin(ctx: Ctx): Promise<boolean> {
  if (await isAdmin(ctx)) return true;
  await ctx.reply("Only group admins can use moderation controls here.");
  return false;
}

export async function configFor(ctx: Ctx): Promise<Config | undefined> {
  const stored = await loadConfig(ctx);
  return stored ?? (isGroup(ctx) ? undefined : defaultConfig());
}

export async function appendLog(ctx: Ctx, config: Config, entry: ActionLogEntry): Promise<void> {
  config.action_logs = [...config.action_logs, entry].slice(-200);
  await saveConfig(ctx, config);
  if (!config.moderator_channel_id) return;
  try {
    await ctx.api.sendMessage(config.moderator_channel_id, `${entry.action_type}: ${entry.reason}`);
  } catch {
    // The group action is durable even if the moderator channel has removed the bot.
  }
}

export function resetFlow(ctx: Ctx): void {
  ctx.session.step = "idle";
  delete ctx.session.targetUserId;
  delete ctx.session.moderationAction;
  delete ctx.session.reason;
}

export function parseUserId(text: string): number | undefined {
  const value = Number(text.trim());
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}
