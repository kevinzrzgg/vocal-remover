# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-11 · Preview D1 shipsite_contact_messages still has the old required columns (name, email, message, integer created_at). The Worker must rebuild that table into id/path/payload/created_at text before insert, and must not trea — why: A direct insert of the inbox shape returned Worker 1101 until the rebuild copied old rows and converted only real unix timestamps. (from run_2abf1966-b53)
- 2026-12-06 · 首页首屏：页眉在浅粉底上必须用深墨色文字；手机上不放首屏照片、导语两行，选歌区起点要在屏幕上半部；工具四态由根节点 data-state 驱动，工作态必须有可读进度条，错误态要有“Choose another file”。 — why: 唯一一次渲染测得：手机选歌区在 467px 超过中线，页眉文字用墙面浅色不可见，状态未切换导致工作态无进度被判阻断；之后无法再渲染验证。 (from run_3a63a34e-79e-design)

## Lessons
- 2026-12-11 · Pricing cards must say yearly billing only on Batch, and the cancel/refund note only once under the plan list, not on each card. — why: Post-launch QA counted “billed once a year” and “Cancel any time by writing to us.” on every plan card. Practice now states the 12-month term and file limits instead. (from run_2abf1966-b53)
