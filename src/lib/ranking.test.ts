import { describe, expect, it } from "vitest";
import { rankAttempts } from "./ranking";

describe("rankAttempts", () => {
  it("ranks by points and breaks ties by average score", () => {
    const ranking = rankAttempts([
      { student_id: "a", score: 8, percentage: 80 },
      { student_id: "b", score: 8, percentage: 90 },
      { student_id: "b", score: 8, percentage: 70 },
    ]);
    expect(ranking[0].studentId).toBe("b");
    expect(ranking[0].rank).toBe(1);
    expect(ranking[1].studentId).toBe("a");
  });
});
