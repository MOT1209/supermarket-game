// Reviews are generated from the day's recorded counters, so they explain the
// numbers the player already sees in the report instead of being random noise.
// The day number seeds the names, keeping the same day's reviews stable.

const REVIEWERS = [
  'Layla',
  'Omar',
  'Grace',
  'Ben',
  'Maya',
  'Jonah',
  'Priya',
  'Ethan',
  'Sofia',
  'Marcus'
];

const MAX_REVIEWS = 3;

// Day records reach this module straight from the save file, so coerce the
// counters the same way Analytics does.
const whole = (value) => Math.max(0, Math.floor(Number(value) || 0));

export function customerReviews(record = {}) {
  const day = Math.max(1, whole(record.day));
  const happy = whole(record.happy);
  const angry = whole(record.angry);
  const tips = Math.max(0, Number(record.tips) || 0);
  const overpriced = whole(record.overpriced);
  const walkouts = whole(record.walkouts);
  const queueWalkouts = whole(record.queueWalkouts);
  const emptyShelf = whole(record.emptyShelf);

  const reviews = [];
  const add = (stars, text) => {
    reviews.push({
      stars,
      author: REVIEWERS[(day * 7 + reviews.length * 3) % REVIEWERS.length],
      text
    });
  };

  if (walkouts > 0 || overpriced > 0) {
    add(2, 'I put half my basket back — the prices are above the rest of Main Street.');
  }
  if (queueWalkouts > 0) {
    add(2, 'The queue did not move, so I left my basket at the till.');
  }
  if (emptyShelf > 0) {
    add(2, 'Two shelves were empty and nobody came out to help.');
  }
  if (tips > 0) {
    add(5, 'Found everything on my list and the cashier was quick. Lovely little shop.');
  }
  if (angry === 0 && happy >= 5) {
    add(5, 'Bright aisles, fair prices, in and out in five minutes.');
  } else if (happy >= 8 && happy > angry) {
    add(4, 'Good market for the weekly shop. I will be back.');
  }
  if (reviews.length < 2) {
    add(3, 'It is fine for a quick stop, though the aisles could be busier.');
  }

  return reviews.slice(0, MAX_REVIEWS);
}

// Average stars for one saved day. Reviews are deterministic, so analytics can
// rebuild them from a history record without storing them in the save file.
export function reviewAverage(record) {
  const reviews = customerReviews(record);
  return reviews.reduce((sum, review) => sum + review.stars, 0) / reviews.length;
}
