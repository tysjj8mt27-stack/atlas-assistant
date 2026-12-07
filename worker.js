const ALLOWED_ORIGIN = "https://tysjj8mt27-stack.github.io";

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");

    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Vary": "Origin"
        }
      });
    }

    if (request.method !== "POST") {
      return json({ error: "Use POST" }, 405, origin);
    }

    if (!env.GROQ_API_KEY) {
      return json({ error: "AI key is not configured" }, 500, origin);
    }

    try {
      const body = await request.json();
      const messages = body.messages;

      if (!Array.isArray(messages) || messages.length === 0) {
        return json({ error: "Messages are required" }, 400, origin);
      }

      const safeMessages = messages.slice(-20).map(m => {
        if (!["user", "assistant"].includes(m.role) ||
            typeof m.content !== "string") {
          throw new Error("Invalid message");
        }

        return {
          role: m.role,
          content: m.content.slice(0, 4000)
        };
      });

      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.GROQ_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "openai/gpt-oss-20b",
            messages: [
              {
                role: "system",
                content: "You are Atlas, a friendly, helpful personal AI assistant. Be warm, clear and honest. Never pretend to remember information that was not provided."
              },
              ...safeMessages
            ]
          })
        }
      );

      if (!response.ok) {
        return json({ error: "The AI service returned an error." }, 502, origin);
      }

      const result = await response.json();
      const reply = result.choices?.[0]?.message?.content;

      if (!reply) {
        return json({ error: "No reply received." }, 502, origin);
      }

      return json({ reply }, 200, origin);

    } catch (error) {
      return json({ error: "Unable to process your message." }, 400, origin);
    }
  }
};
