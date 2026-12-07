# Cycle 29 A16 - performance and memory on a weak phone

## Found
- renderBackpack (60 rows, 180 action buttons): `_armButtons` read `getComputedStyle(b)` and wrote `b.style` inside one loop per button, so every button forced a style recalculation: 495 style recalcs per render (CDP RecalcStyleCount). Its share of a ~53 ms render was ~24 ms.
- `combinable()` per row asked "can the hero wear it" (`_combineWearOk/_combineWearLater` -> `_gearWhy` -> MMGear.canEquip) inside sort comparators: 8170 `_gearWhy` calls per 60-row render (~12 ms).
- Clean (measured, no defect): 20 open/close cycles of backpack / shop / menu / board / hero: DOM node count, window/document listener count and live setInterval count flat; `_bind*` helpers are all guarded by dataset flags; Shop render 0.7 ms.

## Fixed (game/realm.js, small blocks marked "cycle 29 A16")
- `_armButtons`: all computed styles are read first, then written (same values, same cssText snapshot). 495 -> single digits of recalcs.
- `renderBackpack`: per-render Map `this._cwMemo` (declared `undefined` in the constructor) memoises the two wearability answers per item; cleared in a `finally`. `_combineWearOk/_Later` keep their names and behaviour (bodies moved to `*0`). 8170 -> <= 240 `_gearWhy` calls.
- Render time (probe, desktop, 20 renders, noisy shared box): ~53 ms -> ~28-35 ms.

## Tests
- NEW game/tests/cyc29-a16-backpack-render.test.js (registered, tier full): RecalcStyleCount per render < buttons/4, `_gearWhy` calls <= 4 per item, both at CPU throttle 1x and 6x; plans identical with memo on/off for all 60 items; memo cleared after render; 20 open/close cycles of bp/shop/menu/board keep nodes, listeners and intervals flat. Result: new code 12/12 PASS; old code (HEAD realm.js) 4 FAIL (495.2 recalcs vs 180 buttons; 8170 `_gearWhy` calls), the hygiene checks pass on both (guards, not regressions).
- Neighbours, all ALL PASSED: beta-g03-sell-guard, beta-g02-combine, cyc25-realm-forge-ui, cyc24-realm-combine-epic, cyc25-combine-keep, backpack-compare, realm-backpack-8bit, run-all-tiers.test.js.
- No existing test edited.

## Not fixed / not covered
- Backpack render is still a full innerHTML rebuild (remaining ~28 ms: HTML parse, one layout, `combinable` plans ~5 ms). Incremental row diffing was not attempted (high regression risk in a file many agents edit).
- Dense Realm fight GC, Town cull, Isles, dungeons and a 10-minute heap run were not re-profiled this cycle; existing cyc3/cyc4/cyc7/deepdelve alloc tests cover them. Menu panel shows +12 DOM nodes on first opens, then flat (lazy build).
