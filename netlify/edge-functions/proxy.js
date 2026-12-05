export default async (request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "*"
      }
    });
  }

  const url = new URL(request.url);
  const auth = request.headers.get("authorization") || "";
  const apiKey = auth.replace(/^Bearer\s+/i, "").trim() || url.searchParams.get("key") || "";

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
    const model = (body.model && (body.model.startsWith("gemini") || body.model.startsWith("gemma")))
      ? body.model
      : "gemini-flash-latest";
    const contents = [];
    let systemInstruction = undefined;

    for (const m of body.messages || []) {
      const text = Array.isArray(m.content)
        ? m.content.map((c) => c.text || "").join("\n")
        : String(m.content || "");
      if (m.role === "system") {
        systemInstruction = { parts: [{ text }] };
      } else if (m.role === "tool") {
        contents.push({
          role: "user",
          parts: [{ text: `Tool result: ${text}` }]
        });
      } else if (m.tool_calls && m.tool_calls.length > 0) {
        const tc = m.tool_calls[0];
        contents.push({
          role: "model",
          parts: [{ functionCall: { name: tc.function.name, args: JSON.parse(tc.function.arguments || "{}") } }]
        });
      } else {
        contents.push({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text }]
        });
      }
    }

    const gBody = { contents };
    if (systemInstruction) gBody.systemInstruction = systemInstruction;
    if (body.tools && body.tools.length > 0) {
      gBody.tools = [{
        functionDeclarations: body.tools.map((t) => ({
          name: t.function.name,
          description: t.function.description || "",
          parameters: t.function.parameters || { type: "OBJECT", properties: {} }
        }))
      }];
    }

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

    const parts = data.candidates?.[0]?.content?.parts || [];
    const fnPart = parts.find((p) => p.functionCall);
    const reply = parts.map((p) => p.text || "").join("");
    const created = Math.floor(Date.now() / 1000);

    const message = fnPart
      ? {
          role: "assistant",
          content: null,
          tool_calls: [{
            id: "call_1",
            type: "function",
            function: {
              name: fnPart.functionCall.name,
              arguments: JSON.stringify(fnPart.functionCall.args || {})
            }
          }]
        }
      : { role: "assistant", content: reply };

    if (body.stream) {
      const delta = fnPart
        ? { role: "assistant", tool_calls: message.tool_calls }
        : { role: "assistant", content: reply };
      const c1 = { id: "chatcmpl-1", object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta, finish_reason: null }] };
      const c2 = { id: "chatcmpl-1", object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta: {}, finish_reason: fnPart ? "tool_calls" : "stop" }] };
      return new Response(`data: ${JSON.stringify(c1)}\n\ndata: ${JSON.stringify(c2)}\n\ndata: [DONE]\n\n`, {
        headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" }
      });
    }

    return new Response(JSON.stringify({
      id: "chatcmpl-1",
      object: "chat.completion",
      created,
      model,
      choices: [{ index: 0, message, finish_reason: fnPart ? "tool_calls" : "stop" }]
    }), { headers: { "Content-Type": "application/json" } });
  }

  return new Response("OK", { status: 200 });
};

export const config = { path: "/*" };
