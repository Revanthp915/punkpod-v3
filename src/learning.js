export const LEARNING_PATH_OPTIONS = [
  { id: 'school', icon: '⌂', label: 'School', description: 'Classes, boards and school subjects.', categories: ['school-education'] },
  { id: 'higher-secondary', icon: '▥', label: 'Intermediate / higher secondary', description: 'Streams, boards and class 11–12 preparation.', categories: ['intermediate-higher-secondary'] },
  { id: 'degree-diploma', icon: '✦', label: 'Degree or diploma', description: 'Choose the course, branch or diploma you study.', categories: ['engineering-technology', 'basic-natural-sciences', 'mathematics-statistics-applied-sciences', 'commerce-accounting-taxation-finance', 'business-management-entrepreneurship', 'law-legal-studies', 'humanities-languages-literature', 'social-sciences-economics-psychology', 'education-teacher-training', 'fine-arts-media-communication-design', 'architecture-urban-planning-construction', 'hospitality-tourism-aviation-logistics-service', 'vocational-diplomas-technical-trades-applied-skills'] },
  { id: 'professional', icon: '◉', label: 'Professional qualification', description: 'Medicine, dentistry, nursing, pharmacy, law and more.', categories: ['medicine-medical-education', 'dentistry-oral-health', 'nursing-midwifery', 'allied-health-rehabilitation', 'pharmacy-pharmaceutical-sciences', 'ayush-traditional-medicine', 'veterinary-animal-sciences', 'professional-qualifications-industry-certifications', 'law-legal-studies'] },
  { id: 'competitive', icon: '◎', label: 'Competitive / entrance examination', description: 'Entrance, recruitment and professional exam preparation.', categories: ['competitive-entrance-recruitment-examinations', 'professional-qualifications-industry-certifications'] },
  { id: 'skills', icon: '⌘', label: 'Skills / certification', description: 'Practical technology, trade and industry learning.', categories: ['computer-science-it-digital-skills', 'vocational-diplomas-technical-trades-applied-skills', 'professional-qualifications-industry-certifications'] },
  { id: 'research', icon: '⌁', label: 'Research or lifelong learning', description: 'Research areas, projects and independent learning.', categories: ['research-doctoral-lifelong-learning', 'basic-natural-sciences', 'social-sciences-economics'] },
];

export const LEARNING_LANGUAGES = ['English', 'Telugu', 'Hindi', 'Tamil', 'Malayalam', 'Kannada', 'Bengali', 'Marathi', 'Other'];
export const STUDY_STYLES = [
  ['quiet-co-study', 'Quiet co-study'],
  ['discussion', 'Discussion'],
  ['revision', 'Revision'],
  ['exam-practice', 'Exam practice'],
  ['collaborative-learning', 'Collaborative learning'],
];
export const SESSION_GOALS = [
  ['quiet co-study', 'Quiet co-study'],
  ['discussion', 'Discussion'],
  ['revision', 'Revision'],
  ['exam practice', 'Exam practice'],
  ['collaborative learning', 'Collaborative learning'],
];

