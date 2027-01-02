// Real Action — "Chế độ bé": a small child and a grown-up in the same game, both with a chance. Everybody gets the same
// fruit, beats and bowls; only the measure is kinder.
export const KID = {
  /** One turn or step counts for so many. */
  arm: 1.35,
  /** A fish hangs on so much longer. */
  bite: 1.5,
  /** So much further from the beat. */
  beat: 1.45,
  /** A wider basket. Worms are no easier to dodge, and no harder. */
  basket: 1.4,
  /** The tray may lean so much further. */
  slip: 1.35,
  /** Đi Dây: the wind and every lean are so much gentler. */
  sway: 0.65,
  /** Ru Ngủ: the baby is so much less particular. */
  hush: 1.4,
  /** Chèo Thuyền: with a child on board the boat reaches further. */
  reach: 1.25,
  /** Húc Văng: so much harder to push about. */
  weight: 1.7,
  /** Nhảy Dây: so much longer in the air. */
  air: 1.2,
  /** Of the time a blow took, and of the ml that are wrong, this much counts. */
  time: 0.7,
  ml: 0.6,
  /** Miscounted by so many birds is still right. */
  birds: 1,
} as const
