exports.handler = async (event) => {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed." });
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return reply(500, { error: "The AI stylist is not configured yet. The site owner must add the OPENAI_API_KEY environment variable in Netlify." });
  try {
    const body = JSON.parse(event.body || "{}");
    const items = Array.isArray(body.items) ? body.items.slice(0, 12) : [];
    if (!items.length) return reply(400, { error: "Add some clothes to your closet first." });
    const occasion = String(body.occasion || "everyday wear").slice(0, 120);
    const content = [{ type: "input_text", text: `You are the friendly personal fashion stylist inside My Style. Examine the attached wardrobe photos as well as their labels. Suggest 2 practical outfit combinations using ONLY the listed wardrobe items. Do not invent clothes the user does not own. Identify visible colours and garment types from the photos; if an image is unclear, say so. If a category is missing, say so and suggest the best available combination. Include shoes/accessories only if present. Explain briefly why the colours and shapes work together. Keep advice warm, clear and concise. Occasion: ${occasion}. Wardrobe labels: ${JSON.stringify(items.map((item, index) => ({ id: index + 1, name: String(item.name || "Clothing item").slice(0,80), category: String(item.category || "Other").slice(0,30), hasPhoto: !!item.image })))}` }];
    for (let i = 0; i < items.length; i++) {
      const image = items[i].image;
      if (typeof image === "string" && /^data:image\/(jpeg|png|webp);base64,/i.test(image) && image.length < 900000) {
        content.push({ type: "input_text", text: `Wardrobe item ${i + 1}: ${String(items[i].name || "Clothing item").slice(0,80)} (${String(items[i].category || "Other").slice(0,30)}). Photo:` });
        content.push({ type: "input_image", image_url: image, detail: "low" });
      }
    }
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-4.1-mini", input: [{ role: "user", content }], max_output_tokens: 650 })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("OpenAI request failed", response.status, data && data.error && data.error.code);
      return reply(502, { error: "The AI stylist could not respond. Check the API key and API billing in the account connected to this site." });
    }
    const suggestion = (data.output || []).flatMap((entry) => entry.content || []).filter((part) => part.type === "output_text").map((part) => part.text).join("\n").trim();
    if (!suggestion) return reply(502, { error: "The AI stylist returned an empty answer. Please try again." });
    return reply(200, { suggestion });
  } catch (error) {
    console.error("Style advisor error", error && error.message);
    return reply(400, { error: "Could not process that request. Please try again." });
  }
};
