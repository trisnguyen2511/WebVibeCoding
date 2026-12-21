# Doodle Duel 3D — Vẽ Là Chiến

Slug: `doodle-duel` · Code: `lib/games/doodle-duel/`, `components/games/doodle-duel/`, `app/tools/games/doodle-duel/`

## In your words
> Tôi muốn làm một game kiểu action theo camera AR và action từ nhận dạng action tay.
> Có 1 hoặc nhiều người chơi. Nếu một người chơi thì bắt buộc phải có máy làm đối thủ.
> … tay sẽ kiểu vẽ ra để vẽ ra một món đồ để tấn công phòng thủ kiểu súng, cung, khiên, chảo, phi tiêu, con gà …
>
> **v2:** "Tôi chỉ cần tay là camera thôi không cần hiển thị. Hãy làm giống game War of Wizards …
> tự tạo màn hình riêng chứ không phải thấy qua camera, tay thì mới được hiển thị thôi, mỗi vũ khí vẽ ra
> và tương tác theo nó chứ không phải vẽ ra rồi quăng như vậy. Sửa lại toàn bộ cho tôi."

## Pitch
Đấu phép góc nhìn thứ nhất trên sân thượng Sài Gòn lúc hoàng hôn. Camera sau **chỉ để bắt cử động tay**
(không hiển thị); trên màn hình là thế giới 3D riêng và **bàn tay phép thuật** của bạn. Vẽ bùa → món đồ hiện
trong tay → dùng nó như đồ thật: vung ném dép, kéo cung, bóp cò súng nước, giơ khiên chặn đúng chỗ đòn bay tới,
vung chảo phản đòn, đập búa tạo sóng đất, đưa bánh mì lên miệng, thả rồng giấy.

Cảm hứng cơ chế (thể loại): đấu phép góc nhìn thứ nhất kiểu War of Wizards. Tên, nhân vật, sân đấu, vũ khí,
hình vẽ và đồ hoạ đều là của riêng game này — không dùng tên/hình/âm thanh của game đó.

## Controls
| Tay thật (camera sau, MediaPipe) | Cảm ứng / chuột (dự phòng) |
|---|---|
| ☝️ Giơ 1 ngón = bút hạ, vẽ trong không khí; ✋ xòe = nhấc bút (vẽ nhiều nét) | Chạm-kéo khi tay trống = vẽ |
| ✊ Nắm tay khi đang có nét vẽ = chốt bùa ngay (tự chốt sau ~1.3s nhấc bút) | Nhấc ngón ~0.4s = tự chốt |
| ✌️ Hai ngón xoè (giữ ~0.25s) = xoá nét đang vẽ; không có nét = bỏ món đang cầm | Nút "Bỏ ✋" |
| ✊ Nắm tay / 🤏 chụm ngón = "nắm" món đồ | Chạm giữ khi đang cầm đồ = nắm |
| Vẽ món mới bất cứ lúc nào = thay món đang cầm | Nút "Bỏ ✋" để vẽ món khác |

Tư thế phải giữ một chút mới tính (`POSE_HOLD_MS` trong `air-pen.ts`) nên một khung hình nhận sai không cắt nét
hay xoá nhầm. Tay được lọc One Euro (đứng yên không rung, vung nhanh không trễ), vẽ ở 60fps dù AI chạy ~30fps,
mất dấu ngắn (<0.26s) vẫn giữ tay. Ống kính: thường 1x hoặc góc rộng 0.5x (tự tìm camera "Ultra Wide" hoặc
zoom < 1x; không có thì dùng ống thường và báo), hoặc chọn camera cụ thể. Độ nhạy tay Thấp/Vừa/Cao = tay ảo
đi xa hơn tay thật 1×/1.25×/1.55× (×1.3 thêm khi dùng 0.5x).

Cách dùng từng loại (`UseMode`): ném = nắm, vung lên, xòe/nhả · cung = chụm chỗ muốn bắn, kéo xuống, thả ·
súng = mỗi lần chụm/chạm một phát · búa = đập mạnh xuống · vuốt = cào ngang nhanh · kính laser = giữ chụm và rê ·
khiên/chảo/ô = đưa tay tới vòng đỏ (khiên cầm xa ~1.3m nên không che hết màn hình), hạ thấp để đỡ sóng đất,
vung chảo đúng lúc để phản đòn · đồ ăn = nắm/giữ ngón đưa xuống mép dưới và giữ (tay thả lỏng không tự ăn) ·
rồng = nắm rồi thả.

Găng tay (chỉ ngoại hình + màu mực, không ảnh hưởng lối chơi): Tay Phép Tím, Găng Đấu Sĩ, Găng Rửa Bát,
Găng Vàng Ròng, Tay Rô-bốt, Tay Xương, Găng Hỏa Diệm, Găng Len Noel, Tay Trần — dữ liệu trong `gloves.ts`,
xem trước 3D ở sảnh.

## Core loop
1. 4 lá bài = 4 món + 4 hình (không bao giờ có 2 hình dễ nhầm, luôn có ít nhất 1 món tấn công).
2. Vẽ hình (lá bài đang giống sáng lên kèm %) → món đồ hiện trong tay (vẽ đẹp = mạnh 0.7×–1.2×), lá đó quay ra
   lá mới. Vẽ ≥85% = **Hoàn hảo**: lá quay lại nhanh gấp đôi.
3. Dùng món đồ bằng cử động tay; đạn bay thật trong 3D (trọng lực, gió, tự tìm đường, va chạm nhau).
4. Nhìn đối thủ vẽ bùa trên không (lộ ý định) → kịp vẽ khiên, đưa khiên vào vòng đỏ báo chỗ đòn tới.
5. **Combo:** trúng liên tiếp mà không bị trúng → +10% sát thương mỗi nấc (tối đa +30%, tia laser không cộng);
   bị trúng là mất combo, 7s không trúng thì combo tắt. Phản đòn / KO có chậm hình (hit-stop) ngắn.
6. **Hồi chiêu vẽ:** món vừa hiện ra trong tay thì phải chờ mới vẽ món mới (tấn công 2s, khiên 1.5s, đồ ăn 3s,
   triệu hồi 4s; tăng tốc giảm một nửa) — dùng món đang cầm thay vì vẽ liên tục.
7. **Vung dễ:** vũ khí ném/đập/cào nhận cú vung mạnh nhất trong ~0.3s, không cần thả tay; tay xòe vung cũng được
   (camera). Món mới hiện ra có 0.28s "khoá" để cú nắm chốt nét vẽ không ném nhầm.

## Goal & fail state
Thắng: máu đối thủ về 0. Thua: máu mình về 0. Trận ~1–2 phút.

