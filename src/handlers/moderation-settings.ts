import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, registerMainMenuItem } from "../toolkit/index.js";
import { configFor, requireAdmin, resetFlow } from "../moderation-helpers.js";
import { saveConfig } from "../moderation-store.js";

registerMainMenuItem({ label: "Moderation settings", data: "settings:open", order: 30 });
const composer = new Composer<Ctx>();

function keyboard() {
  return inlineKeyboard([
    [inlineButton("Edit welcome", "settings:welcome"), inlineButton("Edit rules", "settings:rules")],
    [inlineButton("Set spam limits", "settings:thresholds"), inlineButton("Set log channel", "settings:channel")],
    [inlineButton("Toggle auto actions", "settings:auto")],
    [inlineButton("Back to menu", "menu:main")],
  ]);
}

composer.callbackQuery("settings:open", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  await ctx.reply("Choose a moderation setting to update.", { reply_markup: keyboard() });
});

composer.callbackQuery(["settings:welcome", "settings:rules", "settings:thresholds", "settings:channel"] as const, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  const key = ctx.callbackQuery.data.split(":")[1];
  ctx.session.step = ({ welcome: "welcome", rules: "rules", thresholds: "thresholds", channel: "log_channel" } as const)[key as "welcome" | "rules" | "thresholds" | "channel"];
  const prompt = key === "welcome" ? "Send the new welcome message." : key === "rules" ? "Send the group rules in one message." : key === "thresholds" ? "Send repeated-message limit, flood limit, and flood window in seconds, separated by commas." : "Send the moderator channel’s numeric ID. The bot must be an admin there.";
  await ctx.reply(prompt, { reply_markup: inlineKeyboard([[inlineButton("Cancel", "flow:cancel")]]) });
});

composer.callbackQuery("settings:auto", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await requireAdmin(ctx))) return;
  const config = await configFor(ctx);
  if (!config) { await ctx.reply("Moderation storage isn’t set up yet."); return; }
  config.auto_actions_enabled = !config.auto_actions_enabled;
  await saveConfig(ctx, config);
  await ctx.reply(config.auto_actions_enabled ? "Automatic moderation is on." : "Automatic moderation is off. Actions will need a moderator.");
});

composer.on("message:text", async (ctx, next) => {
  const step = ctx.session.step;
  if (step !== "welcome" && step !== "rules" && step !== "thresholds" && step !== "log_channel") return next();
  if (!(await requireAdmin(ctx))) return;
  const config = await configFor(ctx);
  if (!config) { await ctx.reply("Moderation storage isn’t set up yet."); return; }
  const input = ctx.message.text.trim();
  if (step === "welcome" || step === "rules") {
    if (!input || input.length > 3500) { await ctx.reply("Keep that message between 1 and 3,500 characters."); return; }
    if (step === "welcome") config.welcome_message = input;
    else config.rules_text = input;
  } else if (step === "thresholds") {
    const values = input.split(",").map((part) => Number(part.trim()));
    if (values.length !== 3 || values.some((value) => !Number.isInteger(value) || value < 1) || values[0] > 20 || values[1] > 50 || values[2] > 3600) {
      await ctx.reply("Use three whole numbers, such as 3, 6, 60.");
      return;
    }
    config.spam_thresholds = { repeated: values[0], flood: values[1], floodWindowSeconds: values[2] };
  } else {
    const channelId = Number(input);
    if (!Number.isSafeInteger(channelId)) { await ctx.reply("That isn’t a valid channel ID. Try again, or tap Cancel."); return; }
    config.moderator_channel_id = channelId;
  }
  await saveConfig(ctx, config);
  resetFlow(ctx);
  await ctx.reply("Your moderation settings have been updated.");
});

export default composer;
