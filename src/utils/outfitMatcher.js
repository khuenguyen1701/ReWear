const values = value => (Array.isArray(value) ? value : value ? [value] : [])
  .map(v => String(v).trim().toLowerCase());

const has = (item, field, value) => values(item[field]).includes(value.toLowerCase());
const seasonMatch = (item, season) => has(item, 'season', season) || has(item, 'season', 'All seasons');
const occasionMatch = (item, occasion) => has(item, 'occasion', occasion);
const neutral = new Set(['black', 'white', 'beige', 'brown', 'gray', 'grey']);

function colorScore(items) {
  const colors = items.map(item => values(item.color)[0]).filter(Boolean);
  if (colors.length < 2) return 10;
  if (colors.every(color => neutral.has(color)) || new Set(colors).size === 1) return 20;
  if (colors.some(color => neutral.has(color))) return 16;
  return 8;
}

function evaluate(items, season, occasion, missingItems) {
  const seasonPoints = Math.round(30 * items.filter(item => seasonMatch(item, season)).length / items.length);
  const occasionPoints = Math.round(40 * items.filter(item => occasionMatch(item, occasion)).length / items.length);
  const colors = colorScore(items);
  const completeness = missingItems.length ? 0 : 10;
  const score = { season: seasonPoints, occasion: occasionPoints, colors, completeness,
    total: seasonPoints + occasionPoints + colors + completeness };
  const matchLevel = missingItems.length ? 'Incomplete Outfit'
    : seasonPoints === 30 && occasionPoints === 40 ? 'Best Match' : 'Alternative';
  const explanation = missingItems.length
    ? `This is a starting point. Add ${missingItems.join(' and ')} to complete the outfit.`
    : seasonPoints === 30 && occasionPoints === 40
      ? `All items match ${season} and ${occasion}.`
      : `Closest available option: ${items.filter(i => seasonMatch(i, season)).length}/${items.length} items match ${season}, and ${items.filter(i => occasionMatch(i, occasion)).length}/${items.length} match ${occasion}.`;
  return { items, score, matchLevel, explanation, missingItems,
    key: items.map(item => item.id).sort().join('|') };
}

function matchesPreferences(outfit, preferences) {
  const {
    color = "any",
    type = "any",
    completeOnly = false
  } = preferences;

  const { items, missingItems } = outfit;

  const colors = items.flatMap(
    item => values(item.color)
  );

  const hasCategory = category =>
    items.some(item => has(item, "category", category));

  if (completeOnly && missingItems.length) {
    return false;
  }

  if (color !== "any") {
    if (items.some(item => !values(item.color).length)) {
      return false;
    }

    if (color === "neutral" &&
        !colors.every(c => neutral.has(c))) {
      return false;
    }

    if (color === "colorful" &&
        !colors.some(c => !neutral.has(c))) {
      return false;
    }

    if (color === "monochromatic" &&
        new Set(colors.map(c =>
          c === "grey" ? "gray" : c
        )).size !== 1) {
      return false;
    }
  }

  if (type === "dress" && !hasCategory("Dress")) {
    return false;
  }

  if (type === "separates" &&
      (!hasCategory("Top") || !hasCategory("Bottom"))) {
    return false;
  }

  if (type === "layered" &&
      !hasCategory("Outerwear")) {
    return false;
  }

  return true;
}

export function generateOutfits(
  clothes,
  season,
  occasion,
  preferences = {}
) {
  if (!Array.isArray(clothes) || clothes.length === 0) return [];

  const byCategory = category => clothes.filter(item => has(item, 'category', category));
  const tops = byCategory('Top');
  const bottoms = byCategory('Bottom');
  const dresses = byCategory('Dress');
  const shoes = byCategory('Shoes');
  const outerwear = byCategory('Outerwear');
  const bases = [];

  for (const top of tops) {
    for (const bottom of bottoms) {
      if (top.id !== bottom.id) bases.push([top, bottom]);
    }
  }
  for (const dress of dresses) bases.push([dress]);

  const unique = new Map();
  function add(items, missingItems = []) {
    if (new Set(items.map(item => item.id)).size !== items.length) return;
    const result = evaluate(items, season, occasion, missingItems);
    if (!unique.has(result.key)) unique.set(result.key, result);
  }

  if (bases.length) {
    for (const base of bases) {
      add(base);
      for (const shoe of shoes) add([...base, shoe]);
      if (
  preferences.type === "layered" ||
  season.toLowerCase() === "fall" ||
  season.toLowerCase() === "winter"
) {
        for (const layer of outerwear) {
          add([...base, layer]);
          for (const shoe of shoes) add([...base, layer, shoe]);
        }
      }
    }
  } else {
    // No complete outfit exists. Offer a useful starting point instead.
    for (const item of clothes) {
      const isTop = has(item, 'category', 'Top');
      const isBottom = has(item, 'category', 'Bottom');
      const isDress = has(item, 'category', 'Dress');
      const missing = isTop ? ['Bottom'] : isBottom ? ['Top']
        : isDress ? [] : ['Top', 'Bottom'];
      add([item], missing);
    }
  }

  return [...unique.values()]
  .filter(outfit => matchesPreferences(outfit, preferences))
  .sort((a, b) =>
    Number(b.missingItems.length === 0) -
    Number(a.missingItems.length === 0) ||
    b.score.total - a.score.total ||
    a.key.localeCompare(b.key)
  )
  .slice(0, 12);
}