## MVP features (phase 1 — solo vs máy) ✅
- Nhận dạng $P (15 hình) + điểm vẽ đẹp; engine vật lý 3D có thể serialise + RNG có seed.
- 26 món, 9 kiểu dùng (ném/khiên/cung/súng/đập/cào/tia/ăn/thả), phản đòn, va chạm đạn, rồng giấy bắn được.
  Gói 2 (v6): pháo hoa nổ chùm, nón lá bay về tay khi trượt, gương tự phản, phở hồi máu dần (status `regen`),
  bom mắm tôm, tổ ong vò vẽ. Mô phỏng bot Khó vs Khó 150 trận: sát thương/lần vẽ — pháo hoa 16.7, ong 18.7,
  nón lá 9.1, mắm tôm 5.4 (+bốc mùi); cùng khoảng với món cũ (cầu lửa 10, cung 15.5, rồng 21).
  Gói 3 (v14): bóng nước (status `soaked` — hồi chiêu vẽ ×1.5), ná thun (`pierce` 0.6 — xuyên khiên, khiên mất
  1 lần đỡ), nam châm (khiên `catch` — đồ ném bay tới thành món trong tay, sự kiện `caught`; chặn nhưng không hút
  sỏi ná / đạn thú), lẩu Thái (status `spicy` — sát thương ×1.3). Mô phỏng Khó vs Khó 120 trận: ná thun 12.3
  sát thương/lần vẽ (cung 16.7), bóng nước 5.8 (+ướt), nam châm 0.42 lần chặn/lần vẽ (khiên sao 0.79, ô 0.56).
  Kiểm tra cân bằng sau gói 3 + trùm (150 trận Khó vs Khó): trung vị sát thương/lần vẽ 14; bóng nước 0.39× → tăng
  sát thương 7 → 10 (~0.55×, bù bằng hiệu ứng ướt). Thời gian bị ướt 1% trận (6.6% khi đấu Bà Chủ Trọ) — không khóa;
  cay 3%. Còn lệch từ trước: súng nước 1.74× (bot hiếm khi rút), rồng giấy 1.55× (bắn hạ được), mắm tôm 0.43× (bốc mùi).
- Bot 4 độ khó + bù nhìn luyện tập: chơi đúng luật như người, vẽ lộ ý định, di chuyển né, đặt khiên theo quỹ đạo dự đoán.
- Sân 3D tự dựng (three.js/R3F, bloom): bầu trời, phố đêm, dây đèn, lồng đèn, nhân vật đối thủ riêng cho từng độ khó.
- 8 thời tiết/phân tâm hiển thị 3D (mưa, gió thổi lá + lệch nét + lệch đạn, sương mù, cúp điện, động đất, muỗi đập được, quảng cáo, mẹ gọi).

## Party (2–6 players) — engine + netcode, phase 1
> "Chế độ chơi với bạn bè tối đa 6 người, bắt buộc bật AR, xoay AR để tấn công người mình muốn; hơn 2 người thì đứng vòng tròn."
> Thắng thua: chủ phòng chọn **Mỗi người một phe** (ai trụ cuối thắng) hoặc **2 đội** (không đánh được đồng đội; đội còn người cuối thắng).

Pure layer only (`engine.ts`, `party.ts`, `ink.ts`, `netcode.ts`); room UI, transport and 3D come next.
- **Layout** — `createGame({ circle: {} , pvp: true }, specs)` / `createPartyGame(setup)`: fighter *i* stands on seat *i* of a
  circle round `(0, 0, -r)`, facing its centre, head height, pvp hit size. Seats go **clockwise seen from above**: seat 0 at
  the origin looking down −z, seat 1 on its left. Radius `party.radiusBySeats` (2 seats = 4.5 m → exactly the 9 m duel).
- **Frames instead of z** — every fighter has `facing`, `lateral` (side-step axis: world +x in the duel, own right in the
  circle) and `anchor`; every projectile its `axis` (attacker seat → target seat). Shield planes, body planes, ground-wave
  lanes (`slam` laneX = offset from that line, `slamLaneAt`), dodges, creature hover/guard spots, sparks, portal drop,
  beams and the resting hand use them. In the duel all of these are exactly ±x/±z, so old matches compute bit-for-bit the same.
  Gift: near the circle centre (`party.giftOffset`). Wind: world axis (`windAxis` in a seat view). Bots stay duel-only.
- **Rules** — FFA = team per seat; teams = 0/1 per seat (`partyTeams`, default alternating). Shots only ever hit the fighter they
  were aimed at, so splash/waves/beams/creatures/reflections can't touch teammates; `setTarget` refuses teammates. Circle only:
  a KO adds `{ type: 'eliminated', fighterId, place }`, anyone attacking the fallen turns to the nearest opponent in front
  (`target` event), creatures retarget too; `placements(state)` ranks everyone. The fallen stay in the state, can't act.
- **Ids & seat view** — world ids `p0…p5` (seat = number, host = p0). `toSeatView(world, seat)` turns the world about the
  centre so that seat is at z = 0 looking −z, renames it `me`, swaps its team with 0 and puts it first (others clockwise).
  `pointToSeat/FromSeat`, `dirToSeat/FromSeat`, `eventsForSeat`, `actionFromSeat`, `applySeatAction`, `applySeatHand`.
  Dodge dir / laneX / creature side are per-fighter lateral, so they cross frames unchanged. The pvp duel is the special case
  (seat 1 = `mirrorState`/`mirrorAction`/`mirrorEvent`).
- **Turn to aim** — `pickTargetByYaw(view, yaw, current)` (yaw 0 = my facing, + = left; cone `party.targetConeDeg` 35°,
  hysteresis `targeting.switchMarginDeg`), `bearingOf(view, id)` for arrows (6 seats: neighbours at ±60°, ±30°, 0°).
- **Messages** (cap `'party'`, `NET_CAPS_PARTY`; `NET_VERSION` unchanged): `hello` (card + caps) → host `partyJoinCheck`
  (older build = only a 1v1 with the host alone, legacy mirror protocol; else `refuse`) → `roster` (seats, teams, mode, you) →
  `start` with `party: { mode, you, players, teams, rules: { arOnly: true, gifts } }` → host broadcasts WORLD-frame `world` /
  `wevents`, guests send `act` / `hand` in their own view. Snapshot rate `snapshotHz(link, guests)`: direct 20→10 Hz,
  relay 7→4 Hz (one broadcast for everyone; Supabase allows ~10 msgs/s per client).
- **Realtime ink** (each player toggles it: `inkpref`) — `{ t: 'ink', s, c, p, done?, clear?, from? }`: stroke id, chunk number,
  ≤ 24 points quantised 0..1000 in card space; flushed every 66 ms direct / 250 ms relay; host forwards with `from`.
  `inkChunk` / `inkClear` (sender), `decodeInk` / `mergeInk` / `inkPolylines` / `pruneInk` (receiver, lost chunk = gap, fades 2.5 s).

