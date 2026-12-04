
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  onSnapshot,
  query,
  serverTimestamp,
  where
} from "firebase/firestore";

import { auth, db } from "./firebase.jsx";
import { generateOutfits } from "../utils/outfitMatcher.js";
import "../styles/outfitGenerator.css";

export default function OutfitGenerator() {
  const [clothes, setClothes] = useState([]);
  const [season, setSeason] = useState("Fall");
  const [occasion, setOccasion] = useState("Casual");

  const [color, setColor] = useState("any");
  const [outfitType, setOutfitType] = useState("any");
  const [completeOnly, setCompleteOnly] = useState(false);

  const [suggestions, setSuggestions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState(null);
  const [savedKeys, setSavedKeys] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let stopClothes = () => {};

    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopClothes();
      stopClothes = () => {};

      setClothes([]);
      setSavedKeys([]);
      setSuggestions(null);
      setMessage("");
      setError("");
      setLoading(!!user);

      if (!user) return;

      const q = query(
        collection(db, "clothingItems"),
        where("userId", "==", user.uid)
      );

      stopClothes = onSnapshot(
        q,
        (snapshot) => {
          setClothes(
            snapshot.docs.map((item) => ({
              ...item.data(),
              id: item.id
            }))
          );

          setLoading(false);
          setError("");
        },
        (err) => {
          console.error(err);
          setError("Unable to load your wardrobe.");
          setLoading(false);
        }
      );
    });

    return () => {
      stopAuth();
      stopClothes();
    };
  }, []);

  function updatePreference(setter, value) {
    setter(value);
    setSuggestions(null);
    setMessage("");
    setError("");
  }

  function generate() {
    setError("");
    setMessage("");

    try {
      setSuggestions(
        generateOutfits(clothes, season, occasion, {
          color,
          type: outfitType,
          completeOnly
        })
      );
    } catch (err) {
      console.error(err);
      setSuggestions(null);
      setError("Unable to generate outfits.");
    }
  }

  async function save(suggestion, index) {
    const user = auth.currentUser;

    if (!user) {
      setError("Please log in first.");
      return;
    }

    if (
      suggestion.missingItems.length ||
      savingKey !== null ||
      savedKeys.includes(suggestion.key)
    ) {
      return;
    }

    setSavingKey(suggestion.key);
    setError("");
    setMessage("");

    try {
      await addDoc(collection(db, "outfits"), {
        userId: user.uid,
        name: `${season} ${occasion} Outfit ${index + 1}`,
        itemIds: suggestion.items.map((item) => item.id),
        season,
        occasion,
        createdAt: serverTimestamp()
      });

      setSavedKeys((previous) => [
        ...previous,
        suggestion.key
      ]);

      setMessage("Outfit saved!");
    } catch (err) {
      console.error(err);
      setError("Unable to save this outfit.");
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="generator-page">
      <header className="generator-navbar">
        <Link className="generator-logo" to="/">
          ReWear
        </Link>

        <nav>
          <Link to="/wardrobe">My Wardrobe</Link>
          <Link to="/outfits">My Outfits</Link>
        </nav>
      </header>

      <main className="generator-container">
        <div className="generator-heading">
          <div>
            <h1>Outfit Generator</h1>
            <p>
              New combinations from clothes you already own.
            </p>
          </div>

          <Link
            className="generator-switch-link"
            to="/outfits"
          >
            Build My Own Outfit
          </Link>
        </div>

        <section className="generator-panel">
          <div className="generator-panel-heading">
            <h2>Find an outfit</h2>
            <p>Select your preferences.</p>
          </div>

          <div className="generator-controls">

            {/* Season */}

            <label>
              Season

              <select
                value={season}
                disabled={savingKey !== null}
                onChange={(e) =>
                  updatePreference(setSeason, e.target.value)
                }
              >
                {[
                  "Spring",
                  "Summer",
                  "Fall",
                  "Winter"
                ].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>

            {/* Occasion */}

            <label>
              Occasion

              <select
                value={occasion}
                disabled={savingKey !== null}
                onChange={(e) =>
                  updatePreference(setOccasion, e.target.value)
                }
              >
                {[
                  "Casual",
                  "Work",
                  "Formal",
                  "Party",
                  "Sport"
                ].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>

            {/* Color preference */}

            <label>
              Color preference

              <select
                value={color}
                disabled={savingKey !== null}
                onChange={(e) =>
                  updatePreference(setColor, e.target.value)
                }
              >
                <option value="any">Any color</option>
                <option value="neutral">Neutral</option>
                <option value="colorful">Colorful</option>
                <option value="monochromatic">
                  Monochromatic
                </option>
              </select>
            </label>

            {/* Outfit type */}

            <label>
              Outfit type

              <select
                value={outfitType}
                disabled={savingKey !== null}
                onChange={(e) =>
                  updatePreference(
                    setOutfitType,
                    e.target.value
                  )
                }
              >
                <option value="any">Any type</option>
                <option value="separates">Top + Bottom</option>
                <option value="dress">Dress</option>
                <option value="layered">Layered</option>
              </select>
            </label>

            {/* Complete outfits */}

            <label className="generator-checkbox">
              <input
                type="checkbox"
                checked={completeOnly}
                disabled={savingKey !== null}
                onChange={(e) =>
                  updatePreference(
                    setCompleteOnly,
                    e.target.checked
                  )
                }
              />

              Complete outfits only
            </label>

            <button
              type="button"
              disabled={
                loading ||
                savingKey !== null ||
                !auth.currentUser
              }
              onClick={generate}
            >
              Find Outfits
            </button>
          </div>
        </section>

        {/* Messages */}

        {loading && (
          <p className="generator-status">
            Loading your wardrobe...
          </p>
        )}

        {error && (
          <p role="alert" className="generator-error">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="generator-success">
            {message}{" "}
            <Link to="/outfits">
              View Saved Outfits
            </Link>
          </p>
        )}

        {/* Outfit results */}

        {suggestions !== null && (
          <section className="generator-suggestions">
            <div className="generator-results-heading">
              <div>
                <h2>Suggested Outfits</h2>

                <p>
                  {season} · {occasion}
                </p>
              </div>

              <span>
                {suggestions.length}{" "}
                {suggestions.length === 1
                  ? "suggestion"
                  : "suggestions"}
              </span>
            </div>

            {suggestions.length === 0 ? (
              <div className="generator-empty">
                {clothes.length === 0 ? (
                  <>
                    <p>
                      Your wardrobe is empty.
                      Add some clothes to get started.
                    </p>

                    <Link to="/add-clothing">
                      Add Clothing
                    </Link>
                  </>
                ) : (
                  <p>
                    No matching outfits.
                    Try changing your preferences.
                  </p>
                )}
              </div>
            ) : (
              <div className="generator-results">
                {suggestions.map((suggestion, index) => {
                  const complete =
                    suggestion.missingItems.length === 0;

                  const saved =
                    savedKeys.includes(suggestion.key);

                  return (
                    <article
                      className="generator-result"
                      key={suggestion.key}
                    >
                      <div className="generator-result-heading">
                        <div>
                          <span className="generator-outfit-number">
                            OUTFIT {index + 1}
                          </span>

                          <h3>{suggestion.matchLevel}</h3>
                        </div>

                        <span className="generator-score">
                          {suggestion.score.total}% match
                        </span>
                      </div>

                      {/* Clothing images */}

                      <div className="generator-images">
                        {suggestion.items.map((item) => (
                          <div
                            className="generator-clothing"
                            key={item.id}
                          >
                            <div className="generator-image">
                              {item.imageUrl ? (
                                <img
                                  loading="lazy"
                                  src={item.imageUrl}
                                  alt={
                                    item.name ||
                                    "Clothing item"
                                  }
                                />
                              ) : (
                                <span>No image</span>
                              )}
                            </div>

                            <p>
                              {item.name ||
                                (Array.isArray(item.category)
                                  ? item.category.join(", ")
                                  : item.category) ||
                                "Clothing"}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Score breakdown */}

                      <div className="generator-why">
                        <h4>Match details</h4>

                        <p>{suggestion.explanation}</p>

                        <span>
                          Occasion{" "}
                          {suggestion.score.occasion}/40 ·{" "}
                          Season{" "}
                          {suggestion.score.season}/30 ·{" "}
                          Color{" "}
                          {suggestion.score.colors}/20 ·{" "}
                          Complete{" "}
                          {suggestion.score.completeness}/10
                        </span>
                      </div>

                      {/* Incomplete outfits */}

                      {!complete && (
                        <div className="generator-missing">
                          <p>
                            <strong>Missing:</strong>{" "}
                            {suggestion.missingItems.join(", ")}
                          </p>

                          <Link to="/add-clothing">
                            Add Clothing
                          </Link>
                        </div>
                      )}

                      {/* Save outfit */}

                      {complete && (
                        <button
                          type="button"
                          className={`generator-save${saved ? " saved" : ""}`}
                          disabled={
                            savingKey !== null || saved
                          }
                          onClick={() =>
                            save(suggestion, index)
                          }
                        >
                          {savingKey === suggestion.key
                            ? "Saving..."
                            : saved
                              ? "Saved"
                              : "Save Outfit"}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
