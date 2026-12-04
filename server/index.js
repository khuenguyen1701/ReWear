
import dotenv from "dotenv";

dotenv.config({
  path: new URL("../.env.local", import.meta.url)
});
import express from "express";
import multer from "multer";
import OpenAI from "openai";
import admin from "firebase-admin";

const app = express();
const port = Number(process.env.PORT || 3001);

// Check OpenAI API key
if (!process.env.OPENAI_API_KEY) {
  console.error("Missing OPENAI_API_KEY in server/.env");
  process.exit(1);
}

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY
      ?.replace(/\\n/g, "\n")
  })
});

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Image upload settings
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (_req, file, callback) => {
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(new Error("Unsupported image format."));
    }

    callback(null, true);
  }
});

// AI clothing analysis
app.post(
  "/api/analyze-clothing",
  upload.single("image"),
  async (req, res) => {
    // Verify Firebase authentication
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Please log in first."
      });
    }

    try {
      await admin.auth().verifyIdToken(
        authorization.slice(7)
      );
    } catch (error) {
      console.error("Firebase authentication error:", {
        code: error.code,
        message: error.message
      });

      return res.status(401).json({
        error: "Firebase authentication failed. Please log in again."
      });
    }

    // Check uploaded image
    if (!req.file) {
      return res.status(400).json({
        error: "Please upload a JPG, PNG, or WebP image."
      });
    }

    try {
      // Convert image to base64
      const base64 = req.file.buffer.toString("base64");

      const imageUrl =
        `data:${req.file.mimetype};base64,${base64}`;

      // Send image to OpenAI
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        temperature: 0,
        response_format: {
          type: "json_object"
        },
        messages: [
          {
            role: "system",
            content: `
You classify one clothing item from an image.

Respond with a JSON object only.

Required keys:
- name: short descriptive string
- category: array of strings
- color: array of strings
- pattern: array of strings
- season: array of strings
- occasion: array of strings

Allowed category:
Top, Bottom, Dress, Outerwear, Shoes, Accessories

Allowed color:
Black, White, Beige, Brown, Blue, Red,
Green, Pink, Gray, Other

Allowed pattern:
Solid, Striped, Floral, Plaid, Graphic, Other

Allowed season:
Spring, Summer, Fall, Winter, All seasons

Allowed occasion:
Casual, Work, Formal, Party, Sport

Rules:
- Choose one category.
- Choose one or two colors.
- Choose one pattern.
- Suggest reasonable seasons and occasions.
- Only use the listed values.
- If an attribute cannot be determined, use an empty array.
- Do not invent brands, fabrics, or invisible details.
`
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Identify this clothing item and suggest editable wardrobe attributes."
              },
              {
                type: "image_url",
                image_url: {
                  url: imageUrl,
                  detail: "low"
                }
              }
            ]
          }
        ]
      });

      // Parse AI response
      const content = response.choices[0]?.message?.content;

      if (!content) {
        throw new Error("OpenAI returned an empty response.");
      }

      const data = JSON.parse(content);

      console.log("Clothing analysis completed successfully.");

      res.json(data);

    } catch (error) {
      // Log the real error in the backend terminal
      console.error("Analyze clothing error:", {
        status: error.status,
        code: error.code,
        message: error.message
      });

      // Invalid OpenAI API key
      if (error.status === 401) {
        return res.status(500).json({
          error: "OpenAI API authentication failed. Check your API key."
        });
      }

      // API quota or rate limit
      if (error.status === 429) {
        return res.status(503).json({
          error: "OpenAI API quota or rate limit reached. Check your API billing and usage."
        });
      }

      // Access denied
      if (error.status === 403) {
        return res.status(500).json({
          error: "OpenAI API access denied. Check your project permissions."
        });
      }

      // Model or request error
      if (error.status === 400 || error.status === 404) {
        return res.status(500).json({
          error: "OpenAI could not process the request. Check the backend terminal."
        });
      }

      // Other errors
      return res.status(500).json({
        error: "AI analysis failed. Check the backend terminal for details."
      });
    }
  }
);

// Handle image upload errors
app.use((error, _req, res, _next) => {
  if (
    error instanceof multer.MulterError &&
    error.code === "LIMIT_FILE_SIZE"
  ) {
    return res.status(413).json({
      error: "Image must be under 5 MB."
    });
  }

  console.error("Image upload error:", error.message);

  return res.status(400).json({
    error: "Invalid image upload."
  });
});

// Start server
app.listen(port, () => {
  console.log(
    `ReWear AI server running on http://localhost:${port}`
  );
});
