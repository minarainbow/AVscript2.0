// Bring-your-own-key: each user types their own OpenAI API key into the app.
// The key is kept only in this browser's localStorage and is sent only to
// api.openai.com. There is no server, and no key ships with this repository.

const STORAGE_KEY = "avscript.openaiApiKey";

export function getApiKey() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setApiKey(key) {
  localStorage.setItem(STORAGE_KEY, key.trim());
}

export function clearApiKey() {
  localStorage.removeItem(STORAGE_KEY);
}

// Ask a vision model to describe one video frame.
export async function describeFrame(imageUrl) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return "No OpenAI API key set. Add your key in the API key field to use inspect.";
  }
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Describe this frame in 3 or fewer sentences." },
              { type: "image_url", image_url: { url: imageUrl } },
            ],
          },
        ],
      }),
    });
    if (response.status === 401) {
      return "OpenAI rejected your API key. Check the key in the API key field.";
    }
    if (!response.ok) throw new Error(`OpenAI error ${response.status}`);
    const data = await response.json();
    return data.choices?.[0]?.message?.content || "No description found.";
  } catch (e) {
    // OpenAI omits CORS headers on auth errors, so an invalid key shows up
    // in the browser as a network failure rather than a 401.
    if (e instanceof TypeError) {
      return "Could not reach OpenAI. Check your internet connection and that your API key is valid.";
    }
    return "Failed to retrieve description.";
  }
}
