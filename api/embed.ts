import type { VercelRequest, VercelResponse } from '@vercel/node';

const HF_URL = "https://api-inference.huggingface.co/pipeline/feature-extraction/sentence-transformers/all-MiniLM-L6-v2";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { text } = req.body ?? {};
  if (!text) return res.status(400).json({ error: "text is required" });

  const HF_TOKEN = process.env.HF_TOKEN;
  if (!HF_TOKEN) return res.status(500).json({ error: "Server misconfigured" });

  try {
    const resp = await fetch(HF_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${HF_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ inputs: text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return res.status(502).json({ error: "Embedding service unavailable" });

    const data = await resp.json();
    const embedding: number[] = Array.isArray(data[0]) ? data[0] : data;
    return res.status(200).json({ embedding });
  } catch (e: any) {
    if (e?.name === "TimeoutError") return res.status(504).json({ error: "Embedding service timeout" });
    return res.status(502).json({ error: "Embedding service unavailable" });
  }
}
