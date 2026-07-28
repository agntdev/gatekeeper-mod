# GroupGuardian — Bot specification

**Archetype:** community

**Voice:** professional and concise — write every user-facing message, button label, error, and empty state in this voice.

Automated moderation bot for Telegram communities with verification, spam detection, admin commands, and action logging. Enforces verification flow for new members, auto-warns spammers, provides admin tools, and logs all actions to a public moderator channel.

> This is the complete contract for the bot. Implement EVERY entry point, flow, feature, integration, and edge case below. The completeness review checks the bot against this document after each build pass.

## Primary audience

- Telegram group owners
- community moderators

## Success criteria

- Automated verification flow completes within 5 minutes for new members
- Spam detection triggers warnings for configured thresholds
- Admin commands execute with confirmation dialogs
- Action logs are posted to moderator channel with explanations

## Entry points

Every feature must be reachable from the bot's command/button surface (button-first; only /start and /help are slash commands).

- **/start** (command, actor: user, command: /start) — Open main admin menu for group moderators
- **Approve Member** (button, actor: admin, callback: moderation:approve) — Approve a pending member verification
  - inputs: user_id
  - outputs: verification status
- **/warn** (command, actor: admin, command: /warn) — Issue warning to user with reason
  - inputs: user_id, reason
  - outputs: warning message

## Flows

### New Member Verification
_Trigger:_ user_join

1. Post welcome message with rules
2. Trigger Telegram approve flow
3. Auto-remove if unverified after 5m

_Data touched:_ Member

### Spam Detection
_Trigger:_ message_post

1. Check account age <24h
2. Detect repeated messages
3. Detect message flood
4. Auto-warn if thresholds met

_Data touched:_ Member, ActionLogEntry

### Admin Moderation Actions
_Trigger:_ /warn or button

1. Confirm action via dialog
2. Execute mute/kick/ban
3. Log action to channel

_Data touched:_ ActionLogEntry, Member

### Trusted User Management
_Trigger:_ /trust or button

1. Verify admin identity
2. Toggle trusted flag
3. Update config

_Data touched:_ Member, Config

## Data entities

Durable data (must survive a restart) uses the toolkit's persistent store, never in-memory maps.

- **Member** _(retention: persistent)_ — User metadata for moderation tracking
  - fields: user_id, join_time, account_age, verified, trusted
- **ActionLogEntry** _(retention: persistent)_ — Record of moderation actions
  - fields: timestamp, actor, target, action_type, reason, source
- **Config** _(retention: persistent)_ — Moderation rules and settings
  - fields: welcome_message, rules_text, auto_actions_enabled, spam_thresholds, trusted_users

## Integrations

- **Telegram** (required) — Bot API messaging and approve flow
- **Public Moderator Channel** (required) — Action notifications and logs
Call external APIs against their real contract (correct endpoints, ids, params); credentials from env. Do not fake responses.

## Owner controls

- Edit welcome message and rules
- Toggle auto-action settings
- Configure spam thresholds
- Manage trusted users list

## Notifications

- Public moderator channel posts for all automated actions with explanations
- In-group warnings for users violating spam rules

## Permissions & privacy

- Only stores necessary user metadata for moderation
- Trusted user flags require explicit admin approval
- Action logs include minimal identifying data

## Edge cases

- Users joining and leaving before verification timeout
- Spam detection false positives for trusted users
- Concurrent moderation actions from multiple admins

## Required tests

- End-to-end verification flow with timeout removal
- Spam detection with threshold variations
- Admin command confirmation dialogs
- Moderator channel notification formatting

## Assumptions

- Default 5-minute verification timeout is sufficient
- Auto-warn thresholds match common spam patterns
- Admins will configure moderator channel separately
