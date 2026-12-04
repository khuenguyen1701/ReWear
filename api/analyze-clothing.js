import OpenAI from "openai";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const MAX_SIZE = 4 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

// Allowed clothing attributes
const fields = {
  category: [
    "Top", "Bottom", "Dress",
    "Outerwear", "Shoes", "Accessories"
  ],
  color: [
    "Black", "White", "Beige", "Brown",
    "Blue", "Red", "Green", "Pink",
    "Gray", "Other"
  ],
  pattern: [
    "Solid", "Striped", "Floral",
    "Plaid", "Graphic", "Other"
  ],
  season: [
    "Spring", "Summer", "Fall",
    "Winter", "All seasons"
  ],
  occasion: [
    "Casual", "Work", "Formal",
    "Party", "Sport"
  ]
};

// Initialize Firebase Admin
function initializeFirebase() {
  if (getApps().length === 0) {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY
          ?.replace(/\\n/g, "\n")
      })
    });
  }
}

// Analyze clothing image
export async function POST(request) {
  try {
    initializeFirebase();

    // 1. Verify authenticated user
    const authorization =
      request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return Response.json(
        { error: "Please log in first." },
        { status: 401 }
      );
    }

    const token = authorization.slice(7);

    try {
      await getAuth().verifyIdToken(token);
    } catch {
      return Response.json(
        { error: "Invalid authentication token." },
        { status: 401 }
      );
    }

    // 2. Receive uploaded image
    const form = await request.formData();
    const image = form.get("image");

    if (!image || typeof image === "string") {
      return Response.json(
        { error: "No image provided." },
        { status: 400 }
      );
    }

    // 3. Validate image
    if (!ALLOWED_TYPES.includes(image.type)) {
      return Response.json(
        { error: "Unsupported image type." },
        { status: 400 }
      );
    }

    if (image.size === 0 || image.size > MAX_SIZE) {
      return Response.json(
        { error: "AI analysis requires an image under 4 MB." },
        { status: 400 }
      );
    }

    // 4. Convert image to base64
    const buffer = Buffer.from(
      await image.arrayBuffer()
    );

    const base64 = buffer.toString("base64");

    // 5. Initialize OpenAI
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: 30000,
      maxRetries: 0
    });

    // 6. Request clothing classification
    const response = await openai.responses.create({
      model: "gpt-4.1-mini",

      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: `
First, determine whether the image contains
a recognizable clothing item, shoe, or fashion accessory
that is a clear subject of the photo.

If no clothing item is detected:
- Set isClothing to false.
- Return an empty name.
- Return empty arrays for all attributes.

If a clothing item is detected:
- Set isClothing to true.
- Suggest a short descriptive item name.
- Classify the clothing attributes.

Do not classify unrelated objects, food,
animals, electronics, furniture, or landscapes
as clothing.

Only use the following allowed values:
${JSON.stringify(fields)}

All attributes must be arrays of strings.
Use empty arrays when uncertain.
Do not invent unsupported categories.

Return only the requested structured data.
              `
            },
            {
              type: "input_image",
              image_url:
                `data:${image.type};base64,${base64}`,
              detail: "low"
            }
          ]
        }
      ],

      text: {
        format: {
          type: "json_schema",
          name: "clothing_classification",
          strict: true,
          schema: {
            type: "object",
            properties: {
                isClothing: {
                    type: "boolean"
                },
                name: {
                    type: "string"
                },
              ...Object.fromEntries(
                Object.entries(fields).map(
                  ([field, options]) => [
                    field,
                    {
                      type: "array",
                      items: {
                        type: "string",
                        enum: options
                      }
                    }
                  ]
                )
              )
            },
            required: [
                "isClothing",
                "name",
                "category",
                "color",
                "pattern",
                "season",
                "occasion"
                ],
            additionalProperties: false
          }
        }
      },

      max_output_tokens: 400,
      store: false
    });

    // 7. Return classification to frontend
    const result = JSON.parse(response.output_text);

    return Response.json(result);

  } catch (error) {
    console.error(
      "AI classification error:",
      error.message
    );

    return Response.json(
      {
        error:
          "AI analysis is currently unavailable. " +
          "Please enter clothing details manually."
      },
      { status: 500 }
    );
  }
}