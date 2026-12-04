
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth, db, storage } from "./firebase.jsx";
import { addDoc, collection } from "firebase/firestore";
import {
  getDownloadURL,
  ref,
  uploadBytes
} from "firebase/storage";
import "../styles/QuickAdd.css";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 20;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function QuickAdd() {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const previewsRef = useRef(new Set());

  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    return () => {
      previewsRef.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, []);

  function addPhotos(files) {
    if (uploading) return;

    const selected = Array.from(files);
    const valid = selected.filter(
      (file) =>
        ALLOWED_TYPES.includes(file.type) &&
        file.size <= MAX_FILE_SIZE
    );

    const remaining = MAX_FILES - photos.length;
    const added = valid.slice(0, remaining);

    const newPhotos = added.map((file) => {
      const preview = URL.createObjectURL(file);
      previewsRef.current.add(preview);

      return {
        id: crypto.randomUUID(),
        file,
        preview
      };
    });

    setPhotos((previous) => [...previous, ...newPhotos]);

    if (valid.length !== selected.length) {
      setMessage(
        "Some files were skipped. Use JPG, PNG, or WebP under 5 MB."
      );
    } else if (valid.length > remaining) {
      setMessage("You can add up to 20 photos.");
    } else {
      setMessage("");
    }
  }

  function handleFiles(event) {
    addPhotos(event.target.files);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);

    if (uploading) return;

    addPhotos(event.dataTransfer.files);
  }

  function removePhoto(id) {
    const photo = photos.find((item) => item.id === id);

    if (photo) {
      URL.revokeObjectURL(photo.preview);
      previewsRef.current.delete(photo.preview);
    }

    setPhotos((previous) =>
      previous.filter((item) => item.id !== id)
    );
  }

  async function uploadAll() {
    const user = auth.currentUser;

    if (!user) {
      setMessage("Please log in first.");
      return;
    }

    if (photos.length === 0 || uploading) return;

    setUploading(true);
    setMessage("");
    setProgress({});

    let successful = 0;
    let failed = 0;
    const failedPhotos = [];

    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];

      setProgress((previous) => ({
        ...previous,
        [photo.id]: "Uploading..."
      }));

      try {
        const extension =
          photo.file.type === "image/png"
            ? "png"
            : photo.file.type === "image/webp"
              ? "webp"
              : "jpg";

        const imagePath =
          `clothing/${user.uid}/${crypto.randomUUID()}.${extension}`;

        const imageRef = ref(storage, imagePath);

        await uploadBytes(imageRef, photo.file, {
          contentType: photo.file.type
        });

        const imageUrl = await getDownloadURL(imageRef);

        await addDoc(collection(db, "clothingItems"), {
          userId: user.uid,
          name: `Untitled Item ${i + 1}`,
          imageUrl,
          imagePath,
          category: [],
          color: [],
          pattern: [],
          season: [],
          occasion: [],
          notes: "",
          detailsComplete: false
        });

        successful++;

        setProgress((previous) => ({
          ...previous,
          [photo.id]: "Saved"
        }));
      } catch (error) {
        console.error("Upload failed:", error);
        failed++;
        failedPhotos.push(photo);

        setProgress((previous) => ({
          ...previous,
          [photo.id]: "Failed"
        }));
      }
    }

    setUploading(false);

    if (failed === 0) {
      navigate("/wardrobe");
    } else {
      const failedIds = new Set(
        failedPhotos.map((photo) => photo.id)
      );

      photos.forEach((photo) => {
        if (!failedIds.has(photo.id)) {
          URL.revokeObjectURL(photo.preview);
          previewsRef.current.delete(photo.preview);
        }
      });

      setPhotos(failedPhotos);

      setMessage(
        `${successful} items saved. ${failed} failed. You can retry the failed photos.`
      );
    }
  }

  return (
    <div className="quick-add-page">
      <h1>Quick Add</h1>

      <p className="quick-add-description">
        Add your clothing photos now and organize them later.
      </p>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setDragging(false);
          }
        }}
        onDrop={handleDrop}
        style={{
          border: dragging
            ? "2px dashed #4f5b2a"
            : "2px dashed #c5b6a5",
          borderRadius: "12px",
          padding: "35px 20px",
          textAlign: "center",
          background: dragging ? "#ead1bb" : "#f5efe3",
          marginBottom: "20px"
        }}
      >
        <p style={{ fontWeight: "bold" }}>
          Drag clothing photos here
        </p>

        <p>or</p>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || photos.length >= MAX_FILES}
          style={{
            padding: "10px 20px",
            background: "#4f5b2a",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer"
          }}
        >
          Add Photos
        </button>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={handleFiles}
          disabled={uploading || photos.length >= MAX_FILES}
          style={{ display: "none" }}
        />
      </div>

      <p>{photos.length} / {MAX_FILES} photos selected</p>

      {message && (
        <p className="quick-add-message">{message}</p>
      )}

      <div className="quick-add-grid">
        {photos.map((photo) => (
          <div className="quick-add-card" key={photo.id}>
            <img src={photo.preview} alt={photo.file.name} />

            <p>{photo.file.name}</p>

            {progress[photo.id] && (
              <p className="quick-add-status">
                {progress[photo.id]}
              </p>
            )}

            {!uploading && (
              <button
                type="button"
                onClick={() => removePhoto(photo.id)}
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="quick-add-actions">
        <button
          type="button"
          onClick={() => navigate("/wardrobe")}
          disabled={uploading}
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={uploadAll}
          disabled={uploading || photos.length === 0}
        >
          {uploading
            ? "Uploading..."
            : `Upload ${photos.length} Items`}
        </button>
      </div>
    </div>
  );
}

export default QuickAdd;
