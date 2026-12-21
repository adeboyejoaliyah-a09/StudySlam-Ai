export type GradeableQuestion = {
  question_type: "multiple_choice" | "true_false" | "fill_in_gap" | "short_answer" | "theory" | "calculation";
  correct_answer: string;
  marks: number;
};

export function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function gradeObjectiveAnswer(
  question: GradeableQuestion,
  answer: string,
): { isCorrect: boolean; marksAwarded: number; confidence: number } {
  if (question.question_type === "theory" || question.question_type === "short_answer") {
    return { isCorrect: false, marksAwarded: 0, confidence: 0 };
  }

  const correct = normalizeAnswer(question.correct_answer);
  const submitted = normalizeAnswer(answer);
  const isCorrect = submitted.length > 0 && submitted === correct;
  return {
    isCorrect,
    marksAwarded: isCorrect ? question.marks : 0,
    confidence: isCorrect || submitted.length === 0 ? 1 : 0,
  };
}
