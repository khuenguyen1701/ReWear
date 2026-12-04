
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth, db, storage } from "./firebase.jsx";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "firebase/storage";
import {
  collection,
  addDoc,
  serverTimestamp
} from "firebase/firestore";
import "../styles/AddClothing.css";

const MAX_FILES = 20;
const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const fields = [
  {
    field: "category",
    label: "Category",
    options: ["Top", "Bottom", "Dress", "Outerwear", "Shoes", "Accessories"]
  },
  {
    field: "color",
    label: "Color",
    options: ["Black", "White", "Beige", "Brown", "Blue", "Red", "Green", "Pink", "Gray", "Other"]
  },
  {
    field: "pattern",
    label: "Pattern",
    options: ["Solid", "Striped", "Floral", "Plaid", "Graphic", "Other"]
  },
  {
    field: "season",
    label: "Season",
    options: ["Spring", "Summer", "Fall", "Winter", "All seasons"]
  },
  {
    field: "occasion",
    label: "Occasion",
    options: ["Casual", "Work", "Formal", "Party", "Sport"]
  }
];

function emptyAttributes() {
  return {
    category: [],
    color: [],
    pattern: [],
    season: [],
    occasion: []
  };
}

function createItem(file) {
  return {
    id: crypto.randomUUID(),
    file,
    originalFile: file,
    backgroundRemoved: false,
    preview: URL.createObjectURL(file),
    name: "",
    attributes: emptyAttributes(),
    notes: "",
    aiMessage: "",
    status: ""
  };
}

function hasCompleteDetails(item) {
  return (
    item.name.trim() !== "" &&
    fields.every(({ field }) => item.attributes[field].length > 0)
  );
}

export default function AddClothing() {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const previewUrls = useRef(new Set());
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cameraRequestRef = useRef(0);

  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [message, setMessage] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const [removingBackground, setRemovingBackground] = useState(false);

  const busy = saving || analyzing || removingBackground;

  const selectedItem = items.find(item => item.id === selectedId);
  const completedCount = items.filter(hasCompleteDetails).length;

  useEffect(() => {
    const urls = previewUrls.current;

    return () => {
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
  if (!cameraOpen) return;

  let cancelled = false;

  async function startCamera() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Camera is unavailable. Please use HTTPS or localhost."
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      if (cancelled) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

    } catch (error) {
      if (!cancelled) {
        console.error("Camera error:", error);

        setCameraError(
          "Unable to access camera. Please check your camera permissions."
        );
      }
    }
  }

  startCamera();

  return () => {
    cancelled = true;
    cameraRequestRef.current++;

    streamRef.current?.getTracks().forEach(track => {
      track.stop();
    });

    streamRef.current = null;
  };
}, [cameraOpen]);

  function updateItem(id, changes) {
    setItems(previous =>
      previous.map(item =>
        item.id === id ? { ...item, ...changes } : item
      )
    );
  }

  function addPhotos(files) {
    if (busy) return;

    const selected = Array.from(files);
    if (selected.length === 0) return;

    const valid = selected.filter(file =>
      ALLOWED_TYPES.includes(file.type) &&
      file.size <= MAX_SIZE
    );

    const remaining = MAX_FILES - items.length;
    const added = valid.slice(0, Math.max(0, remaining));
    const newItems = added.map(createItem);

    newItems.forEach(item => {
      previewUrls.current.add(item.preview);
    });

    setItems(previous => [...previous, ...newItems]);

    if (!selectedId && newItems.length > 0) {
      setSelectedId(newItems[0].id);
    }

    if (valid.length !== selected.length) {
      setMessage(
        "Some photos were skipped. Use JPG, PNG, or WebP under 5 MB."
      );
    } else if (valid.length > remaining) {
      setMessage("You can add up to 20 photos.");
    } else {
      setMessage("");
    }
  }

  function handleFileChange(event) {
    addPhotos(event.target.files);
    event.target.value = "";
  }
  // Open device camera
function openCamera() {
  if (busy || items.length >= MAX_FILES) return;

  setCameraError("");
  setCameraReady(false);
  setCameraOpen(true);
}

