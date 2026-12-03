const DAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

/**
 * Normalize /schedules/ response into a flat array.
 */
export function extractScheduleList(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res.results)) return res.results;
  if (res && Array.isArray(res.data)) return res.data;
  if (res && Array.isArray(res.schedules)) return res.schedules;
  return [];
}

function getLocalHmAndDay(startTime?: string | null): {
  hm: string | null;
  day: string | null;
} {
  if (!startTime) return { hm: null, day: null };
  const trimmed = startTime.trim();
  const timeMatch = trimmed.match(/^(\d{1,2}):(\d{2})/);
  if (timeMatch && trimmed.length <= 8) {
    return {
      hm: `${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}`,
      day: null,
    };
  }
  const normalized = trimmed.endsWith("+00:00")
    ? `${trimmed.slice(0, -6)}Z`
    : trimmed;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return { hm: null, day: null };
  return {
    hm: `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes()
    ).padStart(2, "0")}`,
    day: DAY_NAMES[d.getDay()],
  };
}

/**
 * Resolves the matching /schedules/ ID for a Lecture / TodaySchedule period.
 */
export function matchScheduleId(
  lecture: {
    schedule_id?: number | null;
    start_time?: string | null;
    subject?: string | null;
    course_code?: string | null;
    name?: string | null;
  },
  schedules: any[]
): number | undefined {
  if (lecture.schedule_id) return Number(lecture.schedule_id);
  if (!schedules.length) return undefined;

  const { hm, day } = getLocalHmAndDay(lecture.start_time);
  const lecText = `${lecture.course_code || ""} ${lecture.subject || ""} ${
    lecture.name || ""
  }`.toLowerCase();

  let best: any = null;
  let bestScore = -1;

  for (const s of schedules) {
    let score = 0;
    const sHm = String(s.start_time || "").slice(0, 5);
    const sDay = String(s.day_of_week || "").toLowerCase();
    const sCode = String(s.course_code || "").toLowerCase();
    const sName = String(s.course_name || "").toLowerCase();

    if (hm && sHm === hm) score += 3;
    if (day && sDay && sDay.includes(day.slice(0, 3))) score += 2;
    if (sCode && lecText.includes(sCode)) score += 4;
    if (sName && lecText.includes(sName)) score += 2;

    if (score > bestScore && score >= 3) {
      bestScore = score;
      best = s;
    }
  }

  return best?.id ? Number(best.id) : undefined;
}
