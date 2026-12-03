/**
 * Parse either an ISO timestamp ("2026-11-30T13:30:00Z") or a time-only
 * string ("13:30" / "13:30:00") relative to referenceDate (today).
 */
export function parseLectureDate(
  timeStr?: string | null,
  referenceDate: Date = new Date()
): Date | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();

  // Time-only format: HH:MM or HH:MM:SS
  const timeOnlyMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (timeOnlyMatch) {
    const hours = Number(timeOnlyMatch[1]);
    const minutes = Number(timeOnlyMatch[2]);
    const seconds = Number(timeOnlyMatch[3] || 0);
    const d = new Date(referenceDate);
    d.setHours(hours, minutes, seconds, 0);
    return d;
  }

  let normalized = trimmed;
  if (normalized.endsWith("+00:00")) {
    normalized = normalized.slice(0, -6) + "Z";
  }
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

/**
 * Checks whether a schedule/lecture item belongs to `now`'s calendar day
 * using `date`, `day_of_week`, or an ISO `start_time`.
 */
export function isLectureForToday(
  lecture: {
    date?: string | null;
    day_of_week?: string | number | null;
    start_time?: string | null;
  },
  now: Date = new Date()
): boolean {
  if (lecture.date) {
    const clean = String(lecture.date).split("T")[0];
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return clean === `${y}-${m}-${d}`;
  }

  if (lecture.day_of_week !== undefined && lecture.day_of_week !== null) {
    const raw = String(lecture.day_of_week).toLowerCase().trim();
    const todayIdx = now.getDay();
    const todayShort = DAY_NAMES[todayIdx];
    if (raw.includes(todayShort)) return true;
    if (raw === String(todayIdx)) return true;
    if (todayIdx === 0 && raw === "7") return true;
    return false;
  }

  const start = parseLectureDate(lecture.start_time, now);
  if (!start) return false;
  return (
    start.getDate() === now.getDate() &&
    start.getMonth() === now.getMonth() &&
    start.getFullYear() === now.getFullYear()
  );
}

/**
 * Returns true if the lecture is currently in progress (start <= now <= end).
 */
export function isLectureOngoing<
  T extends {
    date?: string | null;
    day_of_week?: string | number | null;
    start_time?: string | null;
    end_time?: string | null;
  }
>(lecture: T, now: Date = new Date()): boolean {
  if (!isLectureForToday(lecture, now)) return false;
  const start = parseLectureDate(lecture.start_time, now);
  const end = parseLectureDate(lecture.end_time, now);
  if (!start || !end) return false;
  const nowMs = now.getTime();
  return start.getTime() <= nowMs && nowMs <= end.getTime();
}

/**
 * Returns today's ongoing lectures (start <= now <= end) followed by
 * today's upcoming lectures (start > now), both sorted ascending by start time.
 */
export function getDashboardLectures<
  T extends {
    date?: string | null;
    day_of_week?: string | number | null;
    start_time?: string | null;
    end_time?: string | null;
  }
>(lectures: T[], now: Date = new Date()): { ongoing: T[]; upcoming: T[]; all: T[] } {
  const nowMs = now.getTime();
  const todayItems = lectures.filter((l) => isLectureForToday(l, now));

  const ongoing = todayItems
    .map((lecture) => ({
      lecture,
      startDate: parseLectureDate(lecture.start_time, now),
    }))
    .filter(
      (item): item is { lecture: T; startDate: Date } =>
        item.startDate !== null && isLectureOngoing(item.lecture, now)
    )
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
    .map((item) => item.lecture);

  const upcoming = todayItems
    .map((lecture) => ({
      lecture,
      startDate: parseLectureDate(lecture.start_time, now),
    }))
    .filter(
      (item): item is { lecture: T; startDate: Date } =>
        item.startDate !== null && item.startDate.getTime() > nowMs
    )
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
    .map((item) => item.lecture);

  return {
    ongoing,
    upcoming,
    all: [...ongoing, ...upcoming],
  };
}

/**
 * Human-readable relative countdown, e.g. "In 28 min" or "In 1h 20m".
 */
export function formatStartsIn(
  startTimeStr?: string | null,
  now: Date = new Date()
): string | null {
  const start = parseLectureDate(startTimeStr, now);
  if (!start) return null;
  const diffMin = Math.max(0, Math.round((start.getTime() - now.getTime()) / 60000));
  if (diffMin < 60) return `In ${diffMin} min`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours}h`;
}
