export const VALID_TARGET_ROLES = [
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

export const VALID_SENIORITIES = ['Student', 'Junior', 'Mid'];

const LEGACY_ROLE_MAP = {
  'AI-ML': 'AI/ML',
  'Embedded-Robotics': 'Embedded/Robotics',
  Student: 'Intern/Student',
};

export function normalizeTargetRole(role) {
  if (!role || typeof role !== 'string') return 'Full-stack';
  const mapped = LEGACY_ROLE_MAP[role.trim()] || role.trim();
  return VALID_TARGET_ROLES.includes(mapped) ? mapped : 'Full-stack';
}

export function normalizeTargetRoles(rolesInput, fallbackRole) {
  const list = Array.isArray(rolesInput)
    ? rolesInput
    : typeof rolesInput === 'string' && rolesInput.trim()
      ? [rolesInput.trim()]
      : fallbackRole
        ? [fallbackRole]
        : ['Full-stack'];

  const deduped = [];
  for (const item of list) {
    const norm = normalizeTargetRole(item);
    if (!deduped.includes(norm)) deduped.push(norm);
    if (deduped.length >= 2) break;
  }
  return deduped.length ? deduped : ['Full-stack'];
}

export function normalizeSeniority(seniority) {
  if (!seniority || typeof seniority !== 'string') return 'Junior';
  const clean = seniority.trim();
  return VALID_SENIORITIES.includes(clean) ? clean : 'Junior';
}
