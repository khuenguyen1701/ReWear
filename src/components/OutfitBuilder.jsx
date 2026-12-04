
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";

import { auth, db } from "./firebase.jsx";
import "../styles/outfits.css";

function toArray(value) {
  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }

  return value ? [value] : [];
}

function displayValue(value) {
  const values = toArray(value);
  return values.length ? values.join(", ") : "Not specified";
}

function ClothingImage({ item }) {
  return item?.imageUrl ? (
    <img
      src={item.imageUrl}
      alt={item.name || "Clothing item"}
    />
  ) : (
    <span>No image</span>
  );
}

export default function OutfitBuilder() {
  const [clothes, setClothes] = useState([]);
  const [outfits, setOutfits] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);

  const [outfitName, setOutfitName] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const [viewingOutfitId, setViewingOutfitId] = useState(null);
  const [editingOutfit, setEditingOutfit] = useState(false);
  const [editName, setEditName] = useState("");
  const [editItemIds, setEditItemIds] = useState([]);
  const [updating, setUpdating] = useState(false);
  const [editError, setEditError] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let unsubscribeClothes = () => {};
    let unsubscribeOutfits = () => {};

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      unsubscribeClothes();
      unsubscribeOutfits();

      unsubscribeClothes = () => {};
      unsubscribeOutfits = () => {};

      setClothes([]);
      setOutfits([]);
      setSelectedIds([]);
      setViewingOutfitId(null);
      setEditingOutfit(false);
      setError("");
      setMessage("");
      setLoading(Boolean(user));

      if (!user) return;

      const clothesQuery = query(
        collection(db, "clothingItems"),
        where("userId", "==", user.uid)
      );

      const outfitsQuery = query(
        collection(db, "outfits"),
        where("userId", "==", user.uid)
      );

      unsubscribeClothes = onSnapshot(
        clothesQuery,
        (snapshot) => {
          const items = snapshot.docs.map((document) => ({
            ...document.data(),
            id: document.id,
          }));

          setClothes(items);
          setLoading(false);
        },
        (err) => {
          console.error(err);
          setError("Could not load your wardrobe.");
          setLoading(false);
        }
      );

      unsubscribeOutfits = onSnapshot(
        outfitsQuery,
        (snapshot) => {
          const saved = snapshot.docs.map((document) => ({
            ...document.data(),
            id: document.id,
          }));

          setOutfits(saved);
        },
        (err) => {
          console.error(err);
          setError("Could not load your saved outfits.");
        }
      );
    });

    return () => {
      unsubscribeAuth();
      unsubscribeClothes();
      unsubscribeOutfits();
    };
  }, []);

  // Clothing lookup for previews and saved outfits
  const clothesById = new Map(
    clothes.map((item) => [item.id, item])
  );

  const categories = [
    "All",
    ...new Set(
      clothes.flatMap((item) => toArray(item.category))
    ),
  ];

  const filteredClothes = clothes.filter((item) => {
    const matchesCategory =
      category === "All" ||
      toArray(item.category).includes(category);

    const searchText = [
      item.name,
      ...toArray(item.category),
      ...toArray(item.color),
      ...toArray(item.pattern),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return (
      matchesCategory &&
      searchText.includes(search.trim().toLowerCase())
    );
  });

  const selectedClothes = selectedIds
    .map((id) => clothesById.get(id))
    .filter(Boolean);

  const sortedOutfits = [...outfits].sort((a, b) => {
    const aTime = a.createdAt?.seconds || 0;
    const bTime = b.createdAt?.seconds || 0;
    return bTime - aTime;
  });

  const viewingOutfit = outfits.find(
    (outfit) => outfit.id === viewingOutfitId
  );

  const viewingItems = viewingOutfit
    ? (viewingOutfit.itemIds || []).map(
        (id) => clothesById.get(id) || null
      )
    : [];

  function openOutfit(id) {
    setViewingOutfitId(id);
    setEditingOutfit(false);
    setEditError("");
  }

  function closeOutfit() {
    if (updating) return;
    setViewingOutfitId(null);
    setEditingOutfit(false);
    setEditError("");
  }

  function startEditing() {
    if (!viewingOutfit) return;
    setEditName(viewingOutfit.name || "");
    setEditItemIds((viewingOutfit.itemIds || []).filter(id => clothesById.has(id)));
    setEditError("");
    setEditingOutfit(true);
  }

  function toggleEditItem(id) {
    setEditItemIds(previous =>
      previous.includes(id)
        ? previous.filter(itemId => itemId !== id)
        : [...previous, id]
    );
    setEditError("");
  }

  async function saveEditedOutfit(event) {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user || !viewingOutfit || viewingOutfit.userId !== user.uid) {
      setEditError("Unable to update this outfit. Please log in again.");
      return;
    }
    if (!editName.trim()) {
      setEditError("Please enter an outfit name.");
      return;
    }
    if (editItemIds.length < 2) {
      setEditError("Select at least two clothing items.");
      return;
    }

    setUpdating(true);
    setEditError("");
    try {
      await updateDoc(doc(db, "outfits", viewingOutfit.id), {
        name: editName.trim(),
        itemIds: editItemIds,
      });
      setEditingOutfit(false);
      setMessage("Outfit updated successfully!");
    } catch (err) {
      console.error(err);
      setEditError("Could not update your outfit. Please try again.");
    } finally {
      setUpdating(false);
    }
  }

  function toggleItem(id) {
    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((itemId) => itemId !== id)
        : [...previous, id]
    );

    setMessage("");
    setError("");
  }

  function clearSelection() {
    setSelectedIds([]);
    setMessage("");
  }

  async function saveOutfit(event) {
    event.preventDefault();

    const user = auth.currentUser;

    if (!user) {
      setError("Please log in to save an outfit.");
      return;
    }

    if (selectedClothes.length < 2) {
      setError("Select at least two clothing items.");
      return;
    }

    if (!outfitName.trim()) {
      setError("Please enter an outfit name.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await addDoc(collection(db, "outfits"), {
        userId: user.uid,
        name: outfitName.trim(),
        itemIds: selectedClothes.map((item) => item.id),
        createdAt: serverTimestamp(),
      });

      setSelectedIds([]);
      setOutfitName("");
      setMessage("Outfit saved successfully!");
    } catch (err) {
      console.error(err);
      setError("Could not save your outfit.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteOutfit(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this outfit?"
    );

    if (!confirmed) return;

    setDeletingId(id);
    setError("");
    setMessage("");

    try {
      await deleteDoc(doc(db, "outfits", id));

      if (viewingOutfitId === id) {
        setViewingOutfitId(null);
      }

      setMessage("Outfit deleted.");
    } catch (err) {
      console.error(err);
      setError("Could not delete this outfit.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="outfits-page">
      {/* Navigation */}
      <header className="outfits-navbar">
        <Link className="outfits-logo" to="/">
          Rewear
        </Link>

        <nav>
          <Link to="/wardrobe">My Wardrobe</Link>
          <Link to="/">Home</Link>
        </nav>
      </header>

      <main className="outfits-container">
        {/* Page heading */}
        <div className="outfits-heading">
          <div>
            <h1>Outfit Builder</h1>
            <p>Mix, match, and make something yours.</p>
          </div>

          <Link
            className="outfits-generate-link"
            to="/outfits/generate"
          >
            Generate an Outfit
          </Link>
        </div>

        {error && (
          <div className="outfits-error" role="alert">
            {error}
          </div>
        )}

        {message && (
          <div className="outfits-success" role="status">
            {message}
          </div>
        )}

        {/* Manual outfit builder */}
        <div className="outfits-builder-layout">
          {/* Wardrobe selection */}
          <section className="outfits-section">
            <div className="outfits-section-heading">
              <div>
                <h2>Your Wardrobe</h2>
                <p>
                  Choose the pieces you want to style.
                </p>
              </div>

              <span>{clothes.length} pieces</span>
            </div>

            <div className="outfits-filters">
              <input
                type="search"
                placeholder="Search your wardrobe..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />

              <select
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value)
                }
              >
                {categories.map((value) => (
                  <option key={value} value={value}>
                    {value === "All"
                      ? "All Categories"
                      : value}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="outfits-empty">
                <p>Loading your wardrobe...</p>
              </div>
            ) : filteredClothes.length === 0 ? (
              <div className="outfits-empty">
                <p>No clothing items found.</p>
                {clothes.length === 0 && (
                  <Link to="/add-clothing">
                    Add Clothing
                  </Link>
                )}
              </div>
            ) : (
              <div className="outfits-clothing-grid">
                {filteredClothes.map((item) => {
                  const isSelected =
                    selectedIds.includes(item.id);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`outfits-clothing-card ${
                        isSelected ? "selected" : ""
                      }`}
                      onClick={() => toggleItem(item.id)}
                      aria-pressed={isSelected}
                    >
                      <div className="outfits-clothing-image">
                        <ClothingImage item={item} />

                        <span className="outfits-select-icon">
                          {isSelected ? "✓" : "+"}
                        </span>
                      </div>

                      <div className="outfits-clothing-info">
                        <strong>
                          {item.name || "Clothing Item"}
                        </strong>
                        <span>
                          {displayValue(item.category)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Live outfit preview */}
          <section className="outfits-section outfits-preview">
            <div className="outfits-section-heading">
              <div>
                <h2>Your Outfit</h2>
                <p>Preview your selected pieces.</p>
              </div>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  className="outfits-clear"
                  onClick={clearSelection}
                >
                  Clear All
                </button>
              )}
            </div>

            {selectedClothes.length === 0 ? (
              <div className="outfits-preview-empty">
                <p>Selected items appear here.</p>
                {/* <span>
                  Select clothing items from your wardrobe
                  to see them together.
                </span> */}
              </div>
            ) : (
              <>
                <p className="outfits-selected-count">
                  {selectedClothes.length} selected
                </p>

                <div className="outfits-preview-grid">
                  {selectedClothes.map((item) => (
                    <div
                      className="outfits-preview-item"
                      key={item.id}
                    >
                      <div className="outfits-preview-image">
                        <ClothingImage item={item} />

                        <button
                          type="button"
                          className="outfits-remove-item"
                          onClick={() => toggleItem(item.id)}
                          aria-label={`Remove ${
                            item.name || "clothing item"
                          }`}
                        >
                          ×
                        </button>
                      </div>

                      <p>
                        {item.name || "Clothing Item"}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}

            <form
              className="outfits-save-form"
              onSubmit={saveOutfit}
            >
              <label htmlFor="outfit-name">
                Outfit Name
              </label>

              <input
                id="outfit-name"
                type="text"
                placeholder="e.g. Coffee Date"
                value={outfitName}
                onChange={(event) =>
                  setOutfitName(event.target.value)
                }
              />

              <button
                type="submit"
                disabled={
                  saving ||
                  selectedClothes.length < 2 ||
                  !outfitName.trim()
                }
              >
                {saving ? "Saving..." : "Save Outfit"}
              </button>
            </form>
          </section>
        </div>

        {/* Saved outfits */}
        <section className="outfits-saved-section">
          <div className="outfits-section-heading">
            <div>
              <h2>My Saved Outfits</h2>
              <p>
                Your favorite combinations, all in one place.
              </p>
            </div>

            <span>{outfits.length} saved</span>
          </div>

          {sortedOutfits.length === 0 ? (
            <div className="outfits-empty">
              <p>No saved outfits yet.</p>
            </div>
          ) : (
            <div className="outfits-saved-grid">
              {sortedOutfits.map((outfit) => {
                const items = (outfit.itemIds || []).map(
                  (id) => clothesById.get(id) || null
                );

                return (
                  <article
                    className="outfits-saved-card"
                    key={outfit.id}
                  >
                    <button
                      type="button"
                      className="outfits-saved-open"
                      onClick={() =>
                        openOutfit(outfit.id)
                      }
                    >
                      <div className="outfits-saved-images">
                        {items.slice(0, 4).map(
                          (item, index) => (
                            <div key={index}>
                              <ClothingImage item={item} />
                            </div>
                          )
                        )}
                      </div>

                      <div className="outfits-saved-info">
                        <h3>
                          {outfit.name || "My Outfit"}
                        </h3>

                        <p>
                          {items.length}{" "}
                          {items.length === 1
                            ? "piece"
                            : "pieces"}
                        </p>

                        <span>View Outfit Details →</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className="outfits-delete"
                      disabled={deletingId === outfit.id}
                      onClick={() =>
                        deleteOutfit(outfit.id)
                      }
                    >
                      {deletingId === outfit.id
                        ? "Deleting..."
                        : "Delete"}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Saved outfit details popup */}
      {viewingOutfit && (
        <div
          className="outfits-modal-backdrop"
          onClick={closeOutfit}
        >
          <div
            className="outfits-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="outfits-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="outfits-modal-header">
              <div>
                <span>OUTFIT DETAILS</span>

                <h2 id="outfits-modal-title">
                  {editingOutfit ? "Edit Outfit" : viewingOutfit.name || "My Outfit"}
                </h2>

                <p>
                  {viewingItems.length}{" "}
                  {viewingItems.length === 1
                    ? "piece"
                    : "pieces"}
                </p>
              </div>

              <button
                type="button"
                className="outfits-modal-close"
                onClick={closeOutfit}
                aria-label="Close outfit details"
              >
                ×
              </button>
            </div>

            {editingOutfit ? (
            <form onSubmit={saveEditedOutfit} style={{ padding: "18px 22px", overflowY: "auto" }}>
              <label htmlFor="edit-outfit-name" style={{ display: "block", marginBottom: 8, fontWeight: "bold" }}>Outfit Name</label>
              <input
                id="edit-outfit-name"
                value={editName}
                maxLength={100}
                onChange={event => setEditName(event.target.value)}
                disabled={updating}
                style={{ width: "100%", boxSizing: "border-box", padding: 12, marginBottom: 20, border: "1px solid #c9c2b1", borderRadius: 5 }}
              />
              <h3 style={{ marginBottom: 6 }}>Choose Clothing Items</h3>
              <p style={{ marginBottom: 12 }}>Click any item to add or remove it. At least two pieces are required.</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 12, maxHeight: 310, overflowY: "auto", marginBottom: 16 }}>
                {clothes.map(item => {
                  const selected = editItemIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={updating}
                      aria-pressed={selected}
                      onClick={() => toggleEditItem(item.id)}
                      style={{ padding: 7, border: selected ? "2px solid #4f5b2a" : "1px solid #d4c9b7", borderRadius: 7, background: selected ? "#e9eddf" : "#fffaf2", cursor: "pointer", color: "#4f5b2a", textAlign: "center" }}
                    >
                      <div style={{ height: 90, display: "flex", justifyContent: "center", alignItems: "center", overflow: "hidden", marginBottom: 6 }}>
                        {item.imageUrl ? <img src={item.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span>No image</span>}
                      </div>
                      <span style={{ display: "block", fontSize: 12 }}>{selected ? "✓ " : "+ "}{item.name || "Clothing Item"}</span>
                    </button>
                  );
                })}
              </div>
              <p style={{ marginBottom: 12 }}>{editItemIds.length} pieces selected</p>
              {editError && <p role="alert" style={{ color: "#a43e2d", marginBottom: 12 }}>{editError}</p>}
              <div className="outfits-modal-footer" style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" disabled={updating} onClick={() => { setEditingOutfit(false); setEditError(""); }}>Cancel</button>
                <button type="submit" disabled={updating || editItemIds.length < 2 || !editName.trim()} style={{ background: "#4f5b2a", color: "white", padding: "10px 18px", border: "none", borderRadius: 5, cursor: "pointer" }}>
                  {updating ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
            ) : (
              <>
            <div className="outfits-modal-items">
              {viewingItems.map((item, index) => (
                <div
                  className="outfits-detail-card"
                  key={item?.id || index}
                >
                  <div className="outfits-detail-image">
                    <ClothingImage item={item} />
                  </div>

                  <div className="outfits-detail-info">
                    <h3>
                      {item?.name ||
                        "Clothing Item Unavailable"}
                    </h3>

                    {item ? (
                      <div className="outfits-detail-attributes">
                        <p>
                          <strong>Category:</strong>{" "}
                          {displayValue(item.category)}
                        </p>

                        <p>
                          <strong>Color:</strong>{" "}
                          {displayValue(item.color)}
                        </p>

                        <p>
                          <strong>Pattern:</strong>{" "}
                          {displayValue(item.pattern)}
                        </p>

                        <p>
                          <strong>Season:</strong>{" "}
                          {displayValue(item.season)}
                        </p>

                        <p>
                          <strong>Occasion:</strong>{" "}
                          {displayValue(item.occasion)}
                        </p>
                      </div>
                    ) : (
                      <p className="outfits-unavailable">
                        This item is no longer available
                        in your wardrobe.
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="outfits-modal-footer">
              <button type="button" onClick={closeOutfit}>Close</button>
              <button type="button" onClick={startEditing} style={{ marginLeft: 10, background: "#4f5b2a", color: "white", padding: "10px 18px", border: "none", borderRadius: 5, cursor: "pointer" }}>
                Edit Outfit
              </button>
            </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
