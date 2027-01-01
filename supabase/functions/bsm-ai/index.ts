// Supabase Edge Function: bsm-ai (v67 — Powered by Gemini 3.5 Flash-Lite)
// Deploy in Supabase Dashboard: Edge Functions -> Create function named "bsm-ai" (Verify JWT: OFF)
// Add Secret in Edge Functions -> Secrets:
//   GEMINI_API_KEY = <your paid Google AI Studio key>
// Optional Secret:
//   GEMINI_MODEL   = gemini-3.5-flash-lite

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALLOWED_AUDIO_HOSTS = [
  "ttrqnhtwciumkzfpcvan.supabase.co",
];

function getModelChain(): string[] {
  const override = (Deno.env.get("GEMINI_MODEL") || "").trim();
  const base = ["gemini-3.5-flash-lite", "gemini-helium", "gemini-3.8-flash"];
  return override ? [override, ...base.filter((m) => m !== override)] : base;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function guessAudioMime(url: string, contentType: string | null): string {
  const ct = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (ct && ct.startsWith("audio/")) return ct;
  const lower = url.toLowerCase();
  if (lower.includes(".m4a") || lower.includes(".mp4")) return "audio/mp4";
  if (lower.includes(".mp3")) return "audio/mpeg";
  if (lower.includes(".ogg")) return "audio/ogg";
  if (lower.includes(".wav")) return "audio/wav";
  return "audio/webm";
}

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

async function callGemini({
  apiKey,
  parts,
  temperature = 0.6,
  maxOutputTokens = 1400,
  expectJson = false,
  modelsOverride,
}: {
  apiKey: string;
  parts: Array<Record<string, unknown>>;
  temperature?: number;
  maxOutputTokens?: number;
  expectJson?: boolean;
  modelsOverride?: string[];
}) {
  const models = Array.isArray(modelsOverride) && modelsOverride.length ? modelsOverride : getModelChain();
  let lastError = "";
  const t0 = Date.now();

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const generationConfig: Record<string, unknown> = {
      temperature,
      maxOutputTokens,
    };
    if (expectJson) {
      generationConfig.responseMimeType = "application/json";
    }

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig,
        }),
      });
      const data = await res.json();
      if (res.ok && !data.error) {
        const respParts = data?.candidates?.[0]?.content?.parts || [];
        const text = respParts
          .filter((p: { thought?: boolean; text?: string }) => !p.thought && typeof p.text === "string")
          .map((p: { text?: string }) => p.text || "")
          .join("\n")
          .trim();
        if (text) {
          return { ok: true, text, model, latencyMs: Date.now() - t0 };
        }
        lastError = "Empty response from " + model;
      } else {
        lastError = data?.error?.message || `HTTP ${res.status} on ${model}`;
      }
    } catch (err) {
      lastError = String(err);
    }
  }

  return { ok: false, text: "", model: "", latencyMs: Date.now() - t0, error: lastError };
}

