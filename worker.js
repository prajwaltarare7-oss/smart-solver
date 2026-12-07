export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || "https://prajwaltarare7-oss.github.io";
    const cors = {
      "Access-Control-Allow-Origin": allowed,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return json({ error: "Use POST." }, 405, cors);
    if (origin && origin !== allowed && origin !== allowed + "/") return json({ error: "Origin not allowed." }, 403, cors);
    if (!env.GEMINI_API_KEY) return json({ error: "Solver API key is not configured on the server." }, 503, cors);
    try {
      const body = await request.json();
      const question = String(body.question || "").trim();
      const language = String(body.language || "en");
      const imageBase64 = String(body.imageBase64 || "");
      const mimeType = String(body.mimeType || "image/jpeg");
      if (!question && !imageBase64) return json({ error: "Add a question photo or type a question." }, 400, cors);
      if (imageBase64.length > 12_000_000) return json({ error: "Image is too large. Please use an image under 8 MB." }, 413, cors);
      if (imageBase64 && !["image/jpeg", "image/png", "image/webp"].includes(mimeType)) return json({ error: "Use a JPG, PNG, or WEBP image." }, 400, cors);
      const languageName = ({en:"English",hi:"Hindi",mr:"Marathi"})[language] || "English";
      const prompt = `You are a careful mathematics tutor. Read the supplied question (including the image if present) and solve it fully in ${languageName}. If the image is unclear or the question is incomplete, say exactly what cannot be read and ask for a clearer image; do not guess. Explain in this structure: (1) Given information, (2) What is asked, (3) Relevant concept/formula and why it applies, (4) step-by-step substitution and calculations with no skipped algebra, (5) final answer clearly, (6) verification or a useful diagram description when relevant. Preserve units. For geometry, explain the diagram and relationships; for graphs, describe axes and key points. Do not invent a diagram or claim to display one if you cannot.${question ? "\n\nTyped question: " + question : ""}`;
      const parts = [{ text: prompt }];
      if (imageBase64) parts.push({ inline_data: { mime_type: mimeType, data: imageBase64 } });
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(env.GEMINI_API_KEY), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { temperature: 0.2, maxOutputTokens: 8192 } })
      });
      const data = await response.json();
      if (!response.ok) return json({ error: data.error?.message || "The solving service returned an error." }, 502, cors);
      const solution = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("\n").trim();
      if (!solution) return json({ error: "No solution text was returned. Try a clearer photo." }, 502, cors);
      return json({ solution }, 200, cors);
    } catch (e) {
      return json({ error: "Could not process this request. Please try again." }, 500, cors);
    }
  }
};
function json(data, status, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });
}
