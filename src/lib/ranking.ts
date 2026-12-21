export type AttemptForRanking = {
  student_id: string;
  score: number;
  percentage: number;
};

export function rankAttempts(attempts: AttemptForRanking[]) {
  const grouped = new Map<string, AttemptForRanking[]>();
  for (const attempt of attempts) {
    grouped.set(attempt.student_id, [
      ...(grouped.get(attempt.student_id) ?? []),
      attempt,
    ]);
  }

  return [...grouped.entries()]
    .map(([studentId, studentAttempts]) => {
      const count = studentAttempts.length;
      const average =
        studentAttempts.reduce((sum, attempt) => sum + attempt.percentage, 0) / count;
      const points = studentAttempts.reduce(
        (sum, attempt) => sum + attempt.score * 10 + attempt.percentage,
        0,
      );
      return { studentId, points, averageScore: average, attempts: count };
    })
    .sort((a, b) =>
      b.points === a.points
        ? b.averageScore - a.averageScore
        : b.points - a.points,
    )
    .map((entry, index) => ({ rank: index + 1, ...entry }));
}
