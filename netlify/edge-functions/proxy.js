export default async (request) => {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/v1beta")) {
    url.hostname = "https://googleapis.com";
    const headers = new Headers(request.headers);
    headers.delete("host");
    return fetch(url.toString(), { method: request.method, headers, body: request.body });
  }
  const auth = request.headers.get("authorization") || "";
  const key = auth.replace(/^Bearer\s+/i, "").trim() || url.searchParams.get("key") || "";
  if (url.pathname.endsWith("/models")) {
    const r = await fetch(`https://googleapis.com{key}`);
    const d = await r.json();
    if (!r.ok) return new Response(JSON.stringify({ error: { message: JSON.stringify(d) } }), { status: r.status, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ object: "list", data: (d.models || []).map((m) => ({ id: m.name.replace("models/", ""), object: "model" })) }), { headers: { "Content-Type": "application/json" } });
  }
  if (url.pathname.endsWith("/chat/completions") || request.method === "POST") {
    const b = await request.json();
    const model = (b.model && b.model.startsWith("gem")) ? b.model : "gemini-flash-latest";
    const contents = (b.messages || []).filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: Array.isArray(m.content) ? m.content.map((c) => c.text || "").join("\n") : String(m.content || "") }] }));
    if (contents.length === 0) contents.push({ role: "user", parts: [{ text: "Hi" }] });
    const sys = (b.messages || []).find((m) => m.role === "system");
    const gBody = sys ? { contents, systemInstruction: { parts: [{ text: String(sys.content || "") }] } } : { contents };
    const r = await fetch(`https://googleapis.com{model}:generateContent?key=${key}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(gBody) });
    const d = await r.json();
    if (!r.ok) return new Response(JSON.stringify({ error: { message: JSON.stringify(d) } }), { status: r.status, headers: { "Content-Type": "application/json" } });
    const text = d.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "OK";
    if (b.stream) {
      const c1 = JSON.stringify({ id: "1", object: "chat.completion.chunk", choices: [{ index: 0, delta: { role: "assistant", content: text } }] });
      const c2 = JSON.stringify({ id: "1", object: "chat.completion.chunk", choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });
      return new Response(`data: ${c1}\n\ndata: ${c2}\n\ndata: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } });
    }
    return new Response(JSON.stringify({ id: "1", object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }] }), { headers: { "Content-Type": "application/json" } });
  }
  return new Response("V4_OK");
};
export const config = { path: "/*" };
