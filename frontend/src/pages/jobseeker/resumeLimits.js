/**
 * Per-section limits that keep every resume to ONE A4 page.
 *
 * Used in two places:
 *  - the profile editor, which refuses input past these limits, and
 *  - the resume renderer, which trims anything older (or imported from an
 *    institute sheet / uploaded resume) to the same limits.
 * The renderer also scales the type to fill exactly one page, so these
 * numbers are what keep that scale readable.
 */
export const LIMITS = {
  headline: { words: 12 },
  career_objective: { words: 45 },
  additional_info: { words: 25 },
  experience: { items: 3, description: 30 },
  projects: { items: 3, description: 25, tech: 8 },
  education: { items: 3 },
  key_skills: { items: 15 },
  certifications: { items: 6 },
  languages: { items: 5 },
  achievements: { items: 3, words: 15 },
  short_field: { chars: 80 },      // role, company, title, degree, …
};

export const countWords = (t) => (String(t || "").trim().match(/\S+/g) || []).length;

/** Keep at most `max` words, preserving the original spacing. */
export function clipWords(text, max) {
  const t = String(text || "");
  if (!max || countWords(t) <= max) return t;
  const re = /\S+/g;
  let m, n = 0, end = 0;
  while ((m = re.exec(t)) && n < max) { n += 1; end = m.index + m[0].length; }
  return t.slice(0, end);
}

/** A copy of the seeker with every section trimmed to LIMITS. */
export function limitResume(s) {
  if (!s) return s;
  const L = LIMITS;
  const list = (a, n) => (Array.isArray(a) ? a.slice(0, n) : a);
  return {
    ...s,
    headline: clipWords(s.headline, L.headline.words) || s.headline,
    career_objective: clipWords(s.career_objective, L.career_objective.words) || s.career_objective,
    additional_info: clipWords(s.additional_info, L.additional_info.words) || s.additional_info,
    experience: list(s.experience, L.experience.items)?.map((x) => ({
      ...x, description: clipWords(x?.description, L.experience.description) })),
    projects: list(s.projects, L.projects.items)?.map((p) => ({
      ...p, description: clipWords(p?.description, L.projects.description),
      tech: clipWords(p?.tech, L.projects.tech) })),
    education: list(s.education, L.education.items),
    key_skills: list(s.key_skills, L.key_skills.items),
    certifications: list(s.certifications, L.certifications.items),
    languages: list(s.languages, L.languages.items),
    achievements: list(s.achievements, L.achievements.items)?.map((x) => clipWords(x, L.achievements.words)),
  };
}
