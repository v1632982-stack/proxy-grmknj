export default async (request) => {
  const url = new URL(request.url);
  const auth = request.headers.get("authorization") || "";
  const apiKey = auth.startsWith("Bearer ") ? auth.slice(7).trim() : (url.searchParams.get("key") || "");

  if (url.pathname.endsWith("/models")) {
    const r = await fetch(`https://googleapis.com{apiKey}`);
    const data = await r.json();
    if (!r.ok) {
      return new Response(JSON.stringify({ error: { message: data.error?.message || "Key error" } }), {
        status: r.status,
        headers: { "Content-Type": "application/json" }
      });
    }
    const list = (data.models || []).map((m) => ({
      id: m.name.replace("models/", ""),
      object: "model",
      created: 1700000000,
      owned_by: "google"
    }));
    return new Response(JSON.stringify({ object: "list", data: list }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  if (url.pathname.endsWith("/chat/completions")) {
    const body = await request.json();
    const model = (body.model && (body.model.startsWith("gemini") || body.model.startsWith("gemma"))) ? body.model : "gemini-flash-latest";
    const contents = [];
    let systemInstruction = undefined;

    for (const m of body.messages || []) {
      const text = Array.isArray(m.content)
        ? m.content.map((c) => c.text || "").join("\n")
        : String(m.content || "");
      if (m.role === "system") {
        systemInstruction = { parts: [{ text }] };
      } else {
        contents.push({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text }]
        });
      }
    }

    const gBody = { contents };
    if (systemInstruction) gBody.systemInstruction = systemInstruction;

    const r = await fetch(
      `https://googleapis.com{model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gBody)
      }
    );
    const data = await r.json();
    if (!r.ok) {
      return new Response(JSON.stringify({ error: { message: data.error?.message || "Gemini error" } }), {
        status: r.status,
        headers: { "Content-Type": "application/json" }
      });
    }

    const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    const created = Math.floor(Date.now() / 1000);

    if (body.stream) {
      const c1 = { id: "chatcmpl-1", object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta: { role: "assistant", content: reply }, finish_reason: null }] };
      const c2 = { id: "chatcmpl-1", object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] };
      return new Response(`data: ${JSON.stringify(c1)}\n\ndata: ${JSON.stringify(c2)}\n\ndata: [DONE]\n\n`, {
        headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" }
      });
    }

    return new Response(JSON.stringify({
      id: "chatcmpl-1",
      object: "chat.completion",
      created,
      model,
      choices: [{ index: 0, message: { role: "assistant", content: reply }, finish_reason: "stop" }]
    }), { headers: { "Content-Type": "application/json" } });
  }

  return new Response("OK", { status: 200 });
};

export const config = { path: "/*" };