## Party (2–6 players) — room, transport, battle, phase 2
- **Transport** (`lib/games/p2p.ts`) — star topology: the host opens `openHub(signal, { maxPeers: 5 })`, one signalling channel
  per room, every message tagged `from`/`to`; each guest is an ordinary `openLink` (1:1 legacy path untouched). Relay mode
  packs every guest's messages into **one** broadcast per flush (`packRelay`: one guest → the classic `{ to, batch }` older
  builds read; several → `{ to: '*', multi, all }`, `unpackRelay`). `groupLink` = all guests as one link (status, emotes, leave).
- **Room** (`party-room.ts` pure reducers + `components/.../party-room.tsx`) — host: code + QR, ≤ 6 seats with avatar / name /
  glove / ready / camera, kick (tap twice), **Mỗi người một phe / 2 đội** (tap a name to switch team, counts shown), circle
  diagram + "bên trái bạn là X, bên phải là Y" (2 players: đứng đối diện). Start when ≥ 2, everyone ready, every camera
  opened, both teams filled (`roomStartCheck`, Vietnamese reasons). AR is mandatory: ready opens the camera and asks for the
  motion sensor; a failed camera = not ready. Late joiners are refused while a match runs; rematch keeps room and seats.
  Guests see the same room read-only with their own seat highlighted. An older build joining = classic 1v1 (legacy mirror).
- **Battle** — the host runs the engine on its own seat-0 view (`hostViewToWorld`, `hostEventsToWorld`, `applyGuestAction`)
  and broadcasts the WORLD at `snapshotHz`; each guest renders `toSeatView(world, mySeat)`. Every other seat stands on the
  circle facing the middle (one mage look per seat, ring at the feet: blue teammate / red opponent), name + HP tag above,
  edge arrows when off screen. Calibrate card first ("Nhìn vào giữa vòng tròn…"); the gyro (yaw ±110°) picks the target
  (`pickTargetByYaw`), tap a chip in the top strip to pick by hand. Incoming rings use each shot's own shield plane; aim and
  slam lanes are square to the chosen opponent (`pointOnAimPlane`, `slamLaneAt`). A phone gone > 8 s is out (`forfeit`).
  Eliminated players spectate; results list places (teams: team result).
- **Realtime ink** — "👀 Xem đối thủ vẽ (realtime)" in the room and the ⏸ menu (persisted, default on, each player alone);
  off = only the "đang vẽ…" telegraph. Strokes stream at `inkFlushMs`, the host forwards to those who want them, the card
  floats over the drawer's tag and fades.
- **Test hook** — only with `?net=local`: `window.__ddParty` (`setYaw`, `fire`, `scribble`, `info`, `calibrate`);
  `?net=local&legacy=1` shows the previous build's 1v1 room to test old ↔ new phones.

