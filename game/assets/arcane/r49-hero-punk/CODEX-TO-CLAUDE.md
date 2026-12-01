# Handoff

DESIGN STAGE ONLY — Pink mohawk, studded jacket, guitar-axe. Three idle strips (12 frames), separate front, back, profile. Standing frame-0 heights (down/up/right) 156/156/156px; target about 148. Native 64px, 4x export, bottom 231; source frame uniqueness, boundary clearance and PNG compression roundtrip passed. Palette is a provisional interpretation of the queue, not matched to b20 portraits. This is code-rasterized art, not the image-model concept generated in chat (its bytes unavailable). Visual comparison at 3x with Warrior and portrait, exact art audit, full gameplay and independent committed PNG decode remain pending. Missing 18 strips: walk, attack, cast, roll, hit, death in each direction. DO NOT WIRE OR MERGE. No INDEX, code, tests or Firebase edits.


## Walk pass
2026-11-30 movement pass: 3 new walk strips /18 frames (down/up/right), 6 @10 loop. Reused idle upper-body art and equipment, drew alternating bent knees and boots, one stance foot on 231 throughout. 6 strips /30 frames now; missing 15 strips (attack/cast/roll/hit/death). Source frame uniqueness, bounds, palette and exact indexed 4x encode/decode roundtrip pass; preview-walk.png shows native frames. Existing idle designs are provisional. Shared articulated lower-body construction, upper-body and weapon motion remain limited; visual/reference/portrait comparison and gameplay audit pending. Do not wire or merge. No gameplay, INDEX, tests or Firebase edits.


## Attack pass
2026-11-30 attack pass: Guitar-axe backswing, overhead windup, extended strike, follow-through, recovery. 3 new strips /15 frames, 5 @12 once, 256 cell, anchor (128,231), per-frame muzzle coordinates. Reused existing idle head/torso, redrew connected active arm and weapon, posed torso lean. Source uniqueness, 12px minimum cell margin, palette bounds, baseline 231 and 4x indexed PNG encode/decode roundtrip passed. Native comparison sheet preview-attack.png. Code-rasterized candidate; weapon consistency, shoulder articulation, reference comparison and visual approval still need review; portrait palette remains provisional. 9/21 strips (45 frames), missing cast/roll/hit/death. Full art audit/gameplay tests not run. Previous movement PR merged; new branch from current master. No gameplay, INDEX, tests or Firebase edits. WIP, not a merge request.


## Attack connectivity repair
Removed 3 disconnected native pixels from each of up/right f2. All 15 frames now one 8-connected opaque component. Down strip unchanged. Muzzle pixels remain opaque, baseline and distinct frames retained; local PNG encode/decode roundtrip passed. Remote recheck pending. Visual/gameplay review and full audit remain outstanding.

## Portrait palette alignment
2026-11-30 Punk portrait-palette pass: recolored 9 existing indexed strips / 45 frames and all three previews to align with decoded b20 portrait. Four exact portrait colors (#201829, #833b64, #ff7ea2, #d59a71); shade ramps retained, metal accents unchanged. Nine palette entries revised, all palette entries unique; every input/output PNG chunk CRC verified; IDAT, tRNS, IHDR and all nonpalette chunks byte-identical, so pixel indices, masks, frame geometry, anchor and muzzle coordinates unchanged. Attack preview visually compared before/after; body proportions remain 156 px (target ~148), artwork still provisional and cast/roll/hit/death missing. No new animation strips. Full repository audit/run-all unavailable due to GitHub DNS; do not wire or merge. No gameplay/INDEX/tests/Firebase edits.
