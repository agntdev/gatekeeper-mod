import type { Ctx } from "./bot.js";

export interface SpamThresholds {
  repeated: number;
  flood: number;
  floodWindowSeconds: number;
}

export interface Member {
  user_id: number;
  join_time: number;
  /** Telegram does not expose account creation time; null means unknown. */
  account_age: number | null;
  verified: boolean;
  trusted: boolean;
  recent_messages: Array<{ text: string; at: number }>;
}

export interface ActionLogEntry {
  timestamp: number;
  actor: number | "system";
  target: number;
  action_type: "approved" | "warned" | "muted" | "kicked" | "banned" | "verification_timeout" | "trusted";
  reason: string;
  source: "admin" | "automatic" | "verification";
}

export interface Config {
  welcome_message: string;
  rules_text: string;
  auto_actions_enabled: boolean;
  spam_thresholds: SpamThresholds;
  trusted_users: number[];
  moderator_channel_id?: number;
  action_logs: ActionLogEntry[];
}

export const defaultConfig = (): Config => ({
  welcome_message: "Welcome. Please review the group rules and verify your membership.",
  rules_text: "Be respectful. Do not post spam or repeated messages.",
  auto_actions_enabled: true,
  spam_thresholds: { repeated: 3, flood: 6, floodWindowSeconds: 60 },
  trusted_users: [],
  action_logs: [],
});

type WorkerContext = Ctx & { env?: { CHAT_DO?: { idFromName(name: string): unknown; get(id: unknown): { fetch(input: string, init?: RequestInit): Promise<Response> } } } };

function chatId(ctx: Ctx): number | undefined {
  return ctx.chat?.id;
}

async function request<T>(ctx: Ctx, path: string, init?: RequestInit): Promise<T | undefined> {
  const id = chatId(ctx);
  const namespace = (ctx as WorkerContext).env?.CHAT_DO;
  if (!id || !namespace) return undefined;
  const response = await namespace.get(namespace.idFromName(`chat:${id}`)).fetch(`https://do${path}`, init);
  if (response.status === 204) return undefined;
  if (!response.ok) throw new Error("Moderation storage is unavailable.");
  return (await response.json()) as T;
}

export async function loadConfig(ctx: Ctx): Promise<Config | undefined> {
  return request<Config>(ctx, "/moderation/config");
}

export async function saveConfig(ctx: Ctx, config: Config): Promise<boolean> {
  await request(ctx, "/moderation/config", { method: "PUT", body: JSON.stringify(config) });
  return true;
}

export async function loadMember(ctx: Ctx, userId: number): Promise<Member | undefined> {
  return request<Member>(ctx, `/moderation/member/${userId}`);
}

export async function saveMember(ctx: Ctx, member: Member): Promise<boolean> {
  await request(ctx, `/moderation/member/${member.user_id}`, { method: "PUT", body: JSON.stringify(member) });
  return true;
}

export async function scheduleVerification(ctx: Ctx, member: Member, expiresAt: number): Promise<boolean> {
  const groupId = chatId(ctx);
  if (!groupId) return false;
  await request(ctx, "/moderation/verification", {
    method: "POST",
    body: JSON.stringify({ userId: member.user_id, expiresAt, chatId: groupId }),
  });
  return true;
}

export async function cancelVerification(ctx: Ctx, userId: number): Promise<boolean> {
  await request(ctx, `/moderation/verification/${userId}`, { method: "DELETE" });
  return true;
}
