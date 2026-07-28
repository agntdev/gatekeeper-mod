import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";

// The actual /warn confirmation flow lives with the other moderation actions.
// This reachable help action explains its typed-input shortcut without adding a
// second /warn registration.
const composer = new Composer<Ctx>();

composer.callbackQuery("warn:help", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.reply("Use /warn followed by a member ID and a short reason. You’ll confirm it before it is sent.", {
    reply_markup: inlineKeyboard([[inlineButton("Open moderation actions", "moderation:actions")]]),
  });
});

export default composer;
