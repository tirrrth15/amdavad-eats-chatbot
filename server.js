import "dotenv/config";
import express from "express";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;
const model = process.env.OPENROUTER_MODEL || "openrouter/free";
const restaurants = JSON.parse(
  readFileSync(join(__dirname, "data", "restaurants.json"), "utf8"),
);

app.use(express.json({ limit: "20kb" }));
app.use(express.static(join(__dirname, "public")));

app.get("/api/health", (_req, res) => {
  res.json({ success: true, app: "Amdavad Eats", restaurantCount: restaurants.length });
});

function safeHistory(value) {
  if (!Array.isArray(value)) return [];

  return value
    .slice(-8)
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "model") &&
        typeof item.text === "string",
    )
    .map((item) => ({
      role: item.role === "model" ? "assistant" : "user",
      content: item.text.slice(0, 1200),
    }));
}

function parseModelJson(text) {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

function fallbackRestaurants(message) {
  const query = String(message || "").toLowerCase();
  const areaTerms = ["navrangpura", "vasna", "satellite", "law garden", "c.g. road"];
  const cuisineTerms = ["gujarati", "kathiyawadi", "punjabi", "north indian", "south indian", "asian", "momos", "ramen", "thali"];
  const matchedArea = areaTerms.find((term) => query.includes(term));
  const matchedCuisine = cuisineTerms.find((term) => query.includes(term));

  const scored = restaurants.map((restaurant) => {
    const cuisines = Array.isArray(restaurant.cuisines) ? restaurant.cuisines : [];
    const tags = Array.isArray(restaurant.tags) ? restaurant.tags : [];
    const area = typeof restaurant.area === "string" ? restaurant.area : "";
    let score = 0;
    if (matchedArea && area.toLowerCase().includes(matchedArea)) score += 3;
    if (
      matchedCuisine &&
      [...cuisines, ...tags]
        .join(" ")
        .toLowerCase()
        .includes(matchedCuisine)
    ) score += 4;
    if ((query.includes("vegetarian") || query.includes("veg")) && restaurant.vegetarian) score += 1;
    return { restaurant, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ restaurant }) => restaurant);
}

app.post("/api/chat", async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message) return res.status(400).json({ error: "Type a message first." });
  if (message.length > 1000) {
    return res.status(400).json({ error: "Please keep your message under 1,000 characters." });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "The chatbot is not connected yet. Add OPENROUTER_API_KEY to your local .env file, then restart the server.",
    });
  }

  const restaurantContext = restaurants.map((restaurant) => ({
    id: restaurant.id,
    name: restaurant.name,
    area: restaurant.area,
    cuisines: restaurant.cuisines,
    vegetarian: restaurant.vegetarian,
    approximateCostForTwoINR: restaurant.approxCostForTwoINR,
    description: restaurant.description,
    tags: restaurant.tags,
  }));

  const systemInstruction = [
    "You are Amdavad Eats, a friendly restaurant suggestion chatbot for Ahmedabad, India.",
    "Recommend only restaurants from the supplied catalogue. Never invent a restaurant, address, price, rating, opening time, availability, or booking confirmation.",
    "Use the user's cuisine, area, budget, group, and dietary preferences to select up to three catalogue IDs.",
    "If the catalogue has no suitable match, say so and ask one helpful follow-up question.",
    "Approximate costs are estimates for two people and can change; state that briefly whenever you mention a cost. If a cost is null, do not guess it.",
    "Reply in warm, concise plain text. Return valid JSON only, with this shape: {\"reply\":\"...\",\"restaurantIds\":[\"id-from-catalogue\"]}.",
    `Restaurant catalogue: ${JSON.stringify(restaurantContext)}`,
  ].join("\n");

  const messages = [
    { role: "system", content: systemInstruction },
    ...safeHistory(req.body?.history),
    { role: "user", content: message },
  ];

  try {
    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.35,
        }),
      },
    );

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("OpenRouter API error for model", model, response.status, payload?.error?.message || "No provider message returned");

      if ([429, 502, 503, 504].includes(response.status)) {
        // Keep this path independent of the AI provider and defensive against
        // an incomplete catalogue entry, so an upstream outage still gets a reply.
        let localMatches = restaurants.slice(0, 3);
        try {
          const rankedMatches = fallbackRestaurants(message);
          if (rankedMatches.length) localMatches = rankedMatches;
        } catch (fallbackError) {
          console.error("Local restaurant fallback error:", fallbackError);
        }
        return res.json({
          reply: "The AI service is busy right now, so I’m matching your request against the saved Ahmedabad restaurant list. These are catalogue suggestions, not live availability.",
          restaurants: localMatches,
          fallback: true,
        });
      }

      const message = response.status === 429
        ? "OpenRouter's current request limit has been reached. Try again later."
        : response.status === 401 || response.status === 403
          ? "OpenRouter could not authenticate this key. Check OPENROUTER_API_KEY in your local .env file."
          : "OpenRouter could not answer right now. Please try again in a moment.";
      return res.status(response.status === 429 ? 429 : 502).json({ error: message });
    }

    const generatedText = payload.choices?.[0]?.message?.content;
    if (!generatedText) {
      return res.status(502).json({ error: "The assistant returned an empty reply. Please try again." });
    }

    let parsed;
    try {
      parsed = parseModelJson(generatedText);
    } catch {
      return res.json({
        reply: generatedText,
        restaurants: fallbackRestaurants(message),
      });
    }
    const requestedIds = Array.isArray(parsed.restaurantIds) ? parsed.restaurantIds : [];
    const selected = requestedIds
      .map((id) => restaurants.find((restaurant) => restaurant.id === id))
      .filter(Boolean)
      .slice(0, 3);
    const safePicks = selected.length ? selected : fallbackRestaurants(message);

    return res.json({
      reply: typeof parsed.reply === "string" ? parsed.reply : "Here are a few options to consider.",
      restaurants: safePicks,
    });
  } catch (error) {
    console.error("Chat route error:", error);
    return res.status(502).json({ error: "I couldn't reach the restaurant assistant. Check your connection and try again." });
  }
});

app.listen(port, () => {
  console.log(`Amdavad Eats is running at http://localhost:${port}`);
});
