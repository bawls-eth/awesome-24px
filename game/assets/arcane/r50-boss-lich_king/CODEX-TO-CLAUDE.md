# Handoff

DESIGN STAGE ONLY — Crowned skeletal lich with layered floating robe, bone hands and crystal staff. Source bbox 240x236px, lowest row 351; 60px left /84px right and 116px top clear. 1 idle strip(s), 4 frames. Native 96px, exact 4x export; source uniqueness, boundary clearance and PNG compression roundtrip passed. Palette provisional, not matched to portrait/reference. Code-rasterized art, not the image-model concept generated in chat (bytes unavailable). Reference contact sheet, visual acceptance, full repository audit, gameplay and independent committed PNG decode pending. Missing move, attack_a, attack_b, hit, death strips; existing b23 fallback stays live. DO NOT WIRE OR MERGE. No INDEX, code, tests or Firebase edits.


## Move pass
2026-11-30 movement pass: one new floating movement strip /6 frames @10 loop. Preserves crown, skeletal face, crystal staff and idle palette; row-dependent horizontal robe sway and counter-motion through the hem instead of a leg cycle. Native 96 /384 export; anchor (192,350), bottom row 351. Source frame uniqueness, bounds and exact indexed 4x encode/decode roundtrip pass; preview-move.png includes all six native frames. This is a code-rasterized deformation of provisional idle art, not a final hand-animated or image-model boss. Staff and hand articulation remain limited; reference visual comparison and live review pending. 2 strips /10 frames now; missing attack_a, attack_b, hit, death. Full repository audit/tests not run. Do not wire or merge; b23 fallback stays live. No gameplay, INDEX, tests or Firebase edits.


## Attack pass
2026-11-30 attack pass: two six-frame strips @12 once, aimed staff strike and wide-arm special. Crown, skeletal face, robe core and palette preserved; new arm and staff poses, crystal staff points forward/down on attack_a strike and rises on attack_b. Native 96 /384 export; anchor (192,350), bottom 351. Attack_b max width 304 versus 240 idle, 40px minimum side margin. Source frame uniqueness, palette bounds and exact indexed 4x PNG roundtrip passed. Per-frame muzzle coordinates included. Preview-attack.png contains native frames. Provisional code-rasterized art; weapon/grip continuity, reference comparison and visual approval remain outstanding. 4/6 strips (22 frames), hit/death missing. Full repository audit and gameplay tests not run. Prior movement PR merged; branch from current master. No INDEX, gameplay, tests or Firebase edits. Do not wire or merge until reviewed.


## Attack connectivity repair
Reconnected robe folds in attack_a f2 and attack_b f2–4 by filling one-row gaps with adjacent robe colors; removed small stray fragments. 382 native pixels changed across 4 frames. All 12 frames now one 8-connected opaque component. Muzzle pixels remain opaque, baseline and distinct frames retained; local PNG encode/decode roundtrip passed. Remote recheck pending. Visual/gameplay review and full audit remain outstanding.
