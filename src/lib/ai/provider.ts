import { z } from "zod";

const generatedQuestionSchema = z.object({
  question_text: z.string().min(10),
  question_type: z.enum(["multiple_choice", "true_false", "fill_in_gap", "short_answer", "theory", "calculation"]),
  options: z.array(z.string()).nullable().optional(),
  correct_answer: z.string().min(1),
  explanation: z.string().min(10),
  difficulty: z.enum(["easy", "medium", "hard"]),
  marks: z.number().int().positive(),
  topic: z.string().min(1),
  source_reference: z.string().min(1),
});

export const documentAnalysisSchema = z.object({
  extracted_topics: z.array(z.string()),
  important_concepts: z.array(z.string()),
  key_formulas: z.array(z.string()),
  analysis_summary: z.string(),
});

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

export class AIProviderError extends Error {}

async function gemini(prompt: string) {
  const key = process.env.AI_API_KEY;
  if (!key) throw new AIProviderError("AI_API_KEY is not configured.");
  const model = process.env.AI_MODEL ?? "gemini-2.0-flash";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${prompt}\nReturn valid JSON only.` }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    },
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new AIProviderError(`AI provider request failed (${response.status}): ${detail.slice(0, 500)}`);
  }
  const payload = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new AIProviderError("AI provider returned no content.");
  return text;
}

export async function generateDocumentAnalysis(sourceText: string) {
  const text = await gemini(`Analyse the following academic source only. Extract topics, important concepts, formulas and a concise summary. Source:\n${sourceText.slice(0, 18000)}`);
  return documentAnalysisSchema.parse(JSON.parse(text));
}

export async function generateQuestions(input: {
  sourceText: string;
  count: number;
  types: string[];
  difficulty: string[];
}) {
  const prompt = `Generate exactly ${input.count} original examination questions grounded only in this source. Do not copy past questions. Allowed types: ${input.types.join(", ")}. Difficulty distribution: ${input.difficulty.join(", ")}. Source:\n${input.sourceText.slice(0, 24000)}\nReturn a JSON array matching these fields: question_text, question_type, options (array or null), correct_answer, explanation, difficulty, marks, topic, source_reference.`;
  const text = await gemini(prompt);
  const parsed = z.array(generatedQuestionSchema).length(input.count).parse(JSON.parse(text));
  return parsed;
}
