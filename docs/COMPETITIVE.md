# Competitive mode

Open the **Competitive** tab, enter the number of opponents, choose the pieces per player and select a mode. One opponent means two players including you; up to 19 opponents are supported when stock permits.

- **Symmetry / Same build:** the generator creates one new construction. Every player receives the same layout and colors, with separately allocated physical pieces.
- **Non-symmetry / Different builds:** every player receives a different construction with the same exact piece count. Recolors, rotated copies and mirror copies do not count as different geometries.

These mode names describe how the player targets match. They do not impose a geometric mirror-symmetry rule on a structure. Equal piece counts are the matching rule; the program does not claim that different shapes have identical human solving difficulty.

All players share the **same original 100-piece kit simultaneously**. Current enabled pieces and existing reservations reduce the available pool. Added sets and custom part categories cannot inflate competition stock. Current calibration and physical settings remain in use.

The stock check counts each shape/color cell and physical serial. In Same build mode, each cell is divided by the total number of players and rounded down before searching. With the original stock, two identical-color targets can use at most 37 pieces each, even though 50 + 50 equals the total kit count. Different builds can request 50 pieces each for two players, but both complete builds must still be found and validated jointly. A feasible stock request is not a guarantee that a bounded physical search will finish it.

Choose **Create player builds**. The exact count is never reduced to make the request fit. Each target needs all eight existing acceptance gates, at least a ten-second nominal release, at least three successful uncertainty trials, and a ten-second settled assembly-prefix proof for every piece. Stronger current settings are retained; weaker settings are rejected rather than silently changed.

In Same build mode, the one freshly generated physical certificate is checked and mapped to the identical copies. Their logical IDs, physical serials and assembly labels remain separate. Different build mode searches the remaining pool after each accepted player. The final joint check ensures there are no reused physical pieces across players.

Only **Ready for all players** indicates a completed match. A time/budget limit, cancellation, stale setting change or partial result cannot produce a ready match. Valid partials are retained as history and can be exported, but they do not form a playable accepted match. Search options allow more effort or a repeatable seed.

Each player card shows the assigned count and parts list. **Open in workspace** shows that player's 3D target; the existing views, assembly sequence and exports remain available. Opening a target preserves other reservations and does not edit the original match snapshot. Advanced editing remains a separate action and cannot rewrite the generated target.

The match and preferences are included in normal local project saving and JSON export. An unchanged locally saved completed match is rechecked against current stock, settings and proof fingerprints when reloaded. Imported match JSON remains historical until a new match is generated; imported flags cannot grant local acceptance.

This is a shared-kit challenge planner for people building physical targets. It does not add network rooms, remote players or automatic judging of real wooden builds. All physical evidence remains conditional on the configured estimated models and finite checks.