// Close camera and release resources
function closeCamera() {
  cameraRequestRef.current++;

  streamRef.current?.getTracks().forEach(track => {
    track.stop();
  });

  streamRef.current = null;

  setCameraOpen(false);
  setCameraReady(false);
}

// Capture photo from camera
function capturePhoto() {
  const video = videoRef.current;

  if (!video || !cameraReady || !video.videoWidth) return;

  const canvas = document.createElement("canvas");

  // Limit resolution to keep file size manageable
  const scale = Math.min(
    1,
    1600 / Math.max(video.videoWidth, video.videoHeight)
  );

  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);

  const context = canvas.getContext("2d");

  if (!context) {
    setCameraError("Unable to capture photo.");
    return;
  }

  context.drawImage(
    video,
    0,
    0,
    canvas.width,
    canvas.height
  );

  const requestId = cameraRequestRef.current;

  canvas.toBlob(blob => {
    if (requestId !== cameraRequestRef.current) return;

    if (!blob) {
      setCameraError("Unable to capture photo.");
      return;
    }

    const file = new File(
      [blob],
      `camera-${Date.now()}.jpg`,
      { type: "image/jpeg" }
    );

    addPhotos([file]);
    closeCamera();

  }, "image/jpeg", 0.85);
}

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    addPhotos(event.dataTransfer.files);
  }

  function removeItem(id) {
    if (busy) return;

    const item = items.find(item => item.id === id);

    if (item) {
      URL.revokeObjectURL(item.preview);
      previewUrls.current.delete(item.preview);
    }

    const remaining = items.filter(item => item.id !== id);
    setItems(remaining);

    if (selectedId === id) {
      setSelectedId(remaining[0]?.id || null);
    }
  }

  function updateAttribute(field, values) {
    if (!selectedItem) return;

    updateItem(selectedItem.id, {
      attributes: {
        ...selectedItem.attributes,
        [field]: values
      }
    });
  }

  // Remove background and apply ReWear's default background
async function removeItemBackground() {
  if (!selectedItem || busy) return;

  const itemId = selectedItem.id;
  const originalFile = selectedItem.originalFile;

  setRemovingBackground(true);
  setMessage("");

  let bitmap = null;

  try {
    // Load the library only when needed
    const { removeBackground } = await import(
      "@imgly/background-removal"
    );

    // Remove original background
    const transparentBlob = await removeBackground(originalFile);

    bitmap = await createImageBitmap(transparentBlob);

    // Create a standardized square image
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 1000;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Unable to process image.");
    }

    // ReWear default background
    context.fillStyle = "#f5efe3";
    context.fillRect(0, 0, canvas.width, canvas.height);

    // Fit the image without stretching it
    const padding = 50;

    const scale = Math.min(
      (canvas.width - padding * 2) / bitmap.width,
      (canvas.height - padding * 2) / bitmap.height
    );

    const width = bitmap.width * scale;
    const height = bitmap.height * scale;

    const x = (canvas.width - width) / 2;
    const y = (canvas.height - height) / 2;

    context.drawImage(bitmap, x, y, width, height);

    // Convert processed image into an uploadable file
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        result => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error("Image conversion failed."));
          }
        },
        "image/jpeg",
        0.92
      );
    });

    const processedFile = new File(
      [blob],
      `rewear-${Date.now()}.jpg`,
      { type: "image/jpeg" }
    );

    if (processedFile.size > MAX_SIZE) {
      throw new Error("Processed image is too large.");
    }

    const newPreview = URL.createObjectURL(processedFile);

    previewUrls.current.add(newPreview);

    URL.revokeObjectURL(selectedItem.preview);
    previewUrls.current.delete(selectedItem.preview);

    updateItem(itemId, {
      file: processedFile,
      preview: newPreview,
      backgroundRemoved: true
    });

  } catch (error) {
    console.error("Background removal error:", error);

    setMessage(
      "Unable to remove background. " +
      "You can still use your original photo."
    );

  } finally {
    bitmap?.close();
    setRemovingBackground(false);
  }
}

