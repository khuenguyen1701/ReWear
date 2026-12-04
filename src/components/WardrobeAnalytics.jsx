
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  onSnapshot,
  query,
  where
} from "firebase/firestore";

import { auth, db } from "./firebase.jsx";
import "../styles/WardrobeAnalytics.css";

const PALETTE = [
  "#4f5b2a",
  "#b65e48",
  "#d9ae56",
  "#829b96",
  "#8c5268",
  "#c4a58c"
];

const COLORS = {
  black: "#292929",
  white: "#ffffff",
  beige: "#d4bfa0",
  brown: "#8c654d",
  blue: "#557ba7",
  navy: "#253957",
  red: "#bd5954",
  burgundy: "#782e43",
  green: "#70896b",
  pink: "#e8a4ad",
  gray: "#999999",
  cream: "#f3e7ce",
  yellow: "#e7c46a",
  orange: "#d9955e",
  purple: "#9876a8"
};

const SEASONS = ["Spring", "Summer", "Fall", "Winter"];

const OCCASIONS = [
  "Casual", "Work", "Formal", "Party", "Sport"
];

const FIELDS = [
  "category", "color", "pattern", "season", "occasion"
];

function values(value) {
  return [...new Set(
    (Array.isArray(value) ? value : [value])
      .filter((v) => typeof v === "string")
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean)
      .map((v) => v === "grey" ? "gray" : v)
  )];
}

function label(value) {
  return value.replace(/\b\w/g, (c) => c.toUpperCase());
}

function countBy(items, field) {
  const counts = new Map();

  items.forEach((item) => {
    values(item[field]).forEach((value) => {
      counts.set(value, (counts.get(value) || 0) + 1);
    });
  });

  return [...counts.entries()]
    .map(([name, count]) => ({
      name: label(name),
      count
    }))
    .sort((a, b) =>
      b.count - a.count || a.name.localeCompare(b.name)
    );
}

function matches(item, field, name) {
  const tags = values(item[field]);
  const target = name.toLowerCase();

  return tags.includes(target) ||
    (field === "season" && tags.includes("all seasons"));
}

function percent(count, total) {
  return total ? Math.round(count / total * 100) : 0;
}

function getColor(name) {
  return COLORS[name.toLowerCase()] || "#c8baa6";
}

/* Clothing image */

function ClothingImage({ item }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="analytics-item-image">
      {item?.imageUrl && !failed ? (
        <img
          src={item.imageUrl}
          alt={item.name || "Clothing item"}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>No image available</span>
      )}
    </div>
  );
}

/* Style Shuffle */

