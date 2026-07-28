/** Ephemeral input state for moderation forms. Durable member/configuration data lives in ChatDO storage. */
declare module "./bot.js" {
  interface Session {
    step?: "idle" | "approve_target" | "moderation_target" | "moderation_reason" | "trust_target" | "welcome" | "rules" | "thresholds" | "log_channel";
    targetUserId?: number;
    moderationAction?: "warned" | "muted" | "kicked" | "banned";
    reason?: string;
  }
}

export {};
