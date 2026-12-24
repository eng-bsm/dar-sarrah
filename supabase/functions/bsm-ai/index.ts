// Supabase Edge Function: bsm-ai
// Deploy with: supabase functions deploy bsm-ai --no-verify-jwt
// Set secret:  supabase secrets set GEMINI_API_KEY=your_key_here

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ ok: false, error: "لم يتم ضبط GEMINI_API_KEY في Supabase Secrets" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const mode = String(body.mode || "memberChat");
    const prompt = String(body.prompt || "").trim();
    const context = body.context || {};
    const today = new Date().toISOString().slice(0, 10);

    let instruction = "";

    if (mode === "parseQatta") {
      const membersList = Array.isArray(context.members) ? context.members : [];
      instruction = [
        "أنت BSM Ai، المساعد الذكي لمنصة دار سَرَّة العائلية. حلل طلب المستخدم واستخرج بيانات القطة وأعد النتيجة بصيغة JSON فقط بدون أي نص خارجي أو markdown.",
        `قائمة الأعضاء المسجلين: [${membersList.join(", ")}].`,
        'الصيغة المطلوبة: {"title":"اسم القطة","type":"مجدولة أو غير مجدولة","amountMode":"total أو perPerson","amount":100,"participants":["الأسماء"],"message":"رسالة واتساب ودودة قصيرة لإعلان القطة"}',
        "طلب المستخدم: " + prompt,
      ].join("\n");
    } else if (mode === "quizGen") {
      const topic = String(body.topic || "متنوع ديني وثقافي سعودي");
      const count = Math.min(10, Math.max(3, Number(body.count || 5)));
      instruction = [
        `أنت BSM Ai صانع أسئلة مسابقة «تحدي الدار» العائلية. أنشئ ${count} أسئلة ممتعة وواضحة بالعربية حول: ${topic}.`,
        'أعد النتيجة بصيغة JSON فقط بدون markdown: {"questions":[{"q":"السؤال","options":["خيار 1","خيار 2","خيار 3","خيار 4"],"answerIndex":0}]}',
      ].join("\n");
    } else {
      instruction = [
        `أنت BSM Ai، المساعد الذكي لمنصة «دار سَرَّة» العائلية. تاريخ اليوم: ${today}.`,
        "ميزات وألعاب المنصة التي تشرحها وتساعد فيها: القطات العامة والخاصة، طلبات الوالدة، الذكريات والمناسبات، الجمعات والضيافة، التصويت السريع، وصالة الألعاب (تحدي الدار المباشر، برا السالفة، إنسان حيوان نبات، تحدي الكلمة اليومي 5 حروف، و2048).",
        "القواعد:",
        "1. أجب بلهجة عربية سعودية راقية وودودة ومختصرة بدون علامات ** أو #.",
        "2. إذا سأل المستخدم عن شرح أي لعبة أو ميزة بالمنصة اشرحها ببساطة ووضوح.",
        "3. احسب المبالغ والفترات بدقة من البيانات المرفقة واذكر أسماء القطات الحقيقية.",
        "4. احترم خصوصية الأعضاء: العضو العادي يرى بياناته فقط ولا يرى مدفوعات غيره في القطات الخاصة.",
        '5. فقط للأسئلة البعيدة تماماً عن المنصة وألعابها وشؤونها، رد بخفة: "هذا الموضوع خارج اختصاص المنصة، ناقش فيه أبو ود".',
        "البيانات المتاحة: " + JSON.stringify(context),
        "سؤال المستخدم: " + prompt,
      ].join("\n");
    }

    let textOut = "";
    let lastError = "";

    for (const model of MODELS) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: instruction }] }] }),
      });
      const data = await res.json();
      if (!data.error) {
        const parts = data?.candidates?.[0]?.content?.parts || [];
        textOut = parts.map((p: { text?: string }) => p.text || "").join("\n").trim();
        break;
      }
      lastError = data.error.message || "Gemini API error";
    }

    if (!textOut) {
      return new Response(
        JSON.stringify({ ok: false, error: lastError || "تعذر الحصول على رد من BSM Ai" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (mode === "parseQatta" || mode === "quizGen") {
      const cleaned = textOut.replace(/```json/gi, "").replace(/```/g, "").trim();
      const first = cleaned.indexOf("{");
      const last = cleaned.lastIndexOf("}");
      const parsed = JSON.parse(first > -1 && last > first ? cleaned.slice(first, last + 1) : cleaned);
      return new Response(
        JSON.stringify(
          mode === "parseQatta"
            ? { ok: true, parsedQatta: parsed, reply: parsed.message || "" }
            : { ok: true, quiz: parsed }
        ),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ ok: true, reply: textOut.replace(/\*\*/g, "") }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: String(err) }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