## Balance pass (Dec 2026)
- `__tests__/lib/doodle-duel-balance.test.ts`: sim vs a "human proxy" (bot brain on the player's side, Thường-like pace, cannot strafe, no dodge) + vs idle + bot vs bot + bosses. `DUEL_SIM_SEEDS=100 DUEL_SIM_REPORT=1` prints the tables.
- Before → after (100 seeds, human win %): Dễ 91 → 89, Thường 60 → 63, Khó 12 → 30, Ác Mộng 0 → 1. Changes: Khó think 1.7–2.6 → 2.1–3.0 s, misdraw 0.07 → 0.1, strafe 1.6 → 1.3, HP 115 → 105; Ác Mộng think 1.0–1.6 → 1.4–2.1 s, strafe 2.2 → 1.8, HP 135 → 125; Dễ HP 90 → 100 (longer matches); Bom Mắm Tôm 8 → 11 dmg (was 0.40× attack median).
- Open: Ác Mộng stays ~0–8 % for the proxy unless it is paced like Khó; matches vs the proxy are 32–52 s (goal 60–120); bots block ~0.1 attacks per match (they draw a shield only after a shot is already flying).

## Siêu Anh Hùng — hero gadgets with hand signs (v116)
- 6 original items (own names and primitive models, no film IP): `web-shooter` 🤟 (gun, 3 shots, status `webbed` 2.5 s: no side-step, the victim's missiles fly at ×0.65 speed), `repulsor-glove` ✋ (new use `blast`: hold 0.5 s to charge, `fireBlast` scales damage 0.45–1.0 by charge, needs ≥ 0.4), `rage-fist` ✊ (slam, wide 1.35 lane + self haste via `selfStatus`), `six-gem-gauntlet` 🫰 (new use `snap`, weight 1.5: `snapFingers` strips the target's held item/shield and deals 16; a target mid-dodge is missed; 900 ms bot telegraph), `boomerang-shield` (shield you can flick: flies, comes back to the free hand, `throws: 2`, keeps its expiry), `portal-ring` (shield `portal`: swallows the next enemy missile and drops it on the sender from above, ignoring their shield).
- Camera signs: `lib/games/doodle-duel/hand-sign.ts` (classifySign spider/palm + SignTracker hysteresis, SnapDetector pinch → fast release, SignPenGate so 🤟 never starts a drawing, DoubleTap = touch snap). hand-pose.ts is unchanged. Gauntlets are worn (`grip: 'worn'`); the glove curls into the sign while it is made (`signHoldFor`).
- Online: actions `blast`/`snap`; peers announce cap `heroes`; a rival without it never gets the pack dealt (`heroWeightsFor`).
- Sim (100 seeds): damage per cast × attack median — repulsor 1.54, six-gem 1.39, rage-fist 0.99, web-shooter 0.98; webbed uptime 1 %; human proxy Dễ 96 / Thường 56 / Khó 17 / Ác Mộng 0 %.
- Web shooter presentation (v117): palm-up rest / 🤟 aim pose (`WEB_PALM_REST`, `WEB_PALM_UP` in grip.ts); the hold is `free` — a camera hand is drawn exactly as tracked and the shooter rides on the tracked wrist (`handQuat · rest.frame⁻¹`); each own shot kicks the hand (`web-shooter-fx.ts` `recoilKick`, 200 ms, smaller with reduced motion) and a pooled strand runs from the nozzle to the blob (`strandPoints` / `strandOpacity`), lingering ~0.4 s after it sticks.

## Đỡ hoàn hảo — reading the wind-up pays (Dec 2026)
- Engine: a block within `DUEL_CONFIG.shield.perfectWindowMs` (800 ms) of the shield appearing is perfect → no charge used, drawing cooldown ends, a flying attack goes back ×`perfectReflectDamage` (1.5). Event `perfect-block` (UI can show "Đỡ hoàn hảo!").
- Shield hitbox radii ×1.4 (star 0.24, pan 0.18, mirror 0.17, umbrella 0.34, magnet 0.22, fan 0.28, ice wall 0.35, bánh chưng 0.31, magnet-pan 0.22); codex "big shield" threshold 0.22 → 0.3.
- Bots: `readWindUp` 0.1 / 0.25 / 0.4 / 0.5 — answer the enemy's attack glyph / wind-up with a shield timed to come up just before it lands; reactive shields only when they can be up in time; a held shield always tracks the shot and guards the attack line.
- Sim (200 seeds, reader vs attack-only stand-in): Thường 63 % vs 63 %, Khó 40 % vs 28 % (before: 19 % vs 67 %, 9 % vs 35 %). Bots block 0.1–0.9 attacks/match (was ~0.1). Shield uptime ≤ 10 %, no draws, matches 33–63 s.

## Sân Trường arena (v33)
- Arena `school`: floor `court` (wide concrete), `School` props — `SchoolBuilding` (2 floors, instanced windows, canvas sign, roof prism) 9 m behind the back edge, 2 `PhuongTree` (instanced blossom clumps), red petal `Snowfall`, `SchoolDrum`, `Chalkboard` (canvas glyph doodles), stone benches. Music `school`: C major pentatonic, 124 bpm, square lead.

## Match report (v32)
- `match-report.ts` (pure): `reportEvents` sums `hit` / `beam-hit` damage per weapon into `dealt` / `taken` (self-hits skipped) and keeps the biggest hit; `sampleHp` adds one HP sample per second of fight time (max 400), `closeHp` pins the final values; `topDamage` for the bars.
- `match-report-panel.tsx`: SVG line chart (you = accent-soft solid, opponent = gray dashed, direct end labels, tap/hover crosshair + tooltip) and top-5 damage bars with a dealt/taken toggle. Hidden in the tutorial.

## New daily mutators + blossom glove (v31)
- `MatchRules.giftGap` (× wait between gifts, first gift × min(1, giftGap)) and `MatchRules.fusionDeal` (× `fusionDealChance`, capped 0.95). Mutator `gifts: true` turns gifts on for the daily even with the lobby switch off.
- Mutators: `gift-rain` (giftGap 0.35 → ~3× gifts), `ice-age` (snowball 3, ice-wall 3, cocoa 2.5), `alchemy` (fusionDeal 2.2).
- Glove `blossom` (fx `petal`: flat pink flakes drifting sideways), unlock `boss-snowqueen`.

## Nữ Hoàng Tuyết + ice fusions (v30)
- Fusions `ice-arrow` (bow + snowball: bow, 26 dmg, speed 38, chill 6 s) and `ice-gun` (water-gun + snowball: gun ×5, 7 dmg, chill 2.5 s each).
- Boss `snow-queen` (3★, 165 HP, look `snowqueen`, `arena: 'noel'` = home arena when the player's arena is "random"). Phases normal → hard (cooldown 0.9) → hard (damage 1.1, +1 shield charge, heal 10, haste 5 s); decks are snowball + bow / water-gun pairs, ice wall, cocoa.
- Sim, 60 seeds, hazards on (player-bot win %, hard / nightmare): landlady 40 / 93, proctor 17 / 87, dragon 28 / 83, alchemist 32 / 87, snow queen 23 / 90 (1.5–1.8 boss fusions per match).

## Winter pack (v29)
- Status `chill` (`config.chill`): card respin × 2.2, drawing cooldown × 1.25. `BAD_STATUSES` = stun, stink, soaked, chill.
- `snowball` (line-h, throw): 12 dmg, speed 16, gravity 0.7, chill 5 s. `ice-wall` (caret, shield): 4.5 s, r 0.25, 1 charge, `chillOnBlock` 4 s on the attacker. `cocoa` (heart, eat): +12, `cleanse` → event `cleansed` with the statuses removed; bots drink it when they carry a bad status (not stun).
- Sim hard vs hard 60 seeds: snowball 7.0 dmg/cast at 11 dmg (median ≈ 10) → 12. TTK easy 79 / normal 57 / hard 46 / nightmare 43 s (unchanged).

## Hộp Quà Bí Ẩn (v28)
- `CreateGameOptions.gifts` → `GameState.giftsEnabled / gift / nextGiftAt`. `stepGifts`: first gift 20 s after the fight starts, then every 22–32 s; floats 9 s at 0.35 ≤ |x| ≤ 0.7 (off the line of fire, still on a 390 px portrait screen), y 1.0–1.7, 45–65 % of the way between the fighters (`config.gifts`).
- `stepProjectiles` 1b: the first missile (not a spark, not reflected) passing within 0.38 m + its radius takes it → `takeGift`: a random fusion weapon (quality 0.8) replaces the thrower's held weapon; the missile flies on. Events `gift-spawn / gift-taken / gift-expired`.
- Aiming: guns/bows aim at the screen point anyway; a throw flicked closer to the gift than to the opponent (within 14 % of the screen width, `throw.giftAimShare`) is aimed at the gift. Bots: `DifficultySpec.gift` 0.2 / 0.45 / 0.6 / 0.7 chance to shoot at a gift that will last ≥ 1.5 s.
- Online: only the host spawns gifts; `mirrorState` mirrors `gift.pos`. Off in the tutorial; lobby toggle `gifts` (default on).
- Sim bot vs same bot, 40 seeds, hazards on: gifts/match 2.0 / 1.5 / 1.2 / 1.3 spawned, 0.97 / 0.93 / 1.02 / 1.10 taken (easy bots get about half, nightmare 87 %); match length 76 / 52 / 44 / 43 s (gifts off: 85 / 53 / 48 / 45); win share unchanged.
- Quest `gift-1` (tier 2), achievement `gift-10` Thợ Săn Quà.

## Đêm Noel arena (v26)
- Arena `noel`: floor `snow`, `Noel` props (2 instanced-ornament trees off to the sides, gifts, 2 snowmen, light strings, `Snowfall` points 700), music theme G major 108 bpm.

## Weapon pack 4 (v25)
- `coconut` (line-v, throw): 22 dmg, speed 11, gravity 1, stun 900 ms. `kite` (triangle, throw): 14 dmg, speed 7, gravity 0, homing 3.2. `palm-fan` (s, shield): 5 s, r 0.2, 2 charges, `sweep` = blocks ground waves at any height + a swinging block costs no charge (`blocked.free`).
- Sim hard vs hard, 50 seeds: dmg/cast coconut 9.7, kite 11.6 (was 15.2 at 16 dmg → cut to 14), attack median ≈ 9.5; palm-fan 0.33 blocks/cast (star-shield 0.64). TTK easy 79 / normal 59 / hard 45 / nightmare 47 s.

## Tay trái (v24)
- `leftHanded` setting → `placeTemplateHand(..., leftHanded)` mirrors the touch-mode template hand; rest spot at 24% width. Camera mode is unchanged (landmarks are the real hand).

## Luyện tập tự chọn bài (v23)
- Lobby `practiceDeck` (≤ 8 ids, saved in settings) → `BattleSettings.practiceDeck` → the player's `FighterSpec.deck` (picked 1, rest 0) and the first cards.
- Recognition dedupes glyphs among ready cards (twins used to cancel out: ratio 1 → reject); with twins, the card that fuses with the held weapon wins.

## Lão Giả Kim (v22)
- 4th boss `alchemist` (3★, 160 HP): every phase deck is fusion pairs; phases normal → hard (cooldown ×0.85) → hard (damage ×1.1, heal 12, haste 5s). Bot `fuse` comes from the brain (normal 0.35, hard 0.7).
- Sim, bot player vs boss (60 seeds): hard 13%, nightmare 82%; boss fuses ~1.1×/match. (Same run for the others: landlady 28/87, proctor 13/83, dragon 27/80.) First try had 170 HP + nightmare brain in phase 3 → 0% / 52%, too hard.

## Nhiệm vụ hằng ngày & Lịch sử (v21)
- `quests.ts`: 16 quests in 3 tiers; `questsForDay(date)` picks one per tier from an FNV hash of the date (same for everyone). Progress resets each local day; all 3 done → streak (+1 if yesterday was full, else 1).
- `applyQuestMatch` also prepends a compact `MatchRecord` (max 20) → lobby history with win rate.
- Quests skip tutorial matches; practice counts only for quests that say so (perfects, blocks, eats, reflects, fusions).
- `Profile.questsDone` / `fusions`; achievements fuse-1, fuse-25, quests-15 (→ 🖌️ Găng Mực Tàu).

## Hợp Thể (v20)
- Holding weapon A and casting its partner card B fuses them (`FUSIONS` in `weapons.ts`, weight 0 — never dealt). Quality = max of the two drawings; event `fused`.
- Recipes: bow+fireball → fire-arrow, fireball+water-balloon → steam-bomb, thunder-hammer+water-gun → storm-hammer, frying-pan+magnet → magnet-pan, pho-bo+lau-thai → hotpot-deluxe.
- The card re-dealt after a cast is a partner of the new held weapon with `fusionDealChance` 0.35.
- Bots: `fuse` per difficulty (0.1 / 0.35 / 0.7 / 0.9); they keep the weapon (shields still block), wait out the draw cooldown and draw the partner (telegraphed intent).
- Touch: "⚗️ Hợp" arms the next press as drawing. Camera: just keep drawing.
- Sim (bot vs bot, 40 seeds): fusions per match easy 0.13 / normal 0.30 / hard 0.72 / nightmare 0.70; TTK hard 50.4 → 48.9s, nightmare 44.0 → 41.9s. Fusing bot vs same bot without fusion (120 seeds): hard 47%, nightmare 56% — a treat, not a must.

## Luyện Vẽ (v19)
`trainer.ts`: chấm nét vẽ bằng chính `recognize` của trận, ứng viên = hình mục tiêu + 3 hình gây nhiễu không na ná
(giống một tay bài). Nếu so với cả 15 hình mà hình khác gần hơn → báo "trông giống…", nếu vẫn được nhận thì × 0.5
điểm. Lưu `doodle-duel-trainer-v1` (lần vẽ, nhận ra, cao nhất, tổng, hoàn hảo). Sao: ★ TB ≥ 55% (≥3 lần), ★★ có
Hoàn hảo, ★★★ ≥5 lần TB ≥ 75%. Ôn 10 hình: 5 hình yếu nhất ×2 + phần còn lại, không lặp liền nhau.

## Tập Đỡ Đòn (v44)

- `lib/games/doodle-duel/drill.ts`: bộ bài người chơi chỉ có phòng thủ, bộ bài bù nhìn chỉ có tấn công; điểm = đỡ + 2×(phản/hút); sao theo tỉ lệ chặn (≥6 lượt; 30/50/70% — chỉnh theo mô phỏng: bot Ác Mộng phòng thủ chặn TB 47%, trung bình 1,4⭐; bot Khó 0,75⭐); kỷ lục ở `doodle-duel-drill-v1`.
- Engine: `CreateGameOptions.timeLimitMs` → `state.endsAt`; hết giờ phát `time-up`, đội có tỉ lệ máu cao hơn thắng (hòa → null).
- Bot bắt đầu ở mức Thường, lên Khó khi còn nửa thời gian. Không có phân tâm, quà, bài ép.

## Tập Bắn Bia (v46)

- Cùng `drill.ts` (`DrillKind = 'shield' | 'aim'`): bạn chỉ có bài `attack`, bù nhìn chỉ có bài `defense`; điểm = sát thương gây ra; sao theo `AIM_STAR_DAMAGE` [70, 140, 210]; kỷ lục ở `doodle-duel-aim-v1`.
- Mô phỏng 12 trận/mức (bot tấn công vs bù nhìn Thường→Khó): Dễ TB 74, Thường 108, Khó 151, Ác Mộng 220 sát thương; tỉ lệ trúng ~75-82%.

## Gói Trung Thu (v48)

- `den-ong-sao` (s, throw): 13 dmg, speed 9, homing 4, `bounces: 1` — engine `shieldOutcome`: một lần chặn thường (không phản / hút) thì đèn bật lên và lùi lại (`DUEL_CONFIG.lantern`), được bay ra xa trong `returnMs` rồi bám lại; mỗi lần chặn vẫn tốn 1 lượt khiên. Sự kiện `bounced`.
- `tho-ngoc` (infinity, summon): 20 máu, 10 s, ném 4 dmg mỗi 1,4 s.
- Hợp thể `ruoc-den` = den-ong-sao + fireworks: 22 dmg, `bounces: 2`.
- Mutator `trung-thu` (đèn ×3, thỏ ×3, trọng lực 0,7; không đi cùng `moon`).
- Mô phỏng 120 trận máy-máy (sát thương / lượt vẽ, trung vị 11,2): đèn 8,4 (0,76× — giá trị thật nằm ở việc đốt lượt khiên), thỏ 20,0 (< Rồng Giấy 21,5), Rước Đèn 16,1.

## Sân Đêm Rằm Trung Thu (v49)

- `arenas.ts` id `trung-thu` (sàn gạch, trăng tròn bên phải đối thủ); props trong `arena-props.tsx` (`TrungThu`: Dinh, Banyan + chú Cuội, StarLanternPole dùng lại `StarLantern` của vũ khí, LanternParade chạy vòng 22 m, MamCo, đom đóm).
- Nhạc `trung-thu` 100 bpm, ngũ cung E. Nhiệm vụ `ram-play`, `lantern-3`.

## Trùm Chị Hằng (v50)

- `boss.ts` id `chi-hang`, look `chihang` (tóc búi, trâm trăng khuyết, vầng trăng sau đầu, Thỏ Ngọc `MoonRabbit` nhảy vòng), sân `trung-thu`, 150 máu, 3 sao.
- Pha: Thường (đèn 3,5 · gương 1,2 · diều 2 · thỏ 1,2) → Khó, hồi chiêu 0,92 (thỏ 3 · đèn 3 · bóng nước 2 · khiên sao 1,5) → Khó, sát thương 1,1, +6 máu, hồi dần 5 s.
- Mô phỏng 60 trận/mức: người chơi máy Khó thắng 15%, Ác Mộng 78% (cùng nhóm với Nữ Hoàng Tuyết 13/83, Rồng 21/75). Gương Thần ở 2/1,5 làm Ác Mộng chỉ còn 73% → hạ xuống 1,2/1.
- Thành tựu `boss-hang` → găng `moon` (Găng Cung Trăng).

## Thẻ Chiến Binh (v51)

- `lib/games/doodle-duel/player-card.ts` (thuần): `favoriteWeapon`, `playstyleTitle` (thứ tự luật: tân binh < 3 trận → phản đòn → giả kim → thư pháp → bức tường → ăn uống → theo loại món tủ), `buildPlayerCard` (hạng theo `rank.best`, 6 huy hiệu mở gần nhất).
- `components/games/doodle-duel/player-card.tsx`: vẽ canvas 1080×1350 bằng bảng màu cố định, chia sẻ bằng Web Share (file) hoặc tải PNG.

## Trùm Ác Mộng (v52)

- `nightmareBoss(spec)` (thuần): mỗi pha nâng não một bậc (Thường→Khó→Ác Mộng), máu ×`BOSS_NIGHTMARE.hp` (1,1), giữ nguyên id/bộ bài. Mở khi `records[id].wins > 0`; `BossRecord.nmWins`; hồ sơ `nightmareBosses`, thành tựu `boss-nm-1`, `boss-nm-all`.
- Mô phỏng 24 trận/trùm, người chơi máy Ác Mộng: trùm thường 79-96% → chỉ nâng não còn 13-50%. Thử thêm máu ×1,25 + hồi chiêu ×0,9 + hồi máu → 0-33% (quá khó) nên bỏ. Bản cuối (não + máu ×1,1): bà chủ trọ 50, giám thị 13, rồng 38, giả kim 21, nữ hoàng tuyết 8, Táo Quân 17, Chị Hằng 8 (%).

## Sự kiện mùa (v53)

- `lib/games/doodle-duel/events.ts`: `SEASON_EVENTS` (noel 15/12–31/12, tet 20/1–25/2, trung-thu 1/9–30/9), `eventFor(date)`, `eventDaysLeft`. Mỗi sự kiện: sân, trùm gợi ý, `rules` (trọng số bài, bể phân tâm).
- `BattleSettings.rules` mới (chỉ dùng khi không có Thử Thách Hôm Nay). Trận sự kiện tính hạng như trận thường theo độ khó đang chọn (Luyện tập → Thường).

## Phân tâm Thả Đèn Trời (v54)

- `hazards.ts` id `sky-lanterns` (9 s, máy chậm ×1,1, vẽ hỏng +3%). UI DOM trong `battle.tsx`: 6 đèn bay lên lần lượt (5,5 s/lượt, lệch 0,9 s), chạm để thả; tôn trọng `prefers-reduced-motion` (đèn đứng yên). Có trong bể phân tâm của mutator `trung-thu` và sự kiện Trung Thu.

## Gói Giáng Sinh v55

- 🍭 **Kẹo Gậy** (`keo-gay`, glyph line-v, attack): 6 dmg, tốc độ 20, choáng 0.6s. Sim: 13.0 dmg/lượt vẽ (≈1.2× trung vị, móng vuốt 14.5).
- 🎅 **Ông Già Noel** (`ong-gia-noel`, glyph heart, summon): 16 máu, sống 9s, ném hộp quà 5 dmg mỗi 1.6s. Sim với nhịp 1.5s là 20.9 dmg/lượt (1.93×), cao nhất nhóm triệu hồi; đã giãn sang 1.6s. Chạy lại (120 trận máy-máy): Noel 20.4, Thỏ Ngọc 20.7, Rồng Giấy 18.3, trung vị 11.0 — ngang hàng các món triệu hồi khác (triệu hồi vốn chậm và dễ bị bắn rơi).
- Sự kiện Giáng Sinh tăng trọng số 2 món này ×3.

## Ông Già Tuyết v61

Hợp thể `ong-gia-tuyet` = `ong-gia-noel` + `snowball` (triệu hồi: 22 máu, 10s, 5 dmg mỗi 1.6s, chill 2.5s).
Engine: đạn của sinh vật triệu hồi giờ mang `fire.onHit` nếu có (trước đây luôn null); các sinh vật cũ không có `onHit` nên không đổi.
Sim (150 trận máy-máy, Noel/Cầu Tuyết ×4 để máy hay hợp thể): Ông Già Tuyết 27.3 dmg/lần (54 lần), ngang các món hợp thể khác (Mũi Tên Lửa 23.9, Pháo Lì Xì 23.8, Mũi Tên Băng 19.2); Ông Già Noel thường 15.0. Giữ nguyên.

## Kính Đóng Băng v58

- Hazard `frost-glass` (9s, bot chậm ×1.1, vẽ hỏng +3%): lớp băng phủ dải 10–80% chiều cao màn hình (chừa thanh máu và lá bài).
- Lau theo đường tay đi qua (nội suy giữa các khung hình); lưới 10×16 ô, sạch ≥ 60% thì tan hết. Thử nghiệm: 3 lần vuốt ngang là tan.
- Logic lưới ở `lib/games/doodle-duel/frost.ts`, có test riêng.

## Cân bằng v59 (150 trận máy-máy, mọi món cùng trọng số, Thường/Khó/Ác Mộng)

Trung vị tấn công 9.9, triệu hồi 21. Kẹo Gậy 13.8 (1.40×, cộng choáng) → damage 6→5: 12.1 (1.22×).
Vuốt Người Sói 14.5 (1.47×) sát ngưỡng — theo dõi. Món hợp thể (Mũi Tên Lửa/Băng, Pháo Lì Xì) cao 2–2.6× là chủ ý (tốn 2 lá).
Thấp có hiệu ứng bù giữ nguyên như v43 (Cầu Tuyết, Gà, Bóng Nước, Mắm Tôm). Mèo Thần Tài 0 sát thương (ra tiền/buff). Trận trung bình 55s.

## Cân bằng v43 (sát thương/lượt vẽ, 120 trận máy-máy: Khó, Thường, Ác Mộng)
Trung vị món tấn công ≈ 10. Kính Laser 20.4 (≈2×; bot ngắm tia gần như hoàn hảo và ít giơ khiên) → beamDps 9→7: 16.8.
Cầu Lửa 6.5 → tốc độ 15→17: 7.2–7.6. Thấp nhưng giữ nguyên vì có hiệu ứng bù: Mắm Tôm 3.9 (thối), Bóng Nước 3.2 (ướt),
Cầu Tuyết 3.9 (lạnh), Gà 3.8 (hên xui, có trứng hồi máu). Trùm sau khi chỉnh (bot Khó / Ác Mộng, 24 seed): Bà Chủ Trọ
58/96, Giám Thị 8/88, Rồng 21/75, Giả Kim 33/96, Nữ Hoàng Tuyết 13/83, Táo Quân 29/88.

## Múa Lân (v41)
Hazard `lion-dance` (8s): lớp DOM trong `battle.tsx` lắc qua lại (CSS keyframes; `prefers-reduced-motion` thì đứng yên),
chạm để đuổi đi. Bot chậm ×1.1. Luật ngày `tet` bật hazard và chỉ dùng múa lân. Luyện tập có `?hazard=<id>` để thử một
hazard lặp lại.

## Sổ tay sưu tầm (v40)
Sảnh đọc `profile.weapons` (đếm theo lượt vẽ, gồm cả id Hợp Thể) để ghi ×N / làm mờ món chưa vẽ và ẩn tên công thức chưa mở.
`distinctFusions` + thành tựu `fuse-all`. Món Hợp Thể không tính vào `arsenal`.

## Hợp Thể Tết (v39)
`cat-fortune` (lucky-cat + li-xi: 28 máu, hồi 4/1.5s trong 12s ≈ 32 máu) và `firecracker` (fireworks + li-xi: 18 + 7 tia × 5).
Test sức mạnh Hợp Thể giờ tính cả tổng máu mèo hồi được.

## Mèo Thần Tài (v38)
Triệu hồi `lucky-cat` (`creature.guardHeal`): không bắn, đứng ở `guardPoint` cạnh chủ (`config.creatures`: lệch 0.38m,
cao 0.5m, phía trước 1.8m — vừa khung hình điện thoại dọc), hồi 3 máu mỗi 1.5s trong 10s. Đòn địch bay trúng thì mèo mất
máu (18). Bot săn mèo như săn rồng (`creatureGoal`). Mô phỏng 40 trận: ~0.7 mèo/trận, ~16–19 máu/mèo; trận dài thêm
49→52s (Khó) và 61→69s (Thường). Nếu chia mèo ×6 thì trận dài gấp đôi — không đưa vào luật ngày.

## Phố Hoa Ngày Tết (v37)
Arena `tet`: `Tet()` trong `arena-props.tsx` — phố cổ (`OldQuarter`), mai vàng (dùng lại `PhuongTree` với `palette`),
câu đối, bánh chưng, pháo hoa trên trời (`SkyFireworks`, 4 chùm luân phiên). Nhạc "Xuân đã về" 118 bpm.

## Táo Quân (v36)
Trùm 3★, 160 máu, sân Phố Hoa Ngày Tết (v37). Giai đoạn: Thường → Khó (hồi chiêu ×0.92) → Khó (sát thương ×1.1, +6 máu, nhanh tay 5s).
Bộ bài nghiêng về Pháo Hoa Tết, Bánh Chưng, Lì Xì. Bản đầu (170 máu, hồi dần 6s, Bánh Chưng ×2.5) quá khó — bot Khó chỉ
thắng 10%, Ác Mộng 70%; sau khi chỉnh: 33% / 83% (30 seed), ngang các trùm 3★ khác. Không thêm vào Đại Chiến Trùm
(giữ 5 trùm). Thưởng: thành tựu `boss-tao` → găng `carp`.

## Gói Tết (v35)
- **Bao Lì Xì** (`lucky`, eat): mở ra theo `LIXI_OUTCOMES` (35% vũ khí Hợp Thể vào tay, 30% +20 máu, 20% nhanh tay 7s
  + hồi dần 4s, 15% "tiền âm phủ" +2). Số liệu ở `config.liXi`. Bot mở khi không bị đánh tới (50%).
- **Bánh Chưng** (shield `healOnBlock: 5`): r 0.22, 2 lần đỡ, 5.5s.
- Luật ngày `tet`. Mô phỏng 40 trận/cặp: thời lượng trận không đổi (Khó vs Khó 47s, Thường vs Thường 58→61s);
  bot mở lì xì ~0.3 lần/trận, ngang các món hồi máu khác.

## Đại Chiến Trùm (v34)
`boss-rush.ts` (thuần, có test): 5 trùm theo `RUSH_ORDER`, người chơi 130 máu mang qua các trận, thắng thì hồi
50% máu đã mất (`rushWin`), trùm còn 75% máu. Kỷ lục lưu ở `doodle-duel-rush-v1` (lần thử, phá đảo, trùm xa nhất,
thời gian nhanh nhất). Mô phỏng 40 seed (bot đóng vai người): Thường gần như dừng ở trùm 1, Khó phá đảo 1/40
(đa số dừng ở trùm 2–3), Ác Mộng phá đảo 36/40 (~191s). Là thử thách cuối game, cố ý khó.

## Đấu Trùm (v18)
`boss.ts`: 3 trùm × 3 giai đoạn (ngưỡng máu 100% / 66% / 33%). Trùm vẫn chơi đúng luật như bot: mỗi giai đoạn chỉ
đổi bộ não bot (độ khó), `mods`, bộ bài (`deck` — món trong deck × trọng số, món ngoài deck × 0.2), hồi máu và
1 trạng thái (tăng tốc / cay). Engine: `GameState.boss`, `Fighter.deck`, sự kiện `boss-phase` (chia lại bài từ
deck mới). Mô phỏng 80 trận (bot người chơi Khó / Ác Mộng thắng): Bà Chủ Trọ 11% / 65%, Thầy Giám Thị 10% / 64%,
Rồng Giấy Tết 8% / 48% — nằm giữa Khó (Khó vs Khó 30%) và Ác Mộng (Ác Mộng vs Ác Mộng 25%). Không tính điểm hạng.

## Nhạc nền (v16)
`music.ts` (thuần, có seed): mỗi đấu trường một `MusicTheme` (bpm, giọng, thang âm, vòng hợp âm 4 ô nhịp, lưới
trống 16 bước, swing). `barNotes(theme, bar, intensity, seed)` sinh pad + bass + trống + giai điệu (đi bộ theo
thang âm, cùng nhịp điệu trong 1 vòng, đổi ở ô cuối). `intensityFor(hp mình, hp địch)` 0.25 → 1 khi ai đó thấp máu:
thêm kick/snare, hi-hat dày gấp đôi, bass chồng quãng tám. `music-player.ts` lên lịch nốt trước 0.35s bằng Web Audio
(dùng chung AudioContext với `sfx.ts`), mờ dần khi hết trận. Cài đặt `music` (mặc định bật, cần Âm thanh bật).

## Hiệu ứng âm thanh vũ khí
Không dùng file âm thanh: mọi tiếng đều tổng hợp bằng Web Audio. `weapon-fx.ts` (dữ liệu thuần) cho mỗi món 3 tiếng
`cast` / `launch` / `impact`, dựng để nghe là nhận ra ngay (súng nước "xịt" có áp lực, chảo gang "BOONG" ngân dài,
dừa "cốc" rỗng, tơ nhện "thwip", găng phản lực rít lên rồi "FWOOM", búng tay + hợp âm vũ trụ dội ngược, gà gáy,
ong vò vẽ vo ve, mèo "meo", "ho ho ho"…). Mỗi nốt có thể thêm: envelope (`attack`/`hold`/`curve`), trượt cao độ
(`slide`/`glide`), `vibrato`, `fm` (kim loại, chuông), `unison`, quét lọc (`ff`→`fto`), màu nhiễu (`white`/`pink`/
`brown`), `drive` (bão hoà) và `space` (gửi vào 1 reverb phòng tạo bằng thủ tục). `synth.ts` (thuần, có test): đường
envelope, đường soft-clip, nhiễu màu, impulse reverb, ngân sách 64 nguồn âm. Bảng `MIX` cân âm lượng giữa các món
(đo offline: cast ≈ −30, launch ≈ −26, impact ≈ −24 dB A, đòn nặng to hơn 3 dB). Bus: compressor knee hẹp + limiter.

## Leo hạng (v15)
`rank.ts`: điểm hạng cho trận với máy (Dễ/Thường/Khó/Ác Mộng) và online; luyện tập, Leo Tháp, Thử Thách Hôm Nay
không tính. Bậc: Đồng 0 · Bạc 100 · Vàng 250 · Bạch Kim 450 · Kim Cương 700 · Huyền Thoại 1000.
Thắng +8/15/24/34 (online 26), thua −16/12/8/4 (online 12). Thắng đối thủ dưới "bậc thoải mái" (Dễ ≤ Bạc,
Thường ≤ Vàng, Khó ≤ Bạch Kim) thì điểm giảm một nửa mỗi bậc vượt. Thưởng: +25% × máu còn, +12%/trận chuỗi
thắng (tối đa 3). Thua không rớt bậc. Mô phỏng người chơi khá (thắng 80% Thường, 55% Khó, 30% Ác Mộng, đánh
đối thủ gợi ý): Bạc sau 7 trận, Vàng 16, Bạch Kim 37, Kim Cương 56, Huyền Thoại ~103.

## Leo Tháp (v7)
7 tầng (Dễ → Thường ×2 → Khó ×2 → Ác Mộng → Trùm), máu mang theo + hồi 40/tầng, 1 bùa/tầng (`tower.ts`,
modifier trong `Fighter.mods`). Mô phỏng 40 lượt, bot đóng vai người chơi: trình Thường dừng ở tầng 3–4,
trình Khó qua tầng 5 ở 60% lượt và phá đảo 12%, trình Ác Mộng phá đảo 75%.

## Hồ sơ & thành tựu (v8)
- Mỗi trận kết thúc → `recordMatch` (lib/games/doodle-duel/achievements.ts) cộng vào hồ sơ trong localStorage (`doodle-duel-profile-v1`).
- 19 thành tựu; luyện tập được tính là trận đã chơi nhưng không tính thắng.
- 3 găng huyền thoại khoá bằng thành tựu: Long Ngọc (thắng Ác Mộng), Thiên Hà (50 nét Hoàn hảo), Neon Sài Gòn (leo hết tháp). Găng chỉ đổi ngoại hình.

## Thử Thách Hôm Nay (v9)
- `daily.ts`: ngày (giờ máy) → seed → độ khó (Thường/Khó/Ác Mộng) + 2 luật biến tấu không xung đột.
- Luật trận nằm trong `GameState.rules` (trọng số chia bài, nhóm thời tiết, trọng lực, nhịp thời tiết); mod nhân vật dùng `FighterMods`.
- Ngày Ác Mộng: bot còn 72% máu. Mô phỏng bot Khó đóng vai người (30 trận/luật): mỗi luật 40–57% thắng khi gặp bot Khó,
  ngày Ác Mộng 10–23% (thử vài lần là qua), ngày Thường 83–90%.

## Đấu trường (v10)
`arenas.ts` (dữ liệu: bầu trời, sương, ánh sáng, sàn) + `scene/arena.tsx` / `scene/arena-props.tsx`. Chỉ đổi cảnh.
Online/daily lấy đấu trường theo seed để hai máy giống nhau.

## Hướng dẫn chơi (v13)
`tutorial.ts`: các bước + `advanceTutorial(step, events)` (thuần, có test). `battle.tsx` lo phần hiệu ứng: đưa lá bài
cần dùng, bù nhìn ném chậm ở bước đỡ đòn, hạ máu còn 70 ở bước ăn.

## Balance (bot vs người đứng im, trung vị 40 seed, có combo + hồi chiêu vẽ)
Dễ ~68s · Thường ~36s · Khó ~25s · Ác Mộng ~18s (người chơi biết đỡ/đánh sẽ lâu hơn nhiều — đỡ được
một đòn là cắt combo của máy). Trước khi có hồi chiêu: 65 / 30 / 21 / 13s.

## Out of scope / later phases
- ~~**Phase 2 — Nhiều người**~~ ✅ (v5): phòng mã/QR, WebRTC P2P (Supabase Realtime chỉ để báo hiệu, rơi về relay
  khi P2P hỏng), host chạy engine, snapshot 20Hz (relay 7Hz), khách gửi hành động; `netcode.ts` lật 180° góc nhìn
  + đổi id/đội nên mỗi máy đều thấy mình ở z=0. PvP: hai người cùng cao đầu, bán kính trúng 0.55m.
- **Phase 3 — Chiều sâu:** kết hợp 2 món, Boss nhiều phase, mở khóa vũ khí, bộ vũ khí theo mùa, thử thách hằng ngày.
- **Phase 4 — Polish:** nhạc nền, haptics theo vũ khí, replay highlight, nhiều sân đấu.

## Avoid
- Tên/hình nhân vật siêu anh hùng thật, và tên/đồ hoạ/nhân vật của War of Wizards — chỉ mượn thể loại & cơ chế.

## Open questions (playtest)
- Bắt tay bằng camera sau khi tay kia cầm máy có thoải mái không? Ngưỡng vung để ném có cần nới?
- Khoảng cách khiên (1.3m) và kích thước hiển thị có dễ đỡ không?
- FPS trên máy tầm trung (MediaPipe + WebGL + bloom) — nếu thấp, tự hạ chất lượng.