// Restore original image
function restoreOriginalBackground() {
  if (!selectedItem || busy) return;

  const originalFile = selectedItem.originalFile;
  const originalPreview = URL.createObjectURL(originalFile);

  URL.revokeObjectURL(selectedItem.preview);
  previewUrls.current.delete(selectedItem.preview);
  previewUrls.current.add(originalPreview);

  updateItem(selectedItem.id, {
    file: originalFile,
    preview: originalPreview,
    backgroundRemoved: false
  });

  setMessage("");
}

  async function analyzeImage() {
    if (!selectedItem || busy) return;

    const itemId = selectedItem.id;
    const file = selectedItem.file;

    if (file.size > 4 * 1024 * 1024) {
      setMessage(
        "This image is too large for AI analysis. " +
        "Please use an image under 4 MB or enter details manually."
      );
      return;
    }

    setAnalyzing(true);
    setMessage("");

    try {
      const user = auth.currentUser;

      if (!user) {
        throw new Error("Please log in first.");
      }

      const token = await user.getIdToken();
      const form = new FormData();
      form.append("image", file);

      const response = await fetch("/api/analyze-clothing", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: form
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "AI analysis failed.");
      }

      // Check whether the photo contains clothing
      if (data.isClothing === false) {
        updateItem(itemId, {
          aiMessage:
            "No clothing item detected. Please upload a clear photo of clothing, shoes, or accessories."
        });

        return;
      }

      setItems(previous =>
        previous.map(item => {
          if (item.id !== itemId) return item;

          const updatedAttributes = { ...item.attributes };

          for (const { field, options } of fields) {
            const suggestions = Array.isArray(data[field])
              ? data[field]
              : [];

            updatedAttributes[field] = suggestions.filter(value =>
              options.includes(value)
            );
          }

          return {
            ...item,
            name: data.name || item.name,
            attributes: updatedAttributes,
            aiMessage: "AI suggestions added. Please review them."
          };
        })
      );
    } catch (error) {
      console.error("AI analysis error:", error);
      setMessage(
        "AI analysis is unavailable. " +
        "You can still enter clothing details manually."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function saveItems() {
    if (busy || items.length === 0) return;

    const user = auth.currentUser;

    if (!user) {
      setMessage("Please log in first.");
      return;
    }

    setSaving(true);
    setMessage("");

    const failedItems = [];
    let successful = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];

      updateItem(item.id, { status: "Uploading..." });

      let imageRef = null;
      let uploaded = false;

      try {
        const extensions = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/webp": "webp"
        };

        const extension = extensions[item.file.type];
        const imagePath =
          `clothing/${user.uid}/${crypto.randomUUID()}.${extension}`;

        imageRef = ref(storage, imagePath);

        await uploadBytes(imageRef, item.file, {
          contentType: item.file.type
        });

        uploaded = true;

        const imageUrl = await getDownloadURL(imageRef);

        await addDoc(collection(db, "clothingItems"), {
          userId: user.uid,
          name: item.name.trim() || `Untitled Item ${i + 1}`,
          imageUrl,
          imagePath,
          category: item.attributes.category,
          color: item.attributes.color,
          pattern: item.attributes.pattern,
          season: item.attributes.season,
          occasion: item.attributes.occasion,
          notes: item.notes.trim(),
          detailsComplete: hasCompleteDetails(item),
          createdAt: serverTimestamp()
        });

        successful++;
        updateItem(item.id, { status: "Saved" });
      } catch (error) {
        console.error("Unable to save item:", error);

        failedItems.push(item);
        updateItem(item.id, { status: "Failed" });

        if (uploaded && imageRef) {
          try {
            await deleteObject(imageRef);
          } catch (cleanupError) {
            console.error("Image cleanup failed:", cleanupError);
          }
        }
      }
    }

    setSaving(false);

    if (failedItems.length === 0) {
      navigate("/wardrobe");
      return;
    }

    const failedIds = new Set(failedItems.map(item => item.id));

    items.forEach(item => {
      if (!failedIds.has(item.id)) {
        URL.revokeObjectURL(item.preview);
        previewUrls.current.delete(item.preview);
      }
    });

    setItems(
      failedItems.map(item => ({
        ...item,
        status: "Failed"
      }))
    );

    setSelectedId(failedItems[0]?.id || null);

    setMessage(
      `${successful} items saved. ${failedItems.length} failed. You can retry the remaining items.`
    );
  }

  return (
    <div className="add-clothing-page">
      <header className="upload-header">
        <h2 className="brand">Rewear</h2>

        <button
          type="button"
          onClick={() => navigate("/wardrobe")}
          disabled={busy}
        >
          My Wardrobe
        </button>
      </header>

      <main className="upload-container">
        <p className="eyebrow">
          ADD ITEM HERE
        </p>

        <h1>Make your digital wardrobe bigger!</h1>

        <section className="upload-card">
          <h3>Add photo(s)</h3>

          <div
            className={`unified-dropzone ${dragging ? "dragging" : ""}`}
            onDragOver={event => {
              event.preventDefault();
              if (!busy) {
                setDragging(true);
              }
            }}
            onDragLeave={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setDragging(false);
              }
            }}
            onDrop={handleDrop}
          >
            {/* <span className="unified-upload-icon">＋</span> */}

            <strong>Put your clothing photos here</strong>

            <div className="photo-source-buttons">
              <button
                type="button"
                className="unified-choose-button"
                onClick={() => inputRef.current?.click()}
                disabled={busy || items.length >= MAX_FILES}
              >
                Choose Photos
              </button>

              <button
                type="button"
                className="unified-camera-button"
                onClick={openCamera}
                disabled={busy || items.length >= MAX_FILES}
              >
                Take Photo
              </button>
            </div>

            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFileChange}
              disabled={busy || items.length >= MAX_FILES}
              style={{ display: "none" }}
            />

            <small>
              Up to 20 photos
            </small>
          </div>

          <div className="unified-photo-heading">
            <h3>({items.length}/{MAX_FILES})</h3>
          </div>

          {items.length > 0 && (
            <div className="unified-photo-grid">
              {items.map((item, index) => (
                <div
                  key={item.id}
                  className={`unified-photo-card ${
                    selectedId === item.id ? "selected" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="unified-photo-select"
                    onClick={() => setSelectedId(item.id)}
                    disabled={busy}
                  >
                    <img
                      src={item.preview}
                      alt={`Clothing item ${index + 1}`}
                    />

                    <span className="unified-photo-name">
                      {item.name || `Item ${index + 1}`}
                    </span>

                    <span className="unified-photo-status">
                      {item.status ||
                        (hasCompleteDetails(item)
                          ? "Details complete"
                          : "Needs details")}
                    </span>
                  </button>

                  {!busy && (
                    <button
                      type="button"
                      className="unified-remove"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove item ${index + 1}`}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {selectedItem && (
          <section className="upload-card">
            <div className="unified-details-heading">
              <h3>Item details</h3>
              <span className="unified-optional">Optional</span>
            </div>

            {selectedItem.aiMessage && (
                <p
                  className={
                    selectedItem.aiMessage.startsWith("No clothing")
                      ? "ai-analysis-warning"
                      : "ai-analysis-success"
                  }
                  role="status"
                >
                  {selectedItem.aiMessage}
                </p>
              )}

            <div className="background-removal-area">

  <img
    src={selectedItem.preview}
    alt="Selected clothing preview"
    className="background-item-preview"
  />

  <button
    type="button"
    className="background-action-button"
    onClick={
      selectedItem.backgroundRemoved
        ? restoreOriginalBackground
        : removeItemBackground
    }
    disabled={busy}
  >
    {removingBackground
      ? "Removing background..."
      : selectedItem.backgroundRemoved
        ? "Restore Original"
        : "Remove Background"}
  </button>

  {removingBackground && (
    <p role="status">
      Processing your photo. Please wait...
    </p>
  )}

  {selectedItem.backgroundRemoved && (
    <p className="background-success" role="status">
      Background removed successfully.
    </p>
  )}

</div>

            <div className="ai-analysis-area">
              <button
                type="button"
                className="ai-analyze-button"
                onClick={analyzeImage}
                disabled={busy}
              >
                {analyzing
                  ? "Analyzing photo..."
                  : "Try AI assistant"}
              </button>

              <p className="ai-analysis-hint">
                Review them below.
              </p>

              {/* {selectedItem.aiMessage && (
                <p className="ai-analysis-success" role="status">
                  {selectedItem.aiMessage}
                </p>
              )} */}
            </div>

            <div className="form-grid">
              <div className="form-field full-width">
                <label htmlFor="item-name">Item Name</label>

                <input
                  id="item-name"
                  type="text"
                  value={selectedItem.name}
                  onChange={event =>
                    updateItem(selectedId, {
                      name: event.target.value
                    })
                  }
                  placeholder="e.g. My Favorite Summer Dress"
                  maxLength={100}
                  disabled={busy}
                />
              </div>

              {fields.map(({ field, label, options }) => (
                <div key={`${selectedId}-${field}`} className="form-field full-width">
                  <label>{label}</label>
                  <div
                    role="group"
                    aria-label={label}
                    style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px" }}
                  >
                    {options.map(option => {
                      const selected = selectedItem.attributes[field].includes(option);

                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={selected}
                          disabled={busy}
                          onClick={() => {
                            const current = selectedItem.attributes[field];
                            updateAttribute(
                              field,
                              selected
                                ? current.filter(value => value !== option)
                                : [...current, option]
                            );
                          }}
                          style={{
                            padding: "9px 15px",
                            border: "1px solid #a6a58c",
                            borderRadius: "20px",
                            background: selected ? "#4f5b2a" : "#f5efe3",
                            color: selected ? "#fffaf2" : "#4f5b2a",
                            fontFamily: "Georgia, serif",
                            fontSize: "14px",
                            cursor: busy ? "not-allowed" : "pointer",
                            opacity: busy ? 0.6 : 1
                          }}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="form-field notes-field">
              <label htmlFor="clothing-notes">
                Notes / Description (Optional)
              </label>

              <textarea
                id="clothing-notes"
                value={selectedItem.notes}
                onChange={event =>
                  updateItem(selectedId, {
                    notes: event.target.value
                  })
                }
                placeholder="Describe your clothing item..."
                rows={4}
                maxLength={500}
                disabled={busy}
              />

              <small>
                {selectedItem.notes.length}/500 characters
              </small>
            </div>
          </section>
        )}

        {message && (
          <p className="upload-error" role="status">
            {message}
          </p>
        )}

        {items.length > 0 && (
          <p className="unified-summary">
            {completedCount} of {items.length} items have complete details.
            You can save the others now and organize them later.
          </p>
        )}

        <div className="form-actions">
          <button
            type="button"
            className="cancel-button"
            onClick={() => navigate("/wardrobe")}
            disabled={busy}
          >
            Cancel
          </button>

          <button
            type="button"
            className="save-button"
            onClick={saveItems}
            disabled={busy || items.length === 0}
          >
            {saving
              ? "Uploading..."
              : `Add to Wardrobe`}
          </button>
        </div>
            </main>

      {cameraOpen && (
        <div className="camera-overlay">
          <div
            className="camera-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Take clothing photo"
          >
            <h2>Take a Clothing Photo</h2>

            <p>Position your clothing item inside the frame.</p>

            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onCanPlay={() => setCameraReady(true)}
              className="camera-preview"
            />

            {!cameraReady && !cameraError && (
              <p>Starting camera...</p>
            )}

            {cameraError && (
              <p className="upload-error" role="alert">
                {cameraError}
              </p>
            )}

            <div className="camera-actions">
              <button
                type="button"
                className="cancel-button"
                onClick={closeCamera}
              >
                Cancel
              </button>

              <button
                type="button"
                className="save-button"
                onClick={capturePhoto}
                disabled={!cameraReady}
              >
                Capture Photo
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}