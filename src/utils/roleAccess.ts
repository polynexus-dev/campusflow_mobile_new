export const FACULTY_ROLES = [
  "Faculty",
  "teaching_staff",
  "Department Head",
  "Principal",
  "Management",
  "Administrator",
  "SaaS Admin",
] as const;

export function isFacultyRole(role?: string | null): boolean {
  if (!role) return false;
  return FACULTY_ROLES.some((r) => r.toLowerCase() === role.toLowerCase());
}

export function isFacultyOrStaffRole(role?: string | null): boolean {
  if (!role) return false;
  const normalized = role.toLowerCase();
  if (normalized === "student" || normalized === "guardian") {
    return false;
  }
  return true;
}

export function isStudentRole(role?: string | null): boolean {
  if (!role) return false;
  return role.toLowerCase() === "student";
}
