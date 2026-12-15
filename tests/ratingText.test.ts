// Wertungstext: fest, vorläufig knapp („1200?“) und ausgeschrieben („1200 · vorläufig“), Änderung mit echtem Minus.
import assert from 'node:assert/strict';
import { formatRating, signedDelta } from '../src/lib/ratingText.ts';
import { botRatingText } from '../src/lib/botRating.ts';
import { newPlayer } from '../src/core/glicko.ts';

assert.equal(formatRating(1200, false), '1200');
assert.equal(formatRating(1200, false, 'vorläufig'), '1200');
assert.equal(formatRating(1200, true), '1200?');
assert.equal(formatRating(1200, true, 'vorläufig'), '1200 · vorläufig');
assert.equal(signedDelta(-131), '−131');
assert.equal(signedDelta(12), '+12');
assert.equal(signedDelta(0), '0');
const fresh = newPlayer();
assert.equal(botRatingText(fresh), Math.round(fresh.rating) + '?');
assert.equal(botRatingText(fresh, 'provisional'), Math.round(fresh.rating) + ' · provisional');
assert.equal(botRatingText({ ...fresh, rd: 50 }), String(Math.round(fresh.rating)));
console.log('ratingText ok');
