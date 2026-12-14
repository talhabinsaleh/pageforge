// Writes with the customer's own Google Gemini key. The key is kept in this browser only (localStorage)
// and sent straight to Google; AutoRank's server never sees it.
const KEY = "autorank.gemini";
const API = "https://generativelanguage.googleapis.com/v1beta";

export const getKey = () => (typeof window === "undefined" ? "" : localStorage.getItem(KEY) || "");
export const setKey = (k: string) => (k ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY));

type Model = { name: string; supportedGenerationMethods?: string[] };
let chosen: string | null = null;

/** Picks the newest stable "flash" model the key can use (works as Google releases new versions). */
export async function pickModel(key: string): Promise<string> {
  if (chosen) return chosen;
  const res = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": key } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? "That Gemini key doesn't work. Check it in Settings." : data?.error?.message || "Couldn't reach Gemini.");
  const models: Model[] = data.models || [];
  const ok = models.filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /gemini-[\d.]+-flash$/.test(m.name.replace("models/", "")));
  const version = (m: Model) => parseFloat(m.name.match(/gemini-([\d.]+)/)?.[1] || "0");
  ok.sort((a, b) => version(b) - version(a));
  chosen = (ok[0] || models.find((m) => m.name.includes("flash") && m.supportedGenerationMethods?.includes("generateContent")))?.name || "models/gemini-2.5-flash";
  return chosen;
}

export async function testKey(key: string): Promise<string> {
  chosen = null;
  return (await pickModel(key)).replace("models/", "");
}

export async function generate(prompt: string): Promise<string> {
  const key = getKey();
  if (!key) throw new Error("Add your free Gemini key in Settings first.");
  const model = await pickModel(key);
  const res = await fetch(`${API}/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.7, maxOutputTokens: 16000 },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) throw new Error("Gemini's free limit is reached for now. Wait a minute and try again.");
  if (!res.ok) throw new Error(data?.error?.message || `Gemini error ${res.status}`);
  const text = (data.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
  if (!text) throw new Error("Gemini returned nothing. Please try again.");
  return text;
}
