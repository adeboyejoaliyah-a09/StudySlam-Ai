import { describe, expect, it } from "vitest";
import { gradeObjectiveAnswer, normalizeAnswer } from "./grading";

describe("normalizeAnswer", () => {
  it("normalizes whitespace and case", () => {
    expect(normalizeAnswer("  Newton's   THIRD Law ")).toBe("newton's third law");
  });
});

describe("gradeObjectiveAnswer", () => {
  it("awards full marks for an exact objective answer", () => {
    expect(gradeObjectiveAnswer({
      question_type: "multiple_choice",
      correct_answer: "B",
      marks: 4,
    }, "B")).toEqual({ isCorrect: true, marksAwarded: 4, confidence: 1 });
  });

  it("awards no marks for an incorrect answer", () => {
    expect(gradeObjectiveAnswer({
      question_type: "true_false",
      correct_answer: "true",
      marks: 2,
    }, "false")).toEqual({ isCorrect: false, marksAwarded: 0, confidence: 0 });
  });

  it("marks theory answers for review instead of guessing", () => {
    expect(gradeObjectiveAnswer({
      question_type: "theory",
      correct_answer: "Reference answer",
      marks: 10,
    }, "Student response")).toEqual({ isCorrect: false, marksAwarded: 0, confidence: 0 });
  });
});