function extractJsonBlock(raw: string) {
  const cleaned = String(raw || "").replace(/```json/gi, "").replace(/```/g, "").trim();
  const sObj = cleaned.indexOf("{");
  const eObj = cleaned.lastIndexOf("}");
  if (sObj > -1 && eObj > sObj) {
    return JSON.parse(cleaned.slice(sObj, eObj + 1));
  }
  return JSON.parse(cleaned);
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const apiKey = (Deno.env.get("GEMINI_API_KEY") || "").trim();
    if (!apiKey) {
      return jsonResponse({
        ok: false,
        needsKey: true,
        error: "لم يتم ضبط GEMINI_API_KEY في Supabase Edge Function Secrets بعد.",
      });
    }

    const body = await req.json();
    const mode = String(body.mode || "smartChat");
    const prompt = String(body.prompt || "").trim();
    const context = body.context || {};

    // 1) Health check / Ping
    if (mode === "ping") {
      const r = await callGemini({
        apiKey,
        parts: [{ text: 'أجب بكلمة واحدة فقط: "جاهز"' }],
        temperature: 0,
        maxOutputTokens: 20,
      });
      return jsonResponse({
        ok: r.ok,
        model: r.model,
        latencyMs: r.latencyMs,
        reply: r.text,
        error: r.error || "",
      });
    }

    // 2) Audio Transcription (Mom's voice notes & News audio -> Saudi Arabic text)
    if (mode === "transcribeAudio") {
      const audioUrl = String(body.audioUrl || "").trim();
      if (!audioUrl) return jsonResponse({ ok: false, error: "رابط المقطع الصوتي مفقود" });

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(audioUrl);
      } catch {
        return jsonResponse({ ok: false, error: "رابط صوتي غير صالح" });
      }
      if (!ALLOWED_AUDIO_HOSTS.includes(parsedUrl.hostname)) {
        return jsonResponse({ ok: false, error: "مسموح بتفريغ صوتيات منصة دار سَرَّة فقط" });
      }

      const audioRes = await fetch(audioUrl);
      if (!audioRes.ok) {
        return jsonResponse({ ok: false, error: `تعذر تحميل المقطع الصوتي (HTTP ${audioRes.status})` });
      }
      const arrBuf = await audioRes.arrayBuffer();
      if (arrBuf.byteLength > 12 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: "حجم المقطع الصوتي أكبر من 12 ميقابايت" });
      }
      const bytes = new Uint8Array(arrBuf);
      const b64 = uint8ToBase64(bytes);
      const mimeType = guessAudioMime(audioUrl, audioRes.headers.get("content-type"));

      const contextHint = String(body.contextHint || "").trim();
      const r = await callGemini({
        apiKey,
        modelsOverride: ["gemini-helium", "gemini-3.8-flash", "gemini-3.5-flash-lite"],
        parts: [
          {
            inline_data: {
              mime_type: mimeType,
              data: b64,
            },
          },
          {
            text: [
              "أنت خبير دقيق جداً في تفريغ المقاطع الصوتية باللهجة السعودية (النجدية والجنوبية والحجازية) وكبار السن.",
              "استمع للمقطع الصوتي بتركيز شديد جداً وفرّغه حرفياً إلى نص عربي واضح ومطابق تماماً لما قيل.",
              contextHint ? `سياق المنشور: «${contextHint}»` : "",
              "أسماء وتعبيرات مألوفة في هذه العائلة السعودية: دار سَرَّة، سَرَّة، عبدالرحمن، جود، بسام، يمسي عليكم، يصبح عليكم، يسلم عليكم، بالشتاء هذا، بالبرد، الله يحفظكم.",
              "القواعد الصارمة:",
              "- اكتب النص في سطر واحد متصل وطبيعي بدون تقسيمات سطر غريبة وبدون مقدمات أو markdown.",
              "- انتبه جيداً لمخارج الحروف في اللهجة السعودية (مثل: «يمسي عليكم» لا «مسي»، و«بالشتاء هذا» لا «بالصحة هذا»).",
              "- لا تؤلف كلمات غير مسموعة، وانقل الدعاء والسلام بدفء وأمانة كما قيل.",
            ].filter(Boolean).join("\n"),
          },
        ],
        temperature: 0.1,
        maxOutputTokens: 700,
      });

      if (!r.ok) return jsonResponse({ ok: false, error: r.error || "تعذر تفريغ الصوت" });
      return jsonResponse({
        ok: true,
        transcript: r.text.replace(/\*\*/g, "").replace(/\s*\n+\s*/g, " ").trim(),
        model: r.model,
        latencyMs: r.latencyMs,
      });
    }

    // 3) Generate Custom Connections (روابط الدار 4x4) Puzzles for Admin
    if (mode === "generateConnections") {
      const count = Math.min(6, Math.max(1, Number(body.count || 3)));
      const theme = String(body.topic || "ثقافة سعودية وتراث وعادات الأسرة والقهوة والشتاء والمدن والقرآن").trim();
      const connPrompt = [
        `أنت مصمم ألغاز عربية ذكي للعبة «روابط الدار» (مشابهة للعبة NYT Connections).`,
        `أنشئ ${count} ألغاز كاملة وجديدة وممتعة باللغة العربية حول: «${theme}».`,
        "شروط صارمة جداً لكل لغز:",
        "- كل لغز يتكون من 4 مجموعات بالضبط بالألوان: green (سهل), yellow (متوسط), blue (محمس), purple (ذكي).",
        "- كل مجموعة تحتوي على 4 كلمات عربية قصيرة (كلمة أو كلمتين كحد أقصى).",
        "- جميع الـ 16 كلمة داخل اللغز الواحد يجب أن تكون مختلفة تماماً بدون أي تكرار!",
        "- العلاقة بين كلمات كل مجموعة واضحة وممتعة وتناسب العائلة السعودية.",
        "- أعد JSON صالح فقط بهذه الصيغة الدقيقة:",
        '{"puzzles":[{"groups":[{"title":"عنوان المجموعة","color":"green","words":["ك1","ك2","ك3","ك4"]},{"title":"...","color":"yellow","words":["...","...","...","..."]},{"title":"...","color":"blue","words":["...","...","...","..."]},{"title":"...","color":"purple","words":["...","...","...","..."]}]}]}',
      ].join("\n");

      const r = await callGemini({
        apiKey,
        parts: [{ text: connPrompt }],
        temperature: 0.85,
        maxOutputTokens: 2600,
        expectJson: true,
      });
      if (!r.ok) return jsonResponse({ ok: false, error: r.error || "تعذر توليد الألغاز" });

      const parsed = extractJsonBlock(r.text);
      const rawPuzzles = Array.isArray(parsed?.puzzles) ? parsed.puzzles : [];
      const colors = ["green", "yellow", "blue", "purple"];
      const validPuzzles = rawPuzzles
        .map((p: { groups?: Array<{ title?: string; color?: string; words?: string[] }> }, idx: number) => {
          const groups = Array.isArray(p?.groups) ? p.groups.slice(0, 4) : [];
          if (groups.length !== 4) return null;
          const allWords = new Set<string>();
          const cleanGroups = groups.map((g, gi) => {
            const words = Array.isArray(g?.words) ? g.words.slice(0, 4).map((w) => String(w || "").trim()).filter(Boolean) : [];
            words.forEach((w) => allWords.add(w));
            return {
              title: String(g?.title || `مجموعة ${gi + 1}`).trim(),
              color: colors[gi],
              words,
            };
          });
          if (cleanGroups.some((g) => g.words.length !== 4) || allWords.size !== 16) return null;
          return {
            id: `ai_${Date.now()}_${idx}`,
            groups: cleanGroups,
          };
        })
        .filter(Boolean);

      if (!validPuzzles.length) {
        return jsonResponse({ ok: false, error: "لم ينتج لغز صالح من 16 كلمة فريدة — حاول مرة أخرى" });
      }
      return jsonResponse({ ok: true, puzzles: validPuzzles, model: r.model, latencyMs: r.latencyMs });
    }

    // 4) Parse Qatta JSON
    if (mode === "parseQatta") {
      const membersList = Array.isArray(context.members) ? context.members : [];
      const qPrompt = [
        "أنت BSM Ai، المساعد الذكي لمنصة دار سَرَّة العائلية. حلل طلب المستخدم واستخرج بيانات القطة وأعد JSON صالح فقط.",
        `قائمة الأعضاء المسجلين: [${membersList.join(", ")}].`,
        'الصيغة المطلوبة: {"title":"اسم القطة","type":"مجدولة أو غير مجدولة","amountMode":"total أو perPerson","amount":100,"participants":["الأسماء"],"message":"رسالة واتساب ودودة قصيرة لإعلان القطة"}',
        "طلب المستخدم: " + prompt,
      ].join("\n");
      const r = await callGemini({ apiKey, parts: [{ text: qPrompt }], temperature: 0.3, maxOutputTokens: 800, expectJson: true });
      if (!r.ok) return jsonResponse({ ok: false, error: r.error });
      const parsed = extractJsonBlock(r.text);
      return jsonResponse({ ok: true, parsedQatta: parsed, reply: parsed?.message || "", model: r.model });
    }

    // 5) Quiz Generator (تحدي الدار)
    if (mode === "quizGen") {
      const count = Math.min(20, Math.max(3, Number(body.count || 5)));
      const topic = String(body.topic || "ثقافة عامة وأسئلة عائلية سعودية ودينية ممتعة").trim();
      const qPrompt = prompt || [
        `أنشئ ${count} سؤالاً باللغة العربية الفصحى المبسطة لمسابقة عائلية ممتعة حول موضوع: «${topic}».`,
        "الشروط الصارمة:",
        "- كل سؤال له 4 خيارات قصيرة وواضحة، وإجابة واحدة صحيحة فقط.",
        "- نوّع مستوى الصعوبة (سهل ومتوسط وحماسي) وتجنب تكرار الأسئلة.",
        '- أعد JSON صالح فقط بهذه الصيغة الدقيقة: {"questions":[{"q":"نص السؤال؟","options":["خيار 1","خيار 2","خيار 3","خيار 4"],"answerIndex":0}]}',
      ].join("\n");

      const r = await callGemini({ apiKey, parts: [{ text: qPrompt }], temperature: 0.8, maxOutputTokens: 2800, expectJson: true });
      if (!r.ok) return jsonResponse({ ok: false, error: r.error });
      const parsed = extractJsonBlock(r.text);
      return jsonResponse({ ok: true, quiz: parsed, reply: r.text, model: r.model, latencyMs: r.latencyMs });
    }

    // 6) Grade Insan (إنسان حيوان نبات)
    if (mode === "gradeInsan") {
      const r = await callGemini({ apiKey, parts: [{ text: prompt }], temperature: 0.1, maxOutputTokens: 1600, expectJson: true });
      if (!r.ok) return jsonResponse({ ok: false, error: r.error });
      return jsonResponse({ ok: true, reply: r.text, model: r.model, latencyMs: r.latencyMs });
    }

    // 7) Smart Chat / Member Chat (BSM Ai)
    const finalPrompt = prompt || "مرحباً BSM Ai";
    const r = await callGemini({
      apiKey,
      parts: [{ text: finalPrompt }],
      temperature: 0.55,
      maxOutputTokens: 900,
    });
    if (!r.ok) return jsonResponse({ ok: false, error: r.error || "تعذر الحصول على رد من BSM Ai" });

    return jsonResponse({
      ok: true,
      reply: r.text.replace(/\*\*/g, "").replace(/^#+\s*/gm, "").trim(),
      model: r.model,
      latencyMs: r.latencyMs,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
});
