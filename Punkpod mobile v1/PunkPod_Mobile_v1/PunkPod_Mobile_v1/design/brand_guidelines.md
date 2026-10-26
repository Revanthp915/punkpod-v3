# PunkPod brand guidelines

PunkPod is a focused study community with an energetic, human, slightly rebellious tone. The visual system should make focus feel social without turning concentration into a game of pressure or comparison.

## Core principles

- **Warm utility:** every screen should make the next study action obvious.
- **Earned energy:** use bold accents for intent and progress, not for every surface.
- **Human pods:** show names, goals, and small rituals before metrics.
- **Accessible contrast:** color never carries meaning alone; pair it with text, icons, or shape.
- **Honest state:** demo-only data is visibly labelled **DEMO MODE** and is described as non-persistent.

## Color tokens

These are design tokens, not production platform code:

| Token | Hex | Use |
| --- | --- | --- |
| `ink-950` | `#17151A` | Primary text and dark surfaces. |
| `paper-050` | `#FFF9F0` | Main light background. |
| `paper-200` | `#F1E6D6` | Cards, dividers, and muted surfaces. |
| `riot-coral` | `#FF5A5F` | Primary action, active focus, and attention states. |
| `acid-lime` | `#C7F36B` | Positive confirmation and pod presence. |
| `electric-blue` | `#4C7DFF` | Links, secondary actions, and information. |
| `violet-ink` | `#6C4CF1` | Focus category accent and reflective states. |
| `muted-ink` | `#6E6572` | Secondary text; never use for essential text below contrast target. |

Use `ink-950` on `paper-050` for body text. Use coral with dark text for primary buttons when contrast is verified; do not rely on the coral/green distinction for success or error.

## Typography

- Display: a sturdy condensed or grotesk face for titles, pod names, and the focus timer.
- Body: a highly legible sans-serif with open numerals for settings and study notes.
- Suggested hierarchy: display 32/38, title 24/30, section 18/24, body 16/24, caption 13/18.
- Use sentence case for controls. Reserve all caps for compact labels such as `DEMO MODE`, and add tracking so they remain readable.

The final Flutter implementation should choose licensed fonts available to the project; this document does not commit a font package.

## Shape, iconography, and motion

- Cards: 16 px radius; primary action buttons: 12 px radius; full pills for statuses and filters.
- Use thick, simple line icons with a little irregularity; keep hit targets at least 44 px.
- Motion should explain state: timer start, pod join, notification read, and completed summary. Keep transitions short and respect reduced-motion settings.
- Avoid flashing, shame-oriented streak loss, or animated distractions during an active focus session.

## Voice

- Direct: “Start a focus session.”
- Warm: “Your pod is ready when you are.”
- Specific: “25 minutes · Algebra · 3 pod members.”
- Honest: “DEMO MODE · This preview is not saved.”
- Avoid guilt language, competitive ranking, and claims that a match is guaranteed to be a good friendship.

## Components to standardize

Buttons, text fields, chips, avatars, timer card, pod member row, notification row, empty state, error state, moderation report sheet, and demo-mode banner should share spacing and status tokens. Every component needs loading, empty, error, and disabled states before it is considered ready for a native screen.
