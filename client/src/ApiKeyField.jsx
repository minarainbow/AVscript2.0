import React, { useState } from "react";
import { getApiKey, setApiKey, clearApiKey } from "./openai";

// Lets each user enter their own OpenAI API key for frame descriptions.
export function ApiKeyField() {
  const [hasKey, setHasKey] = useState(() => Boolean(getApiKey()));
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");

  function save(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    setApiKey(draft);
    setDraft("");
    setHasKey(true);
    setStatus("API key saved in this browser.");
  }

  function forget() {
    clearApiKey();
    setHasKey(false);
    setStatus("API key removed from this browser.");
  }

  return (
    <form
      onSubmit={save}
      aria-label="OpenAI API key"
      style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 12, fontSize: 15 }}
    >
      <label htmlFor="openai-key">
        OpenAI API key (for <kbd>i</kbd> inspect):
      </label>
      {hasKey ? (
        <>
          <span>Key saved</span>
          <button type="button" onClick={forget}>Remove key</button>
        </>
      ) : (
        <>
          <input
            id="openai-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-..."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            style={{ flex: 1, minWidth: 180, padding: "4px 8px", fontSize: 15 }}
          />
          <button type="submit">Save key</button>
        </>
      )}
      <span style={{ flexBasis: "100%", fontSize: 13, opacity: 0.75 }}>
        Stored only in this browser and sent only to api.openai.com.
      </span>
      <span role="status" aria-live="polite" style={{ position: "absolute", left: -9999 }}>
        {status}
      </span>
    </form>
  );
}
