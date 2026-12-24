// Tunable numbers for Doodle Duel — tweak balance here, not in the engine.

export const DUEL_CONFIG = {
  handSize: 4,
  startHp: 100,
  countdownMs: 3000,
  /** How long a used card slot "spins" before a new card lands in it. */
  spinMs: 1100,
  hasteSpinMultiplier: 0.5,
  /**
   * Only defensive items fade from your hand: a shield lasts its durationMs × (base + span × draw quality).
   * Attacks, food and summons stay until used (or replaced by your next drawing, or dropped with "Bỏ").
   */
  heldLifetime: { shieldQualityBase: 0.85, shieldQualitySpan: 0.3 },
  /** Hợp Thể: chance that the card dealt after a cast is a fusion partner of what you now hold. */
  fusionDealChance: 0.35,

  /** Drawing quality → power: min + range × quality. */
  qualityPowerMin: 0.7,
  qualityPowerRange: 0.5,

  /**
   * After a weapon appears in your hand you can't draw again for a moment —
   * long enough to use what you just drew instead of spamming glyphs.
   * Per weapon category, in ms (haste halves it).
   */
  drawCooldownMs: {
    attack: 2000,
    defense: 1500,
    support: 3000,
    summon: 4000,
  },

  /** A clean drawing ("Hoàn hảo!") also makes its card slot respin faster. */
  perfect: {
    quality: 0.85,
    spinMultiplier: 0.5,
  },

  /** Land hits in a row without getting hit: each stack adds damage. */
  combo: {
    stepBonus: 0.1,
    maxStacks: 3,
    /** No new hit within this long → the combo fades. */
    windowMs: 7000,
    /** Hits closer together than this are one volley and add a single stack. */
    minGapMs: 450,
  },

  world: {
    gravity: 9.8,
    /** Distance between the two fighters along z. */
    arenaLength: 9,
    /** Player's head (camera) — the target the opponent aims at. */
    playerHead: { x: 0, y: 1.55, z: 0 },
    playerHitRadius: 0.42,
    /** Opponent body centre height and hit radius. */
    opponentBodyY: 1.35,
    opponentHitRadius: 0.7,
    /** Multiplayer: both players are humans holding phones — same, fairer target size. */
    pvpHitRadius: 0.55,
    /** Several opponents: metres between neighbours in the line-up at the far end. */
    lineupSpacing: 2.4,
    /** How far the opponent can strafe left/right. */
    opponentStrafe: 2.4,
    groundY: 0.12,
    /** Ground shockwaves are only stopped by a shield held at least this far below the body centre (m). */
    lowShieldDrop: 0.2,
    /** Projectiles further than this from the arena are discarded. */
    outOfBounds: 18,
  },

  throw: {
    /** Upward flick speed (screen heights per second) needed to throw at all. */
    minFlickSpeed: 0.7,
    /** Flick speed that counts as a "perfect" full-power throw. */
    idealFlickSpeed: 2,
    /** 0..1 — how much the game corrects your sideways aim towards the target. */
    aimAssist: 0.65,
    /** 🎁 A flick lands within this share of the screen width of the gift: aimed at the gift. */
    giftAimShare: 0.14,
    /** Metres of vertical aim error per 1.0 of over/under-power. */
    powerVerticalError: 0.4,
    /** A throw leaves the hand once its upward speed drops below this share of the swing's peak. */
    releaseSlowdown: 0.6,
  },
  bow: {
    /** Pull distance (screen heights) for a full draw. */
    fullPull: 0.28,
    minPull: 0.05,
  },
  slam: {
    /**
     * Downward hand speed (screen heights / s) that counts as a slam. Was 1.2:
     * an open-hand camera slam over a quarter of the screen (×1.25 free-swing
     * factor) didn't register.
     */
    minSpeed: 1.0,
  },
  slash: {
    /** Sideways hand speed (screen widths / s) that counts as a swipe. */
    minSpeed: 1.1,
    waves: 3,
    spreadM: 0.5,
  },
  eat: {
    /** Hold the food below this screen fraction… */
    mouthZoneY: 0.8,
    /** …for this long to eat it. */
    holdMs: 650,
  },
  shield: {
    /** You hold a shield out at arm's length: its blocking plane is this far from your eyes (m). */
    holdDistance: 1.3,
    /** Hand speed (m/s) at impact that turns a frying-pan block into a reflect. */
    reflectSpeed: 1.1,
    reflectSpeedBoost: 1.25,
    /**
     * Đỡ hoàn hảo: a block that lands within this long after the shield appeared
     * (you raised it just in time — read the wind-up) costs no hit, ends your
     * drawing cooldown and sends a flying attack back, this much harder.
     */
    perfectWindowMs: 800,
    perfectReflectDamage: 1.5,
  },
  /** Swing / flick detection (interaction.ts). */
  swing: {
    /** Hand positions kept for velocity (ms). */
    historyMs: 140,
    /** Velocity for swings is measured over this short window, so the peak of a quick flick isn't averaged away. */
    velocityWindowMs: 90,
    /** A swing's fastest moment still counts this long afterwards (you may open your hand a bit late). */
    memoryMs: 320,
    /** A swing that ends by opening the hand still counts for this long after letting go. */
    releaseGraceMs: 220,
    /** A weapon can't be swung for this long after it appears (the gesture that summoned it isn't a swing). */
    armDelayMs: 280,
    /** Free swings (no grip, camera) must be this much faster to count, so moving your hand around doesn't throw. */
    freeSwingFactor: 1.25,
  },
  /**
   * Nghiêng & né (side-step dodge, on-screen buttons / A–D): lean towards a
   * side, then step a fixed distance. Shots aimed where you stood fly past;
   * homing ones curve after you unless you go late, and big or fast ones need
   * an early read (the wind-up). One dodge per cooldown.
   */
  dodge: {
    /** Lean phase: the body tips over and starts to shift. */
    leanMs: 120,
    /** Share of the distance already covered when the lean ends. */
    leanShare: 0.15,
    /** Step phase after the lean. */
    moveMs: 230,
    /** Metres moved sideways per dodge. */
    distance: 0.95,
    /** Can't dodge again until this long after the last one started. */
    cooldownMs: 2800,
    /** People stay within ±this of the centre line (m); bots use world.opponentStrafe. */
    maxX: 1.5,
    /** A step shorter than this (pressed against the edge) doesn't start. */
    minStep: 0.1,
    /** A shot slipped by this soon after the dodge started counts as "Né đẹp!". */
    perfectMs: 450,
    /** A shot thrown up to this long after the step ended (aimed a beat late) still credits the dodge. */
    creditMs: 150,
    /** Presentation: body / camera roll at full lean (degrees); the lean eases back over recoverMs after the step. */
    leanDeg: 8,
    recoverMs: 160,
    /** Bots save a dodge against a homing shot until it is this close (ms)… */
    botHomingLateMs: 420,
    /** …and don't try at all against homing this strong (it turns faster than any step). */
    botMaxHoming: 10,
  },

  /**
   * Siêu Anh Hùng pack (weapons.ts: web-shooter, repulsor-glove, rage-fist,
   * six-gem-gauntlet, boomerang-shield, portal-ring).
   */
  heroes: {
    /**
     * Dính tơ (webbed): can't side-step, and everything you launch flies at this share of its
     * speed (gravity and homing scaled by its square, so it follows the same path — just slower).
     */
    webbedSpeed: 0.65,
    /** Găng Phản Lực: hold this long to charge fully (it fires by itself when full). */
    blastChargeMs: 500,
    /** Letting go earlier fires only at this much charge or more (less: nothing happens). */
    blastMinCharge: 0.4,
    /** Damage × (base + span × charge). */
    blastBase: 0.45,
    blastSpan: 0.55,
    /** Vòng Cổng: where the swallowed attack reappears above its sender (m) and how fast it drops (m/s). */
    portalDropHeight: 2.6,
    portalDropSpeed: 7,
    /** Khiên Bay: a touch / camera flick must be this much faster than a throw (so moving the shield around never throws it). */
    shieldFlickFactor: 1.5,
  },

  /** Opposing projectiles closer than (r1 + r2) × this annihilate each other. */
  interceptFactor: 1.0,

  wind: {
    /** Sideways acceleration on everything in flight, m/s². */
    accel: 3.5,
  },

  /** Phở: heal this much every `everyMs` while "regen" lasts. */
  /** Ướt sũng: drawing cooldown × this. Cay xé lưỡi: damage dealt × this. */
  soakedCooldown: 1.5,
  /** Lạnh cóng (Cầu Tuyết, Tường Băng): × card respin and × drawing cooldown. */
  chill: { spin: 2.2, cooldown: 1.25 },
  /** Mèo Thần Tài: where it sits relative to its owner (m) — in view on a portrait phone, aside enough that thin shots fly past. */
  creatures: { guardSide: 0.38, guardUp: 0.5, guardAhead: 1.8 },
  /** Đèn Ông Sao: how it bounces off a shield (m/s up, share of speed sent back) and how long it may float away. */
  lantern: { bounceUp: 2.5, bounceBack: 0.35, returnMs: 2200 },
  /** Bao Lì Xì outcomes (see LIXI_OUTCOMES). */
  liXi: { fusionQuality: 0.8, jackpotHeal: 20, hasteMs: 7000, regenMs: 4000, emptyHeal: 2 },
  spicyDamage: 1.3,
  regen: {
    perTick: 2,
    everyMs: 500,
  },

  chicken: {
    giantMultiplier: 2.2,
    eggHeal: 14,
    betrayalDamage: 9,
  },

  /** 🎁 Hộp Quà Bí Ẩn: hit the floating gift to get a random fusion weapon. */
  gifts: {
    firstMs: 20000,
    gapMs: [22000, 32000] as [number, number],
    lifeMs: 9000,
    radius: 0.38,
    /** Height range (m) it floats at. */
    y: [1.0, 1.7] as [number, number],
    /** Share of the way from the player to the opponent. */
    zShare: [0.45, 0.65] as [number, number],
    /** |x| (m) it floats at: off to one side, so taking it is a choice (not on the line of fire). */
    xMin: 0.35,
    xMax: 0.7,
    /** Drawing quality the gift weapon counts as. */
    quality: 0.8,
  },

  hazards: {
    firstMs: 14000,
    gapMs: [10000, 17000] as [number, number],
    quakeShuffleMs: 2400,
  },

  /**
   * Glyph recognizer ($P point cloud + tangents). Tuned on synthetic player
   * drawings in __tests__/lib/doodle-duel-glyph-eval.test.ts — re-run it after
   * changing any of these.
   */
  recognizer: {
    /** Points every drawing / template is resampled to. */
    points: 32,
    /** A drawing may be slanted this far (°) either way and still match; V vs ^ stay apart. */
    maxRotationDeg: 24,
    /** Rotation steps tried on each side of upright (finer = slower, a bit more tolerant). */
    rotationSteps: 2,
    /** Templates are also matched this much wider / taller (1 = off). */
    maxStretch: 1.25,
    /** Distance added to a stretched match. */
    stretchPenalty: 0.1,
    /** Pen-up gaps shorter than this share of the drawing's size are bridged (every glyph is one stroke). */
    bridgeGap: 0.3,
    /** Distance (32-point $P units) at or below which a drawing scores 100%. */
    perfectDistance: 0.55,
    /** A careful drawing lands around here… */
    goodDistance: 1.0,
    /** …and scores this. */
    goodQuality: 0.8,
    /** Distance at or above which a drawing matches nothing — whatever the hand. */
    rejectDistance: 1.4,
    /** What a drawing that only just passes scores (a scribble never beats a careful drawing). */
    edgeQuality: 0.3,
    /** best/second distance in the hand above which it is too ambiguous to pick. */
    rejectRatio: 0.9,
  },

  /**
   * Several opponents: you attack the one nearest the middle of your view.
   * Turning the camera (gyro look-around) changes target, with hysteresis.
   */
  targeting: {
    /** A new opponent must sit this many degrees closer to the view's centre than the current one to take over. */
    switchMarginDeg: 6,
    /** After tapping a target chip, the aim leaves that choice alone for this long (ms). */
    manualHoldMs: 2500,
  },

  /**
   * Party (2–6 humans online, standing in a circle — see party.ts and
   * docs/games/doodle-duel.md "Party"). Seats sit evenly on a circle, each facing
   * its centre; seat 0 is at the origin looking down -z (where every phone's
   * local player always is), so the centre is (0, 0, -radius).
   */
  party: {
    minPlayers: 2,
    maxPlayers: 6,
    /**
     * Circle radius (m) by number of seats (index = seats). 2 seats = half the duel
     * length, so a 1v1 in the circle is exactly today's duel (9 m apart). More
     * seats widen it a little so neighbours (chord 2·r·sin(π/N)) aren't too close
     * to read a wind-up: 3 → 7.8 m, 4 → 6.8 m, 5 → 6.1 m, 6 → 5.6 m between
     * neighbours; the farthest seat is ≤ 11.2 m away.
     */
    radiusBySeats: [4.5, 4.5, 4.5, 4.5, 4.8, 5.2, 5.6] as readonly number[],
    /** 🎁 floats this far (m) from the circle centre (random direction), so it isn't on the line between two opposite seats. */
    giftOffset: [0.35, 0.9] as [number, number],
    /**
     * Turn-to-aim (pickTargetByYaw): an opponent counts as "looked at" within this
     * many degrees of the view's centre. Neighbours sit 180°/N apart as seen from a
     * seat (30° with 6 players), so 35° always reaches the nearest one.
     */
    targetConeDeg: 35,
    /**
     * Snapshots per second the host broadcasts (one WORLD-frame `world` message,
     * the same bytes for every guest; each phone turns it into its own view).
     * Index = number of guests (1…5).
     * direct (WebRTC data channel per guest): the host serialises once and sends it
     * N times — bandwidth ≈ 2–4 KB × hz × guests, so it eases off with more guests.
     * relay (Supabase Realtime broadcast, ~10 messages/s per client in total):
     * one broadcast reaches everyone, but the host also relays events, its own hand
     * and other players' ink, so snapshots get a shrinking share of those 10.
     */
    snapshotHz: {
      direct: [20, 20, 16, 14, 12, 10] as readonly number[],
      relay: [7, 7, 6, 5, 4, 4] as readonly number[],
    },
  },

  /**
   * Realtime ink (optional "see what the others are drawing"): lossy, small messages.
   * Points are in the drawing card's 0..1 square, quantised to 0..quant.
   */
  ink: {
    quant: 1000,
    /** At most this many points per message (longer chunks are thinned evenly, ends kept). */
    maxPoints: 24,
    /** How often a drawer flushes new points (ms) on a direct link / through the relay. */
    sendEveryMs: { direct: 66, relay: 250 },
    /** A remote stroke is kept this long after its last update (ms), then fades out. */
    fadeMs: 2500,
    /** At most this many strokes kept per remote player. */
    maxStrokes: 6,
    /** Stroke ids wrap at this value. */
    idWrap: 65536,
    /**
     * Đồ hoạ Mới: the remote drawing glows as a sigil in front of its owner (metres).
     * size = the drawer's whole screen square (its longer side), at least `size` and growing
     * `perMetre` × your distance so a far player's drawing stays readable; centreY = its middle's
     * height (raised so its foot stays on the floor); ahead = how far in front of them, towards
     * you; halo / core = line widths as a share of size.
     */
    sigil: { size: 2.4, perMetre: 0.5, centreY: 1.45, ahead: 0.75, halo: 0.045, core: 0.014 },
  },
} as const
