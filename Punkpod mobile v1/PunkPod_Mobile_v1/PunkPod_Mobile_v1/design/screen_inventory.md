# PunkPod screen inventory

The inventory describes the first native Flutter flow. It is a product/design contract, not evidence that the screens already exist in `mobile/`.

| ID | Screen | Primary purpose | Backend touchpoints | Required states |
| --- | --- | --- | --- | --- |
| PP-01 | Welcome / auth | Explain PunkPod and sign in or create an account. | Supabase Auth | Signed out, loading, auth error, offline copy. |
| PP-02 | Demo mode preview | Let a person inspect the product without an account. | None; in-memory fixtures only. | **DEMO MODE** banner, non-persistent success copy, exit preview. |
| PP-03 | Onboarding goals | Choose study categories and goals. | `study_categories`, `study_goals`, `profile_study_goals` | Empty taxonomy, save success, retry/error. |
| PP-04 | Language preferences | Choose learning and conversation languages. | `languages`, `profile_language_preferences` | Search, selected state, validation, save/error. |
| PP-05 | Home / focus dashboard | Start or resume the next focus action. | `focus_sessions`, current pod membership | No pod, active session, completed session, loading/error. |
| PP-06 | Pod discovery | Browse discoverable pods and join one. | `pods`, `pod_memberships` | No matches, full pod, join success, policy/error. |
| PP-07 | Pod detail | See members, goal, presence, and leave/manage membership. | `pods`, `pod_memberships`, Realtime later | Invited, active, left, archived, moderator actions. |
| PP-08 | Matching | See compatible study partners and send a friendship request. | `matching` Edge Function, `friendships`, `profile_blocks` | No matches, blocked result exclusion, request pending, error. |
| PP-09 | Focus timer | Run a planned or ad-hoc session. | `focus_sessions` | Ready, active, paused if supported later, completed, cancelled, save error. |
| PP-10 | Session summary | Reflect on duration and next step. | `session-summary` Edge Function, `focus_sessions` | Summary loading, deterministic result, update error, retry. |
| PP-11 | Friends | Review requests and accepted study connections. | `friendships`, `notifications` | No friends, pending request, accepted, declined, blocked. |
| PP-12 | Notifications | Read invites, friendship updates, and system messages. | `notifications` | Unread, read, empty, mark-read error. |
| PP-13 | Profile | Edit public identity and inspect goals/languages. | `profiles`, preferences | Public/private, save/error, blocked-by-other explanation if needed. |
| PP-14 | Safety center | Block or report a profile, pod, or session. | `profile_blocks`, `reports` | Reason selection, validation, submitted, duplicate/error. |
| PP-15 | Settings | Manage account, privacy, notifications, and sign out. | Auth, profile privacy, future preferences | Signed in/out, destructive confirmation, error. |

## Navigation model

Use a compact bottom navigation for Home, Pods, Matching, Friends, and Profile. Open focus timer and session summary as task-focused routes. Notifications should be reachable from the top bar and from relevant pod/friend flows. Safety actions should be available from profile, pod, and friendship detail without hiding the report affordance in a settings-only route.

## State and content rules

- Every network-backed screen needs loading, success, empty, and recoverable error states.
- Demo content is clearly labelled and never mixed with persisted production rows.
- A focus timer must preserve an explicit state (`planned`, `active`, `completed`, `cancelled`) rather than inferring success from navigation.
- Moderation copy should be calm, specific, and avoid exposing reporter identity.
- Accessibility labels, dynamic text sizing, keyboard navigation, and sufficient color contrast are acceptance criteria for each screen.
