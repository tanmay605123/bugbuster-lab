export const TARGET_ROLES = [
  'Frontend',
  'Backend',
  'Full-stack',
  'AI/ML',
  'Data',
  'Embedded/Robotics',
  'DevOps',
  'Mobile',
  'Intern/Student',
  'Freelancer',
];

export const SENIORITY_LEVELS = ['Student', 'Junior', 'Mid'];

const LEGACY_ROLE_MAP = {
  'AI-ML': 'AI/ML',
  'Embedded-Robotics': 'Embedded/Robotics',
  Student: 'Intern/Student',
};

export function normalizeRoleLabel(role) {
  if (!role || typeof role !== 'string') return 'Full-stack';
  const mapped = LEGACY_ROLE_MAP[role.trim()] || role.trim();
  return TARGET_ROLES.includes(mapped) ? mapped : 'Full-stack';
}

export function normalizeRolesList(roles, singleFallback) {
  const arr = Array.isArray(roles)
    ? roles
    : singleFallback
      ? [singleFallback]
      : ['Full-stack'];
  const unique = [];
  for (const r of arr) {
    const norm = normalizeRoleLabel(r);
    if (!unique.includes(norm)) unique.push(norm);
    if (unique.length >= 2) break;
  }
  return unique.length ? unique : ['Full-stack'];
}
