"use strict";
/* ai.js: the optional AI helper. Nothing in the app needs it. Until one is connected there is no AI object at all, and
   the rest of the app shows no AI buttons.

   Everything that differs between companies lives in COMPANIES. The app itself only uses what useAi() gives back:
     {name, company, photos, web, json(prompt, {images, webSearch, signal})}
   photos is how many it reads at once. json() asks, and gives back the JSON it answered with.

   There are three ways to connect, and the rest of the app can't tell them apart:
     the ChatGPT or Claude app on this phone    free, with your own account: you carry the answer back (askApp() in app.js)
     a login at OpenRouter                      answers land straight in the form, paid from credit there
     your own key from OpenAI or Anthropic      the same, paid to that company

   A key is kept on this phone (in the "ai" record, see store.js), goes only to the company it belongs to, and is never
   part of a backup. Every failure is thrown as {code}, and app.js turns the code into words. */

/* Which model to use: the newest one whose name fits the first pattern that has any. So the app keeps up as new models
   come out, without a change here. Each is that company's low-cost model that can read photos: well under a cent each. */
const COMPANIES = {
  openai: {
    name: "ChatGPT", company: "OpenAI", keys: "https://platform.openai.com/api-keys", isKey: /^sk-(?!ant-|or-)/,
    models: [/^gpt-[\d.]+-terra$/, /^gpt-[\d.]+-mini$/, /^gpt-[\d.]+(-sol)?$/], usually: "gpt-6.1-terra",
    list: async (key, signal) => (await send("https://api.openai.com/v1/models", { signal, headers: { authorization: `Bearer ${key}` } })).data.map((m) => m.id),
    async ask(key, model, { prompt, images, webSearch, signal }) {
      const reply = await send("https://api.openai.com/v1/responses", { signal, headers: { authorization: `Bearer ${key}` }, body: {
        model, store: false, ...(webSearch ? { tools: [{ type: "web_search" }] } : {}),
        input: [{ role: "user", content: [...images.map((url) => ({ type: "input_image", image_url: url })), { type: "input_text", text: prompt }] }],
      } });
      return (reply.output || []).flatMap((o) => (o.type === "message" ? o.content : [])).map((c) => c.text || "").join("");
    },
  },
  anthropic: {
    name: "Claude", company: "Anthropic", keys: "https://platform.claude.com/settings/keys", isKey: /^sk-ant-/,
    models: [/^claude-haiku-/, /^claude-sonnet-/], usually: "claude-haiku-5-5",
    // the last header is how Anthropic allows a key to be used straight from a page, instead of from a server
    headers: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }),
    async list(key, signal) { return (await send("https://api.anthropic.com/v1/models?limit=100", { signal, headers: this.headers(key) })).data.map((m) => m.id); },
    async ask(key, model, { prompt, images, webSearch, signal }) {
      const messages = [{ role: "user", content: [...images.map((url) => ({ type: "image", source: { type: "base64", media_type: /^data:([^;]+)/.exec(url)[1], data: url.split(",")[1] } })), { type: "text", text: prompt }] }];
      for (let turn = 0; ; turn++) {
        const reply = await send("https://api.anthropic.com/v1/messages", { signal, headers: this.headers(key), body: {
          model, max_tokens: 8000, messages, ...(webSearch ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }] } : {}),
        } });
        if (reply.stop_reason === "refusal") throw { code: "refused" };
        if (reply.stop_reason !== "pause_turn" || turn > 3) return reply.content.map((c) => c.text || "").join("");
        messages.push({ role: "assistant", content: reply.content }); // a long web search takes a break: send it back to carry on
      }
    },
  },
  // One login that can run either AI. It has its own prepaid credit, separate from a ChatGPT or Claude subscription.
  openrouter: {
    name: "AI", company: "OpenRouter", keys: "https://openrouter.ai/settings/keys", isKey: /^sk-or-/,
    models: { ChatGPT: [/^openai\/gpt-[\d.]+-terra$/, /^openai\/gpt-[\d.]+-mini$/], Claude: [/^anthropic\/claude-haiku-[\d.]+$/, /^anthropic\/claude-sonnet-[\d.]+$/] },
    usually: { ChatGPT: "openai/gpt-6.1-terra", Claude: "anthropic/claude-haiku-5.5" },
    headers: (key) => ({ authorization: `Bearer ${key}`, "x-title": "My food log" }),
    async list(key, signal) {
      await send("https://openrouter.ai/api/v1/key", { signal, headers: this.headers(key) }); // the list below is public, so check the key first
      return (await send("https://openrouter.ai/api/v1/models", { signal, headers: this.headers(key) })).data.map((m) => m.id);
    },
    async ask(key, model, { prompt, images, webSearch, signal }) {
      const reply = await send("https://openrouter.ai/api/v1/chat/completions", { signal, headers: this.headers(key), body: {
        model, ...(webSearch ? { plugins: [{ id: "web", max_results: 5 }] } : {}),
        messages: [{ role: "user", content: [{ type: "text", text: prompt }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))] }],
      } });
      return reply.choices?.[0]?.message?.content || "";
    },
  },
};