function StyleShuffle({ clothes, categories }) {
  const [selectedId, setSelectedId] = useState(() => {
    if (!clothes.length) return null;

    const index = Math.floor(Math.random() * clothes.length);
    return clothes[index].id;
  });

  const [category, setCategory] = useState("all");

  const options = useMemo(() => {
    return clothes.filter((item) =>
      category === "all" ||
      matches(item, "category", category)
    );
  }, [clothes, category]);

  const selected = options.find(
    (item) => item.id === selectedId
  );

  function shuffle() {
    if (!options.length) return;

    const candidates = options.length > 1
      ? options.filter((item) => item.id !== selectedId)
      : options;

    const index = Math.floor(
      Math.random() * candidates.length
    );

    setSelectedId(candidates[index].id);
  }

  function changeCategory(event) {
    const nextCategory = event.target.value;

    setCategory(nextCategory);

    const candidates = clothes.filter((item) =>
      nextCategory === "all" ||
      matches(item, "category", nextCategory)
    );

    if (!candidates.length) {
      setSelectedId(null);
      return;
    }

    const index = Math.floor(
      Math.random() * candidates.length
    );

    setSelectedId(candidates[index].id);
  }

  const details = selected
    ? [
        ...values(selected.category),
        ...values(selected.color),
        ...values(selected.occasion),
        ...values(selected.season)
      ].map(label)
    : [];

  return (
    <section className="style-shuffle">
      <div className="shuffle-content">
        <span className="analytics-kicker">
          STYLE SHUFFLE
        </span>

        <h2>What to wear today?</h2>

        <p>
          Pick a piece from your wardrobe.
        </p>

        <div className="shuffle-controls">
          <select
            aria-label="Clothing category"
            value={category}
            onChange={changeCategory}
          >
            <option value="all">All categories</option>

            {categories.map((item) => (
              <option
                key={item.name}
                value={item.name}
              >
                {item.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="shuffle-button"
            onClick={shuffle}
            disabled={!options.length}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m18 14 4 4-4 4" />
              <path d="m18 2 4 4-4 4" />
              <path d="M2 18h2.5c5 0 7-12 12-12H22" />
              <path d="M2 6h2.5c2.5 0 4.3 3 6 6" />
              <path d="M14 16c.8 1.2 1.7 2 3 2h5" />
            </svg>

            Shuffle
          </button>
        </div>

        <span className="shuffle-count">
          {options.length} available pieces
        </span>
      </div>

      <div
        className="shuffle-preview"
        aria-live="polite"
      >
        {selected ? (
          <>
            <ClothingImage
              key={`${selected.id}-${selected.imageUrl}`}
              item={selected}
            />

            <div className="shuffle-item-details">
              <h3>
                {selected.name || "Untitled Item"}
              </h3>

              <div className="shuffle-tags">
                {details.map((detail, index) => (
                  <span key={`${detail}-${index}`}>
                    {detail}
                  </span>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="shuffle-placeholder">
            <span>No item selected</span>
          </div>
        )}
      </div>
    </section>
  );
}

/* Category chart */

function CategoryChart({ data, total, onSelect }) {
  const tagTotal = data.reduce(
    (sum, item) => sum + item.count,
    0
  );

  let offset = 0;

  return (
    <section className="analytics-card">
      <h2>Categories</h2>

      {!data.length ? (
        <p className="analytics-muted">
          No categories yet.
        </p>
      ) : (
        <>
          <div className="category-layout">
            <svg
              viewBox="0 0 160 160"
              className="category-donut"
              aria-label="Clothing category distribution"
            >
              {data.map((item, index) => {
                const length =
                  item.count / tagTotal * 100;

                const start = offset;
                offset += length;

                return (
                  <circle
                    key={item.name}
                    cx="80"
                    cy="80"
                    r="58"
                    fill="none"
                    stroke={
                      PALETTE[index % PALETTE.length]
                    }
                    strokeWidth="23"
                    pathLength="100"
                    strokeDasharray={
                      `${length} ${100 - length}`
                    }
                    strokeDashoffset={-start}
                    transform="rotate(-90 80 80)"
                    className="donut-segment"
                    onClick={() =>
                      onSelect("category", item.name)
                    }
                  >
                    <title>
                      {item.name}: {item.count} items
                    </title>
                  </circle>
                );
              })}

              <text
                x="80"
                y="80"
                textAnchor="middle"
                className="donut-number"
              >
                {total}
              </text>

              <text
                x="80"
                y="96"
                textAnchor="middle"
                className="donut-label"
              >
                items
              </text>
            </svg>

            <div className="analytics-legend">
              {data.map((item, index) => (
                <button
                  type="button"
                  className="analytics-legend-row"
                  key={item.name}
                  onClick={() =>
                    onSelect("category", item.name)
                  }
                >
                  <span
                    className="legend-dot"
                    style={{
                      background:
                        PALETTE[index % PALETTE.length]
                    }}
                  />

                  <span>{item.name}</span>
                  <strong>{item.count}</strong>
                </button>
              ))}
            </div>
          </div>

          <small className="analytics-note">
            Based on category tags.
          </small>
        </>
      )}
    </section>
  );
}

/* Color palette */

function ColorPalette({ data, onSelect }) {
  const total = data.reduce(
    (sum, item) => sum + item.count,
    0
  );

  return (
    <section className="analytics-card">
      <h2>Color Palette</h2>

      {!data.length ? (
        <p className="analytics-muted">
          No colors yet.
        </p>
      ) : (
        <>
          <div className="palette-strip">
            {data.map((item) => (
              <button
                type="button"
                key={item.name}
                title={`${item.name}: ${item.count} items`}
                aria-label={`View ${item.name} clothing`}
                onClick={() =>
                  onSelect("color", item.name)
                }
                style={{
                  flex: item.count,
                  background: getColor(item.name)
                }}
              />
            ))}
          </div>

          <div className="analytics-legend">
            {data.map((item) => (
              <button
                type="button"
                className="analytics-legend-row"
                key={item.name}
                onClick={() =>
                  onSelect("color", item.name)
                }
              >
                <span
                  className="legend-dot"
                  style={{
                    background: getColor(item.name)
                  }}
                />

                <span>{item.name}</span>

                <strong>
                  {item.count} · {percent(item.count, total)}%
                </strong>
              </button>
            ))}
          </div>

          <small className="analytics-note">
            Percentages based on color tags.
          </small>
        </>
      )}
    </section>
  );
}

/* Bar charts */

function BarChart({
  title,
  data,
  total,
  field,
  onSelect
}) {
  const seasonColors = [
    "#9da67b",
    "#d9ae56",
    "#b65e48",
    "#829b96"
  ];

  return (
    <section className="analytics-card">
      <h2>{title}</h2>

      <div className="analytics-bars">
        {data.map((item, index) => (
          <button
            type="button"
            className="analytics-bar-row"
            key={item.name}
            onClick={() => onSelect(field, item.name)}
            title={`${item.count} items`}
          >
            <span>{item.name}</span>

            <div className="analytics-bar-track">
              <div
                className="analytics-bar-fill"
                style={{
                  width: `${percent(item.count, total)}%`,
                  background: field === "season"
                    ? seasonColors[index]
                    : PALETTE[index % PALETTE.length]
                }}
              />
            </div>

            <strong>{item.count}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}

/* Matching clothing */

function MatchingItems({ clothes, filter, onClose }) {
  const items = clothes.filter((item) =>
    matches(item, filter.field, filter.name)
  );

  return (
    <section className="analytics-card matching-section">
      <div className="matching-heading">
        <div>
          <h2>{filter.name}</h2>

          <span className="analytics-muted">
            {items.length} matching items
          </span>
        </div>

        <button
          type="button"
          className="analytics-close"
          onClick={onClose}
          aria-label="Close matching items"
        >
          ×
        </button>
      </div>

      {items.length ? (
        <div className="matching-grid">
          {items.map((item) => (
            <article key={item.id}>
              <ClothingImage
                key={item.imageUrl}
                item={item}
              />

              <h3>
                {item.name || "Untitled Item"}
              </h3>

              <span>
                {values(item.category)
                  .map(label)
                  .join(", ")}
              </span>
            </article>
          ))}
        </div>
      ) : (
        <p className="analytics-muted">
          No matching items.
        </p>
      )}
    </section>
  );
}

function ClosetDiscoveries({ analytics }) {
  const { total, categories, colors, seasons, occasions, patterns } =
    analytics;

  const tops =
    categories.find((item) => item.name === "Top")?.count || 0;

  const bottoms =
    categories.find((item) => item.name === "Bottom")?.count || 0;

  const color = colors[0];
  const pattern = patterns[0];

  const season = [...seasons].sort(
    (a, b) => b.count - a.count
  )[0];

  const occasion = [...occasions].sort(
    (a, b) => b.count - a.count
  )[0];

  const discoveries = [];

  if (color) {
    discoveries.push({
      title: "Signature color",
      value: colors
        .filter((item) => item.count === color.count)
        .map((item) => item.name)
        .join(", "),
      color: getColor(color.name),
      detail: `${percent(color.count, total)}% of your wardrobe per color`
    });
  }

  if (season?.count > 0) {
    discoveries.push({
      title: "Most represented season",
      value: seasons
        .filter((item) => item.count === season.count)
        .map((item) => item.name)
        .join(", "),
      detail: `${season.count} compatible pieces per season`
    });
  }

  if (tops || bottoms) {
    discoveries.push({
      title: "Wardrobe balance",
      value: `${tops}:${bottoms}`,
      detail: "Tops to bottoms"
    });
  }

  if (occasion?.count > 0) {
    discoveries.push({
      title: "Most common occasion",
      value: occasions
        .filter((item) => item.count === occasion.count)
        .map((item) => item.name)
        .join(", "),
      detail: `${occasion.count} pieces per occasion`
    });
  }

  if (pattern) {
    discoveries.push({
      title: "Most common pattern",
      value: patterns
        .filter((item) => item.count === pattern.count)
        .map((item) => item.name)
        .join(", "),
      detail: `${pattern.count} pieces per pattern`
    });
  }

  if (!discoveries.length) return null;

  return (
    <section className="closet-discoveries">
      <h2>Closet Discoveries</h2>

      <div className="discoveries-grid">
        {discoveries.map((item) => (
          <article
            className="discovery-card"
            key={item.title}
          >
            <span className="discovery-label">
              {item.title}
            </span>

            <div className="discovery-value">
              {item.color && (
                <span
                  className="discovery-swatch"
                  style={{ background: item.color }}
                />
              )}

              {item.value}
            </div>

            <p>{item.detail}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

/* Main page */

export default function WardrobeAnalytics() {
  const [clothes, setClothes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [userId, setUserId] = useState(null);
  const [filter, setFilter] = useState(null);

  useEffect(() => {
    let unsubscribeItems = () => {};

    const unsubscribeAuth = onAuthStateChanged(
      auth,
      (user) => {
        unsubscribeItems();
        unsubscribeItems = () => {};

        setClothes([]);
        setFilter(null);
        setError("");
        setUserId(user?.uid || null);

        if (!user) {
          setLoading(false);
          return;
        }

        setLoading(true);

        const clothingQuery = query(
          collection(db, "clothingItems"),
          where("userId", "==", user.uid)
        );

        unsubscribeItems = onSnapshot(
          clothingQuery,
          (snapshot) => {
            setClothes(
              snapshot.docs.map((doc) => ({
                ...doc.data(),
                id: doc.id
              }))
            );

            setLoading(false);
          },
          (err) => {
            console.error(err);

            setError(
              "Unable to load wardrobe analytics."
            );

            setLoading(false);
          }
        );
      },
      (err) => {
        console.error(err);
        setError("Unable to verify your account.");
        setLoading(false);
      }
    );

    return () => {
      unsubscribeAuth();
      unsubscribeItems();
    };
  }, []);

  const analytics = useMemo(() => {
    const total = clothes.length;

    const complete = clothes.filter((item) =>
      typeof item.name === "string" &&
      item.name.trim() &&
      item.name.trim().toLowerCase() !== "untitled item" &&
      FIELDS.every(
        (field) => values(item[field]).length > 0
      )
    ).length;

    return {
      total,
      complete,
      categories: countBy(clothes, "category"),
      colors: countBy(clothes, "color"),
      patterns: countBy(clothes, "pattern"),

      seasons: SEASONS.map((name) => ({
        name,
        count: clothes.filter((item) =>
          matches(item, "season", name)
        ).length
      })),

      occasions: OCCASIONS.map((name) => ({
        name,
        count: clothes.filter((item) =>
          matches(item, "occasion", name)
        ).length
      }))
    };
  }, [clothes]);

  function selectFilter(field, name) {
    setFilter((previous) =>
      previous?.field === field &&
      previous?.name === name
        ? null
        : { field, name }
    );
  }

  const incomplete =
    analytics.total - analytics.complete;

  return (
    <div className="analytics-page">
      <header className="analytics-navbar">
        <Link to="/" className="analytics-logo">
          ReWear
        </Link>

        <Link
          to="/wardrobe"
          className="analytics-button"
        >
          My Wardrobe
        </Link>
      </header>

      <main className="analytics-container">
        <h1>Wardrobe Analytics</h1>

        {loading ? (
          <p role="status">
            Loading your wardrobe...
          </p>
        ) : error ? (
          <p role="alert">{error}</p>
        ) : !userId ? (
          <div className="analytics-card">
            <p>
              Log in to view your wardrobe analytics.
            </p>

            <Link
              to="/login"
              className="analytics-button"
            >
              Log In
            </Link>
          </div>
        ) : !clothes.length ? (
          <div className="analytics-card">
            <p>Your wardrobe is empty.</p>

            <Link
              to="/wardrobe"
              className="analytics-button"
            >
              My Wardrobe
            </Link>
          </div>
        ) : (
          <>
            {/* Featured Style Shuffle */}

            <StyleShuffle
              key={userId}
              clothes={clothes}
              categories={analytics.categories}
            />

            {/* Summary statistics */}

            <div className="analytics-stats">
              <article className="analytics-stat">
                <strong>{analytics.total}</strong>
                <span>Items</span>
              </article>

              <article className="analytics-stat">
                <strong>
                  {analytics.categories.length}
                </strong>
                <span>Categories</span>
              </article>

              <article className="analytics-stat">
                <strong>
                  {percent(
                    analytics.complete,
                    analytics.total
                  )}%
                </strong>
                <span>Classified</span>
              </article>
            </div>

            <ClosetDiscoveries analytics={analytics} />

            {/* Charts */}

            <div className="analytics-charts">
              <CategoryChart
                data={analytics.categories}
                total={analytics.total}
                onSelect={selectFilter}
              />

              <ColorPalette
                data={analytics.colors}
                onSelect={selectFilter}
              />

              <BarChart
                title="By Season"
                field="season"
                data={analytics.seasons}
                total={analytics.total}
                onSelect={selectFilter}
              />

              <BarChart
                title="By Occasion"
                field="occasion"
                data={analytics.occasions}
                total={analytics.total}
                onSelect={selectFilter}
              />
            </div>

            <p className="analytics-note">
              Select a category, color, season, or
              occasion to view matching clothing.
            </p>

            {filter && (
              <MatchingItems
                clothes={clothes}
                filter={filter}
                onClose={() => setFilter(null)}
              />
            )}

            <div className="analytics-quick-details">
              <span>
                Most common pattern:{" "}
                <strong>
                  {analytics.patterns[0]?.name || "—"}
                </strong>
              </span>

              {incomplete > 0 && (
                <Link to="/wardrobe">
                  {incomplete}{" "}
                  {incomplete === 1 ? "item" : "items"}
                  {" "}missing details →
                </Link>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