export const FALLBACK_TAXONOMY = [
  ['school-education', 'School education', 'field', null, ['school', 'K-12']],
  ['intermediate-higher-secondary', 'Intermediate and higher-secondary education', 'field', null, ['higher secondary', 'plus two']],
  ['engineering-technology', 'Engineering and technology', 'field', null, ['engineering', 'B.Tech']],
  ['computer-science-it-digital-skills', 'Computer science, IT and digital skills', 'field', null, ['computer science', 'IT']],
  ['medicine-medical-education', 'Medicine and medical education', 'field', null, ['medicine', 'MBBS']],
  ['dentistry-oral-health', 'Dentistry and oral health', 'field', null, ['dentistry', 'BDS']],
  ['commerce-accounting-taxation-finance', 'Commerce, accounting, taxation and finance', 'field', null, ['commerce', 'finance']],
  ['competitive-entrance-recruitment-examinations', 'Competitive, entrance and recruitment examinations', 'field', null, ['competitive exams']],
  ['professional-qualifications-industry-certifications', 'Professional qualifications and industry certifications', 'field', null, ['certifications']],
  ['research-doctoral-lifelong-learning', 'Research, doctoral education and lifelong learning', 'field', null, ['research', 'PhD']],
  ['bachelor-technology', 'B.Tech', 'qualification', 'engineering-technology', []],
  ['computer-science-engineering', 'Computer Science and Engineering', 'branch', 'engineering-technology', ['CSE']],
  ['bachelor-engineering', 'B.E.', 'qualification', 'engineering-technology', []],
  ['mbbs', 'MBBS', 'qualification', 'medicine-medical-education', []],
  ['bds', 'BDS', 'qualification', 'dentistry-oral-health', []],
  ['md', 'MD', 'qualification', 'medicine-medical-education', []],
  ['mds', 'MDS', 'qualification', 'dentistry-oral-health', []],
  ['ca', 'Chartered Accountancy (CA)', 'qualification', 'professional-qualifications-industry-certifications', ['CA']],
  ['ca-foundation', 'CA Foundation', 'examination-stage', 'professional-qualifications-industry-certifications', []],
  ['ca-intermediate', 'CA Intermediate', 'examination-stage', 'professional-qualifications-industry-certifications', []],
  ['ca-final', 'CA Final', 'examination-stage', 'professional-qualifications-industry-certifications', []],
  ['gate-2026', 'GATE 2026 examination cycle', 'examination', 'competitive-entrance-recruitment-examinations', ['GATE 2026']],
  ['neet-ug', 'NEET UG', 'examination', 'competitive-entrance-recruitment-examinations', ['NEET']],
  ['jee-main', 'JEE Main', 'examination', 'competitive-entrance-recruitment-examinations', []],
  ['python', 'Python', 'skill', 'programming-languages', ['coding']],
  ['programming-languages', 'Programming languages', 'skill', 'computer-science-it-digital-skills', ['coding']],
  ['data-structures', 'Data structures', 'skill', 'computer-science-it-digital-skills', ['DSA']],
  ['operating-systems', 'Operating systems', 'skill', 'computer-science-it-digital-skills', ['OS']],
  ['pathology', 'Pathology', 'subject', 'medicine-medical-education', []],
  ['pediatrics-mbbs-subject', 'Pediatrics — MBBS subject', 'subject', 'medicine-medical-education', ['pediatric', 'paediatrics']],
  ['pediatrics-postgraduate-specialty', 'Pediatrics — postgraduate specialty', 'specialisation', 'medicine-medical-education', ['pediatric', 'MD Pediatrics']],
  ['pediatric-preventive-dentistry', 'Pediatric and Preventive Dentistry', 'specialisation', 'dentistry-oral-health', ['pediatric', 'paediatric dentistry']],
];

export function fallbackTaxonomy() {
  const rows = FALLBACK_TAXONOMY.map(([id, displayName, entityType, parentId, aliases]) => ({ id, slug: id, canonicalName: displayName, displayName, entityType, parentId, aliases, path: [] }));
  const byId = new Map(rows.map((row) => [row.id, row]));
  rows.forEach((row) => {
    const path = [];
    const seen = new Set();
    let parent = row.parentId ? byId.get(row.parentId) : null;
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      path.unshift(parent);
      parent = parent.parentId ? byId.get(parent.parentId) : null;
    }
    row.path = path;
  });
  return rows;
}

export function learningPathOption(id) {
  return LEARNING_PATH_OPTIONS.find(option => option.id === id) || LEARNING_PATH_OPTIONS[0];
}

export function nodeLabel(node) {
  return node?.displayName || node?.canonicalName || node?.name || '';
}

export function nodePathLabel(node) {
  return Array.isArray(node?.path) && node.path.length ? node.path.map(item => nodeLabel(item)).join(' / ') : nodeLabel(node);
}

export function filterLearningNodes(nodes, query = '') {
  const needle = String(query).trim().toLowerCase();
  return (Array.isArray(nodes) ? nodes : []).filter(node => {
    const searchable = [node?.displayName, node?.canonicalName, node?.slug, ...(node?.aliases || []), nodePathLabel(node)].filter(Boolean).join(' ').toLowerCase();
    return !needle || searchable.includes(needle);
  });
}

export function childrenOf(nodes, parentId) {
  return (Array.isArray(nodes) ? nodes : []).filter(node => String(node?.parentId || '') === String(parentId || ''));
}

export function descendantNodes(nodes, parentId) {
  const output = [];
  const queue = [parentId];
  while (queue.length) {
    const parent = queue.shift();
    const children = childrenOf(nodes, parent);
    output.push(...children);
    queue.push(...children.map(child => child.id));
  }
  return output;
}

export function profileDisplay(profile) {
  const custom = profile?.metadata?.customProgrammeName || profile?.metadata?.customTopic;
  const labels = [nodeLabel(profile?.pathway), custom || nodeLabel(profile?.programme), nodeLabel(profile?.stage), nodeLabel(profile?.specialisation), nodeLabel(profile?.primarySubject)].filter(Boolean);
  const seen = new Set();
  return labels.filter((label) => { const key = String(label).trim().toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; }).join(' · ') || 'Learning profile';
}