// One request to a company. A problem is thrown as {code} with a short, fixed list of codes.
async function send(url, { headers = {}, body, signal }) {
  let reply;
  try {
    reply = await fetch(url, { method: body ? "POST" : "GET", headers: { ...headers, ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body), signal });
  } catch (e) { throw { code: e?.name === "AbortError" ? "cancelled" : "offline" }; }
  const data = await reply.json().catch(() => null);
  if (reply.ok && data) return data;
  const { status } = reply, said = JSON.stringify(data?.error ?? "");
  throw { status, said, code: status === 402 || /insufficient_quota|credit balance|insufficient credits|billing/i.test(said) ? "no_credit" : status === 401 || status === 403 ? "bad_key"
    : status === 429 ? "rate_limited" : status === 413 || (status === 400 && /image/i.test(said)) ? "image_rejected" : status >= 500 ? "busy" : "failed" };
}

// ["gpt-6-terra", "gpt-6.1-terra", "gpt-6.2-sol"] with [/terra/, /sol/] -> "gpt-6.1-terra"
function newest(ids, patterns) {
  for (const p of patterns) {
    const fits = ids.filter((id) => p.test(id)).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    if (fits.length) return fits[0];
  }
  return "";
}

// The JSON inside an answer, which may have words or a code block around it
function jsonIn(text) {
  const block = /```\w*\s*([\s\S]*?)```/.exec(text)?.[1] ?? text, from = block.search(/[[{]/), to = Math.max(block.lastIndexOf("}"), block.lastIndexOf("]"));
  try { return JSON.parse(block.slice(from, to + 1)); } catch { throw { code: "invalid_json", text }; }
}
const asDataUrl = (blob) => new Promise((done, failed) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => failed({ code: "image_rejected" }); r.readAsDataURL(blob); });

const companyOf = (key) => Object.keys(COMPANIES).find((kind) => COMPANIES[kind].isKey.test(key)) || "";

/* Checks a key by asking for the list of models, which is free, and picks the model. Gives back what to save:
   {kind, key, model, which}. which is "ChatGPT" or "Claude", and only matters for a login that can run both. */
async function connectAi(key, which, signal) {
  const kind = companyOf(key), c = COMPANIES[kind];
  if (!c) throw { code: "bad_key" };
  const both = kind === "openrouter", models = both ? c.models[which] : c.models;
  // a key limited to asking questions may not list the models: it still works, with the usual one
  const ids = await c.list(key, signal).catch((e) => { if (e.status === 403 && /scope|permission/i.test(e.said)) return []; throw e; });
  return { kind, key, which: both ? which : c.name, model: newest(ids, models) || (both ? c.usually[which] : c.usually) };
}

// Turns a saved connection into the AI the app uses, or null when there is none.
// askApp(name, prompt, options) is how to ask through the AI's own app on this phone.
function useAi({ kind, key, model, which } = {}, askApp) {
  if (kind === "app") return { kind, name: which, company: which, photos: 1, web: true, json: (prompt, options) => askApp(which, prompt, options) };
  const c = COMPANIES[kind];
  if (!c || !key) return null;
  return {
    kind, name: which || c.name, company: c.company, photos: 5, web: true,
    async json(prompt, { images = [], webSearch = false, signal } = {}) {
      const question = { prompt, signal, webSearch, images: await Promise.all(images.map(asDataUrl)) };
      try { return jsonIn(await c.ask(key, model, question)); } catch (e) {
        if (e?.code !== "failed" || !webSearch) throw e;
        return jsonIn(await c.ask(key, model, { ...question, webSearch: false })); // web search may be switched off for this key
      }
    },
  };
}

/* ---------- One-tap login (OpenRouter) ----------
   The page sends you to openrouter.ai to log in and approve. That site sends you back with a one-time code, which is
   swapped for a key. The secret made here never leaves the phone until the swap, so the code is useless to anyone else.
   This is OAuth with PKCE: openrouter.ai/docs/guides/overview/auth/oauth */
const LOGIN = "my-food-log-login";
async function startLogin(which) {
  const text = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const secret = text(crypto.getRandomValues(new Uint8Array(32))), state = text(crypto.getRandomValues(new Uint8Array(16)));
  const proof = text(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))));
  localStorage.setItem(LOGIN, JSON.stringify({ secret, state, which }));
  location.assign("https://openrouter.ai/auth?" + new URLSearchParams({ callback_url: location.origin + location.pathname, code_challenge: proof, code_challenge_method: "S256", state, key_label: "My food log" }));
}
// Back from the login page: gives back the connection to save, or null when this isn't the end of a login
async function finishLogin() {
  const back = new URLSearchParams(location.search), started = JSON.parse(localStorage.getItem(LOGIN) || "null");
  if (!started || !(back.get("code") || back.get("error"))) return null;
  localStorage.removeItem(LOGIN);
  history.replaceState(null, "", location.pathname); // so a reload doesn't try the used-up code again
  if (!back.get("code") || back.get("state") !== started.state) throw { code: "login_failed" };
  const { key } = await send("https://openrouter.ai/api/v1/auth/keys", { body: { code: back.get("code"), code_verifier: started.secret, code_challenge_method: "S256" } });
  return connectAi(key, started.which);
}
