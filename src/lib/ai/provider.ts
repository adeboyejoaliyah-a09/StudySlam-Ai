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
  detected_questions: z.array(z.object({
    question_text: z.string(),
    question_type: z.enum(["multiple_choice", "true_false", "fill_in_gap", "short_answer", "theory", "calculation"]),
    topic: z.string().nullable(),
  })),
  question_patterns: z.array(z.object({
    question_type: z.enum(["multiple_choice", "true_false", "fill_in_gap", "short_answer", "theory", "calculation"]),
    difficulty: z.enum(["easy", "medium", "hard"]),
    frequency: z.number().int().positive(),
    topic: z.string().nullable(),
    pattern_description: z.string(),
  })),
});

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;
export type AcademicAnalysis = z.infer<typeof documentAnalysisSchema>;

export class AIProviderError extends Error {}

type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

function parseJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new AIProviderError("AI provider returned invalid structured data.");
  }
}

async function gemini(parts: GeminiPart[]) {
  const key = process.env.AI_API_KEY;
  if (!key) throw new AIProviderError("AI_API_KEY is not configured.");
  const model = process.env.AI_MODEL ?? "gemini-3.5-flash-lite";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    },
  );
  if (!response.ok) {
    throw new AIProviderError(`AI provider request failed (${response.status}). Check the configured model and API key.`);
  }
  const payload = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new AIProviderError("AI provider returned no content.");
  return text;
}

export async function generateDocumentAnalysis(sourceText: string) {
  const prompt = `Analyze the supplied academic material only. Return JSON with extracted_topics (strings), important_concepts (strings), key_formulas (strings), analysis_summary, detected_questions (objects with question_text, question_type, topic; empty unless source contains questions), and question_patterns (objects with question_type, difficulty, frequency, topic, pattern_description; empty unless past-question patterns are evident). Do not invent text or claim a question is repeated unless the supplied material supports it. Source:\n${sourceText.slice(0, 18000)}\nReturn valid JSON only.`;
  const text = await gemini([{ text: prompt }]);
  return documentAnalysisSchema.parse(parseJson(text));
}

export async function generateQuestions(input: {
  sourceText: string;
  count: number;
  types: string[];
  difficulty: string[];
}) {
  const prompt = `Generate exactly ${input.count} original examination questions grounded only in this source. Do not copy past questions. Allowed types: ${input.types.join(", ")}. Difficulty distribution: ${input.difficulty.join(", ")}. Source:\n${input.sourceText.slice(0, 24000)}\nReturn a JSON array matching these fields: question_text, question_type, options (array or null), correct_answer, explanation, difficulty, marks, topic, source_reference.`;
  const text = await gemini([{ text: `${prompt}\nReturn valid JSON only.` }]);
  const parsed = z.array(generatedQuestionSchema).length(input.count).parse(parseJson(text));
  return parsed.map((question) => {
    if (!input.types.includes(question.question_type)) {
      throw new AIProviderError("AI provider returned a question type that was not requested.");
    }
    if (!input.difficulty.includes(question.difficulty)) {
      throw new AIProviderError("AI provider returned an unrequested difficulty.");
    }
    if (question.question_type !== "multiple_choice") return question;
    const options = question.options ?? [];
    if (options.length < 2 || options.length > 6) {
      throw new AIProviderError("AI provider returned an invalid multiple-choice question.");
    }
    const answer = question.correct_answer.trim();
    const matchingOption = options.find((option) => option.trim().toLowerCase() === answer.toLowerCase());
    const letterIndex = /^[A-F]$/i.test(answer) ? answer.toUpperCase().charCodeAt(0) - 65
      : /^[1-6]$/.test(answer) ? Number(answer) - 1
      : -1;
    const correctAnswer = matchingOption ?? options[letterIndex];
    if (!correctAnswer) throw new AIProviderError("AI provider did not identify a valid correct option.");
    return { ...question, options, correct_answer: correctAnswer };
  });
}

const registeredCourseSchema = z.object({
  course_code: z.string().min(2).max(30),
  course_title: z.string().min(2).max(200),
});

export async function extractRegisteredCourses(file: File) {
  if (file.size > 18 * 1024 * 1024) {
    throw new AIProviderError("Registration files must be 18 MB or smaller for extraction.");
  }
  const prompt = "Read this student course registration document. Extract only course codes and their corresponding titles that are visibly present. Do not infer missing titles or add examples. Ignore student identity and unrelated text. Return a JSON object with a courses array of {course_code, course_title}.";
  const text = await gemini([
    { text: `${prompt}\nReturn valid JSON only.` },
    {
      inline_data: {
        mime_type: file.type,
        data: Buffer.from(await file.arrayBuffer()).toString("base64"),
      },
    },
  ]);
  const parsed = z.object({ courses: z.array(registeredCourseSchema).max(100) }).parse(parseJson(text));
  const unique = new Map<string, z.infer<typeof registeredCourseSchema>>();
  for (const course of parsed.courses) {
    const code = course.course_code.trim().toUpperCase();
    const title = course.course_title.trim();
    if (code && title) unique.set(code, { course_code: code, course_title: title });
  }
  return [...unique.values()];
}

export async function analyzeAcademicFile(file: File, extractedText?: string) {
  const prompt = `Analyze this academic material only. Return JSON with recognized_text (faithful transcription of content when text extraction is needed), extracted_topics (strings), important_concepts (strings), key_formulas (strings), analysis_summary, detected_questions (objects with question_text, question_type, topic; empty unless source contains questions), and question_patterns (objects with question_type, difficulty, frequency, topic, pattern_description; empty unless evidence exists). Never fabricate text or claim repeated patterns without evidence.`;
  const parts: GeminiPart[] = [{ text: `${prompt}\nReturn valid JSON only.` }];
  if (extractedText?.trim()) {
    parts.push({ text: `Extracted source text:\n${extractedText.slice(0, 24000)}` });
  } else {
    if (file.size > 18 * 1024 * 1024) {
      throw new AIProviderError("Scanned documents must be 18 MB or smaller for OCR.");
    }
    parts.push({
      inline_data: {
        mime_type: file.type,
        data: Buffer.from(await file.arrayBuffer()).toString("base64"),
      },
    });
  }
  const response = await gemini(parts);
  const schema = documentAnalysisSchema.extend({ recognized_text: z.string() });
  const result = schema.parse(parseJson(response));
  return {
    ...result,
    recognized_text: result.recognized_text.trim() || extractedText?.trim() || "",
  };
}

export async function answerFromMaterials(question: string, context: Array<{
  filename: string;
  page_number: number | null;
  content: string;
}>) {
  const source = context.map((item, index) =>
    `[${index + 1}] Document: ${item.filename}; page: ${item.page_number ?? "unknown"}\n${item.content}`,
  ).join("\n\n").slice(0, 24000);
  const prompt = `You are a course study assistant. Answer only from the provided course material. If the answer is not supported there, clearly say you could not find it in the uploaded material. Explain concepts clearly and show worked steps only when supported. Cite sources using the exact document names and page numbers from the context. Return JSON {answer:string, citations:string[]}. User question: ${question}\nCourse material:\n${source}\nReturn valid JSON only.`;
  const text = await gemini([{ text: prompt }]);
  return z.object({ answer: z.string().min(1), citations: z.array(z.string()) })
    .parse(parseJson(text));
}
