export type LearningSource = {
  authority?: string;
  url?: string;
  verificationStatus?: string;
  lastReviewedAt?: string;
};

export type LearningSeed = LearningSource & {
  slug: string;
  name: string;
  type: string;
  parentSlug?: string;
  aliases?: readonly string[];
  metadata?: Record<string, unknown>;
};

export type LearningRelationshipSeed = {
  from: string;
  to: string;
  type: string;
  metadata?: Record<string, unknown>;
};

const REVIEWED = '2026-10-25';
const STARTER: LearningSource = {
  authority: 'PunkPod starter catalogue',
  verificationStatus: 'starter-curated',
  lastReviewedAt: REVIEWED,
};
const UNESCO: LearningSource = {
  authority: 'UNESCO ISCED-F 2013 reference',
  url: 'https://uis.unesco.org/en/topic/international-standard-classification-education-isced',
  verificationStatus: 'reference-taxonomy',
  lastReviewedAt: REVIEWED,
};
const NMC: LearningSource = {
  authority: 'National Medical Commission',
  url: 'https://www.nmc.org.in/',
  verificationStatus: 'official-source-reference',
  lastReviewedAt: REVIEWED,
};
const GATE: LearningSource = {
  authority: 'GATE 2026 official examination site',
  url: 'https://gate2026.iitg.ac.in/exam-papers-and-syllabus.html',
  verificationStatus: 'official-source-reference',
  lastReviewedAt: REVIEWED,
};
const NTA: LearningSource = {
  authority: 'National Testing Agency',
  url: 'https://nta.ac.in/',
  verificationStatus: 'official-source-reference',
  lastReviewedAt: REVIEWED,
};
const UPSC: LearningSource = {
  authority: 'Union Public Service Commission',
  url: 'https://upsc.gov.in/',
  verificationStatus: 'official-source-reference',
  lastReviewedAt: REVIEWED,
};
const SSC: LearningSource = {
  authority: 'Staff Selection Commission',
  url: 'https://ssc.gov.in/',
  verificationStatus: 'official-source-reference',
  lastReviewedAt: REVIEWED,
};

const seeds: LearningSeed[] = [];

function add(
  slug: string,
  name: string,
  type: string,
  parentSlug?: string,
  aliases: readonly string[] = [],
  source: LearningSource = STARTER,
  metadata: Record<string, unknown> = {},
): LearningSeed {
  const row = { slug, name, type, parentSlug, aliases, ...source, metadata };
  seeds.push(row);
  return row;
}

function root(slug: string, name: string, aliases: readonly string[] = []) {
  return add(slug, name, 'field', undefined, aliases, { ...STARTER, ...UNESCO });
}

function child(parentSlug: string, slug: string, name: string, type = 'programme', aliases: readonly string[] = [], source: LearningSource = STARTER, metadata: Record<string, unknown> = {}) {
  return add(slug, name, type, parentSlug, aliases, source, metadata);
}

// Broad fields. These are intentionally configurable data rows rather than
// frontend-only dropdown values.
root('school-education', 'School education', ['school', 'K-12', 'schooling']);
root('intermediate-higher-secondary', 'Intermediate and higher-secondary education', ['higher secondary', 'class 11', 'class 12', 'plus two']);
root('engineering-technology', 'Engineering and technology', ['engineering', 'B.E.', 'B.Tech']);
root('computer-science-it-digital-skills', 'Computer science, IT and digital skills', ['computer science', 'IT', 'technology skills']);
root('medicine-medical-education', 'Medicine and medical education', ['medicine', 'medical', 'MBBS']);
root('dentistry-oral-health', 'Dentistry and oral health', ['dentistry', 'dental', 'BDS']);
root('nursing-midwifery', 'Nursing and midwifery', ['nursing', 'ANM', 'GNM']);
root('allied-health-rehabilitation', 'Allied health sciences and rehabilitation', ['allied health', 'rehabilitation']);
root('pharmacy-pharmaceutical-sciences', 'Pharmacy and pharmaceutical sciences', ['pharmacy', 'D.Pharm', 'B.Pharm']);
root('ayush-traditional-medicine', 'AYUSH and traditional medicine', ['AYUSH', 'traditional medicine']);
root('veterinary-animal-sciences', 'Veterinary and animal sciences', ['veterinary', 'animal science']);
root('basic-natural-sciences', 'Basic and natural sciences', ['natural sciences', 'biology', 'chemistry', 'physics']);
root('mathematics-statistics-applied-sciences', 'Mathematics, statistics and applied sciences', ['mathematics', 'statistics', 'applied science']);
root('agriculture-horticulture-forestry-fisheries-food-sciences', 'Agriculture, horticulture, forestry, fisheries and food sciences', ['agriculture', 'food science']);
root('commerce-accounting-taxation-finance', 'Commerce, accounting, taxation and finance', ['commerce', 'accounting', 'finance']);
root('business-management-entrepreneurship', 'Business, management and entrepreneurship', ['business', 'management', 'entrepreneurship']);
root('law-legal-studies', 'Law and legal studies', ['law', 'legal studies', 'LLB']);
root('humanities-languages-literature', 'Humanities, languages and literature', ['humanities', 'languages', 'literature']);
root('social-sciences-economics-psychology', 'Social sciences, economics and psychology', ['social sciences', 'economics', 'psychology']);
root('education-teacher-training', 'Education and teacher training', ['education', 'teacher training']);
root('fine-arts-media-communication-design', 'Fine arts, media, communication and design', ['fine arts', 'media', 'design']);
root('architecture-urban-planning-construction', 'Architecture, urban planning and construction', ['architecture', 'planning', 'construction']);
root('hospitality-tourism-aviation-logistics-service', 'Hospitality, tourism, aviation, logistics and service industries', ['hospitality', 'tourism', 'logistics']);
root('vocational-diplomas-technical-trades-applied-skills', 'Vocational education, diplomas, technical trades and applied skills', ['vocational', 'diploma', 'technical trades']);
root('competitive-entrance-recruitment-examinations', 'Competitive, entrance and recruitment examinations', ['competitive exams', 'entrance exams', 'recruitment']);
root('professional-qualifications-industry-certifications', 'Professional qualifications and industry certifications', ['professional qualifications', 'certifications']);
root('research-doctoral-lifelong-learning', 'Research, doctoral education and lifelong learning', ['research', 'PhD', 'lifelong learning']);

// School and higher-secondary structures.
for (const [slug, name] of [
  ['preschool-early-childhood', 'Preschool and early childhood'],
  ['foundational-stage', 'Foundational stage'],
  ['preparatory-stage', 'Preparatory stage'],
  ['middle-stage', 'Middle stage'],
  ['secondary-stage', 'Secondary stage'],
  ['cbse', 'CBSE'],
  ['cisce', 'CISCE'],
  ['state-boards', 'State boards'],
  ['nios', 'NIOS'],
  ['international-curricula', 'Supported international curricula'],
] as const) child('school-education', slug, name, slug.endsWith('stage') ? 'academic-stage' : 'curriculum');
for (let grade = 1; grade <= 12; grade += 1) child('school-education', `class-${grade}`, `Class ${grade}`, 'academic-stage', [`grade ${grade}`, `standard ${grade}`]);
for (const [slug, name, aliases] of [
  ['school-mathematics', 'Mathematics', ['maths', 'math']],
  ['school-physics', 'Physics', []],
  ['school-chemistry', 'Chemistry', []],
  ['school-biology', 'Biology', []],
  ['school-english', 'English', []],
  ['school-hindi', 'Hindi', []],
  ['school-telugu', 'Telugu', []],
  ['school-social-science', 'Social Science', []],
  ['school-computer-applications', 'Computer applications', ['computer science']],
  ['school-accountancy', 'Accountancy', ['accounts']],
  ['school-economics', 'Economics', []],
  ['school-business-studies', 'Business Studies', []],
  ['school-political-science', 'Political Science', []],
  ['school-history', 'History', []],
] as const) child('school-education', slug, name, 'subject', aliases);
for (const [slug, name, aliases] of [
  ['stream-pcm', 'PCM stream', ['physics chemistry mathematics']],
  ['stream-pcb', 'PCB stream', ['physics chemistry biology']],
  ['stream-pcmb', 'PCMB stream', ['physics chemistry mathematics biology']],
  ['stream-commerce', 'Commerce stream', []],
  ['stream-humanities-arts', 'Humanities / Arts stream', ['arts stream']],
  ['stream-vocational', 'Vocational stream', []],
] as const) child('intermediate-higher-secondary', slug, name, 'stream', aliases);
for (const slug of ['pcm', 'pcb', 'pcmb', 'commerce', 'humanities-arts', 'vocational']) child('intermediate-higher-secondary', `higher-secondary-${slug}`, `Higher-secondary ${slug.toUpperCase()}`, 'academic-stage');
for (const [slug, name] of [['higher-secondary-mathematics', 'Mathematics'], ['higher-secondary-physics', 'Physics'], ['higher-secondary-chemistry', 'Chemistry'], ['higher-secondary-biology', 'Biology'], ['higher-secondary-accountancy', 'Accountancy'], ['higher-secondary-economics', 'Economics'], ['higher-secondary-computer-science', 'Computer Science']] as const) child('intermediate-higher-secondary', slug, name, 'subject');

// Engineering and technology.
for (const [slug, name, type] of [
  ['engineering-diploma', 'Diploma in engineering', 'qualification'],
  ['bachelor-engineering', 'B.E.', 'qualification'],
  ['bachelor-technology', 'B.Tech', 'qualification'],
  ['master-engineering', 'M.E.', 'qualification'],
  ['master-technology', 'M.Tech', 'qualification'],
  ['engineering-research', 'Engineering research pathway', 'research-path'],
] as const) child('engineering-technology', slug, name, type, [], { ...STARTER, ...UNESCO });
for (const [slug, name, aliases] of [
  ['computer-science-engineering', 'Computer Science and Engineering', ['CSE', 'computer engineering']],
  ['information-technology-engineering', 'Information Technology', ['IT engineering']],
  ['artificial-intelligence-machine-learning', 'Artificial Intelligence and Machine Learning', ['AI and ML', 'AIML']],
  ['data-science-engineering', 'Data Science', ['data science engineering']],
  ['electronics-communication-engineering', 'Electronics and Communication Engineering', ['ECE']],
  ['electrical-electronics-engineering', 'Electrical and Electronics Engineering', ['EEE']],
  ['electrical-engineering', 'Electrical Engineering', ['EE']],
  ['mechanical-engineering', 'Mechanical Engineering', ['ME']],
  ['civil-engineering', 'Civil Engineering', []],
  ['chemical-engineering', 'Chemical Engineering', []],
  ['aerospace-aeronautical-engineering', 'Aerospace and Aeronautical Engineering', ['aerospace engineering']],
  ['aerospace-engineering', 'Aerospace Engineering', ['aerospace']],
  ['aeronautical-engineering', 'Aeronautical Engineering', ['aeronautical']],
  ['biomedical-engineering', 'Biomedical Engineering', []],
  ['biotechnology-engineering', 'Biotechnology', []],
  ['automobile-engineering', 'Automobile Engineering', ['automotive engineering']],
  ['environmental-engineering', 'Environmental Engineering', []],
  ['instrumentation-control-engineering', 'Instrumentation and Control Engineering', []],
  ['robotics-mechatronics-engineering', 'Robotics and Mechatronics', []],
  ['robotics-automation-engineering', 'Robotics and Automation', ['robotics']],
  ['mechatronics-engineering', 'Mechatronics Engineering', ['mechatronics']],
  ['industrial-production-engineering', 'Industrial and Production Engineering', []],
  ['industrial-engineering', 'Industrial Engineering', []],
  ['production-engineering', 'Production Engineering', []],
  ['metallurgical-materials-engineering', 'Metallurgical and Materials Engineering', []],
  ['mining-petroleum-engineering', 'Mining and Petroleum Engineering', []],
  ['mining-engineering', 'Mining Engineering', []],
  ['petroleum-engineering', 'Petroleum Engineering', []],
  ['agricultural-engineering', 'Agricultural Engineering', []],
  ['food-technology-engineering', 'Food Technology', []],
  ['textile-engineering', 'Textile Engineering', []],
  ['marine-naval-architecture', 'Marine and Naval Architecture', []],
] as const) child('engineering-technology', slug, name, 'branch', aliases);
for (const [slug, name] of [['engineering-year-1', 'Year 1'], ['engineering-year-2', 'Year 2'], ['engineering-year-3', 'Year 3'], ['engineering-year-4', 'Year 4'], ['engineering-semester-4', 'Semester 4'], ['engineering-operating-systems', 'Operating Systems'], ['engineering-process-scheduling', 'Process Scheduling']] as const) child('computer-science-engineering', slug, name, slug.includes('semester') || slug.includes('year') ? 'academic-stage' : slug.includes('scheduling') ? 'topic' : 'subject');

// Computer science and practical skills.
for (const [slug, name, aliases] of [
  ['programming-languages', 'Programming languages', ['coding']],
  ['data-structures', 'Data structures', ['DSA']],
  ['algorithms', 'Algorithms', ['problem solving']],
  ['web-development', 'Web development', ['frontend', 'full stack']],
  ['backend-development', 'Backend development', ['server development']],
  ['mobile-development', 'Mobile development', ['Android', 'iOS']],
  ['databases', 'Databases', ['SQL', 'NoSQL']],
  ['artificial-intelligence', 'Artificial intelligence', ['AI']],
  ['machine-learning', 'Machine learning', ['ML']],
  ['data-analytics', 'Data analytics', ['analytics']],
  ['aws', 'AWS', ['Amazon Web Services']],
  ['azure', 'Microsoft Azure', []],
  ['google-cloud', 'Google Cloud', ['GCP']],
  ['computer-networking', 'Computer networking', ['networks']],
  ['operating-systems', 'Operating systems', ['OS']],
  ['cybersecurity', 'Cybersecurity', ['information security']],
  ['devops', 'DevOps', []],
  ['containers', 'Containers', ['Docker', 'Kubernetes']],
  ['ci-cd', 'CI/CD', ['continuous integration', 'continuous delivery']],
  ['software-testing', 'Software testing', ['QA', 'test automation']],
  ['system-administration', 'System administration', ['sysadmin']],
  ['emerging-technology-skills', 'Emerging technology skills', []],
] as const) child('computer-science-it-digital-skills', slug, name, 'skill', aliases);
for (const [slug, name] of [['python', 'Python'], ['javascript', 'JavaScript'], ['java', 'Java'], ['c-cpp', 'C / C++'], ['sql', 'SQL'], ['html-css', 'HTML and CSS']] as const) child('programming-languages', slug, name, 'skill');

// Medicine. Context-specific nodes deliberately have unique identities even
// when their display names overlap with a subject in another pathway.
for (const [slug, name, type, source] of [
  ['mbbs', 'MBBS', 'qualification', NMC],
  ['medical-internship', 'Compulsory rotating internship', 'internship', NMC],
  ['md', 'MD', 'qualification', NMC],
  ['ms-medical', 'MS', 'qualification', NMC],
  ['dnb', 'DNB', 'qualification', NMC],
  ['dm', 'DM super-specialty', 'qualification', NMC],
  ['mch', 'MCh super-specialty', 'qualification', NMC],
  ['drnb', 'DrNB super-specialty', 'qualification', NMC],
  ['neet-pg', 'NEET PG', 'examination', NTA],
] as const) child('medicine-medical-education', slug, name, type, [], source);
for (const [slug, name] of [['mbbs-phase-1', 'MBBS Phase 1 / first professional'], ['mbbs-phase-2', 'MBBS Phase 2 / second professional'], ['mbbs-phase-3-part-1', 'MBBS Phase 3 Part 1'], ['mbbs-phase-3-part-2', 'MBBS Phase 3 Part 2'], ['medical-residency', 'Postgraduate residency'], ['medical-clinical-internship', 'Clinical internship']] as const) child('mbbs', slug, name, 'academic-stage', [], NMC);
for (const [slug, name] of [
  ['anatomy', 'Anatomy'], ['physiology', 'Physiology'], ['biochemistry', 'Biochemistry'], ['pathology', 'Pathology'], ['pharmacology', 'Pharmacology'], ['microbiology', 'Microbiology'], ['forensic-medicine', 'Forensic Medicine'], ['community-medicine', 'Community Medicine'], ['general-medicine', 'General Medicine'], ['general-surgery', 'General Surgery'], ['pediatrics', 'Pediatrics'], ['obstetrics-gynaecology', 'Obstetrics and Gynaecology'], ['ophthalmology', 'Ophthalmology'], ['otorhinolaryngology', 'Otorhinolaryngology'], ['orthopaedics', 'Orthopaedics'], ['dermatology', 'Dermatology'], ['psychiatry', 'Psychiatry'], ['radiodiagnosis', 'Radiodiagnosis'], ['anaesthesiology', 'Anaesthesiology'],
] as const) child('medicine-medical-education', slug, name, 'subject', [], NMC);
child('medicine-medical-education', 'pediatrics-mbbs-subject', 'Pediatrics — MBBS subject', 'subject', ['paediatrics'], NMC, { context: 'undergraduate-subject', parentQualification: 'mbbs' });
child('medicine-medical-education', 'pediatrics-postgraduate-specialty', 'Pediatrics — postgraduate specialty', 'specialisation', ['MD Pediatrics', 'DNB Pediatrics', 'paediatrics'], NMC, { context: 'postgraduate-specialisation', parentQualification: 'md' });
child('medicine-medical-education', 'pathology-mbbs-subject', 'Pathology — MBBS subject', 'subject', [], NMC, { context: 'undergraduate-subject', parentQualification: 'mbbs' });
child('medicine-medical-education', 'pathology-postgraduate-specialty', 'Pathology — postgraduate specialty', 'specialisation', ['MD Pathology', 'DNB Pathology'], NMC, { context: 'postgraduate-specialisation', parentQualification: 'md' });
child('medicine-medical-education', 'pathology-entrance-subject', 'Pathology — entrance examination subject', 'examination-subject', ['NEET PG Pathology'], NTA, { context: 'entrance-examination' });

// Dentistry, independently rooted from medicine.
for (const [slug, name, type] of [['bds', 'BDS', 'qualification'], ['dental-internship', 'Compulsory dental internship', 'internship'], ['mds', 'MDS', 'qualification'], ['dental-entrance-preparation', 'Postgraduate dental examination preparation', 'examination-path']] as const) child('dentistry-oral-health', slug, name, type, [], type === 'qualification' ? NMC : STARTER);
for (const [slug, name] of [['bds-year-1', 'BDS Professional Year 1'], ['bds-year-2', 'BDS Professional Year 2'], ['bds-year-3', 'BDS Professional Year 3'], ['bds-year-4', 'BDS Professional Year 4']] as const) child('bds', slug, name, 'academic-stage', [], NMC);
for (const [slug, name, aliases] of [
  ['conservative-dentistry-endodontics', 'Conservative Dentistry and Endodontics', ['endodontics']],
  ['oral-medicine-radiology', 'Oral Medicine and Radiology', []],
  ['oral-maxillofacial-surgery', 'Oral and Maxillofacial Surgery', ['OMFS']],
  ['oral-pathology-microbiology', 'Oral Pathology and Microbiology', []],
  ['orthodontics-dentofacial-orthopedics', 'Orthodontics and Dentofacial Orthopedics', ['orthodontics']],
  ['pediatric-preventive-dentistry', 'Pediatric and Preventive Dentistry', ['paediatric dentistry']],
  ['periodontology', 'Periodontology', ['periodontics']],
  ['prosthodontics-crown-bridge', 'Prosthodontics and Crown and Bridge', ['prosthodontics']],
  ['public-health-dentistry', 'Public Health Dentistry', []],
] as const) child('mds', slug, name, 'specialisation', aliases, NMC);

// Separate health-profession pathways.
for (const [slug, name, type] of [['anm', 'ANM', 'qualification'], ['gnm', 'GNM', 'qualification'], ['bsc-nursing', 'B.Sc. Nursing', 'qualification'], ['postgraduate-nursing', 'Postgraduate nursing', 'qualification'], ['nursing-internship', 'Nursing clinical placement and internship', 'internship']] as const) child('nursing-midwifery', slug, name, type);
for (const [slug, name, type] of [['dpharm', 'D.Pharm', 'qualification'], ['bpharm', 'B.Pharm', 'qualification'], ['pharmd', 'Pharm.D', 'qualification'], ['mpharm', 'M.Pharm', 'qualification'], ['pharmacy-internship', 'Pharmacy internship / practical training', 'internship']] as const) child('pharmacy-pharmaceutical-sciences', slug, name, type);
for (const [slug, name] of [['bams', 'BAMS'], ['bhms', 'BHMS'], ['bums', 'BUMS'], ['bsms', 'BSMS'], ['ayush-pg', 'AYUSH postgraduate education']] as const) child('ayush-traditional-medicine', slug, name, 'qualification');
for (const [slug, name] of [['physiotherapy', 'Physiotherapy'], ['occupational-therapy', 'Occupational Therapy'], ['medical-laboratory-sciences', 'Medical Laboratory Sciences'], ['medical-imaging', 'Medical Imaging'], ['audiology-speech-language-pathology', 'Audiology and Speech-Language Pathology'], ['rehabilitation-sciences', 'Rehabilitation sciences']] as const) child('allied-health-rehabilitation', slug, name, 'qualification');
for (const [slug, name] of [['veterinary-medicine', 'Veterinary medicine'], ['animal-husbandry', 'Animal husbandry'], ['veterinary-internship', 'Veterinary internship']] as const) child('veterinary-animal-sciences', slug, name, slug.includes('internship') ? 'internship' : 'qualification');

// Natural, mathematical and applied sciences.
for (const [slug, name] of [['physics', 'Physics'], ['chemistry', 'Chemistry'], ['biology', 'Biology'], ['botany', 'Botany'], ['zoology', 'Zoology'], ['microbiology-science', 'Microbiology'], ['biochemistry-science', 'Biochemistry'], ['biotechnology-science', 'Biotechnology'], ['genetics', 'Genetics'], ['ecology', 'Ecology'], ['geology', 'Geology'], ['environmental-science', 'Environmental Science'], ['astronomy', 'Astronomy'], ['forensic-science', 'Forensic Science'], ['materials-science', 'Materials Science']] as const) child('basic-natural-sciences', slug, name, 'subject');
for (const [slug, name] of [['mathematics', 'Mathematics'], ['statistics', 'Statistics'], ['operations-research', 'Operations Research'], ['applied-physics', 'Applied Physics'], ['data-mathematics', 'Applied Mathematics']] as const) child('mathematics-statistics-applied-sciences', slug, name, 'subject');
for (const [slug, name] of [['bsc', 'B.Sc.'], ['msc', 'M.Sc.'], ['integrated-science-programme', 'Integrated science programme'], ['doctoral-science', 'Doctoral science research']] as const) child('basic-natural-sciences', slug, name, 'qualification');
for (const [slug, name] of [['agriculture', 'Agriculture'], ['horticulture', 'Horticulture'], ['forestry', 'Forestry'], ['fisheries', 'Fisheries science'], ['food-science', 'Food Science'], ['agri-engineering', 'Agricultural Engineering']] as const) child('agriculture-horticulture-forestry-fisheries-food-sciences', slug, name, 'field');

// Commerce, business and professional qualifications.
for (const [slug, name] of [['bcom', 'B.Com'], ['bba', 'BBA'], ['bms', 'BMS'], ['mcom', 'M.Com'], ['mba', 'MBA'], ['accounting', 'Accounting'], ['auditing', 'Auditing'], ['taxation', 'Taxation'], ['finance', 'Finance'], ['banking', 'Banking'], ['insurance', 'Insurance'], ['marketing', 'Marketing'], ['human-resources', 'Human resources'], ['operations-supply-chain', 'Operations and supply chain'], ['business-analytics', 'Business analytics'], ['entrepreneurship', 'Entrepreneurship']] as const) child('commerce-accounting-taxation-finance', slug, name, slug.includes('-') || ['accounting', 'auditing', 'taxation', 'finance', 'banking', 'insurance', 'marketing', 'human-resources', 'operations-supply-chain', 'business-analytics', 'entrepreneurship'].includes(slug) ? 'subject' : 'qualification');
for (const [slug, name] of [['ca', 'Chartered Accountancy (CA)'], ['ca-foundation', 'CA Foundation'], ['ca-intermediate', 'CA Intermediate'], ['ca-final', 'CA Final'], ['cs', 'Company Secretary (CS)'], ['cs-foundation', 'CS Foundation / CSEET pathway'], ['cs-executive', 'CS Executive'], ['cs-professional', 'CS Professional'], ['cma', 'Cost and Management Accountancy (CMA)'], ['cma-foundation', 'CMA Foundation'], ['cma-intermediate', 'CMA Intermediate'], ['cma-final', 'CMA Final']] as const) child('professional-qualifications-industry-certifications', slug, name, slug.includes('foundation') || slug.includes('intermediate') || slug.includes('final') || slug.includes('executive') || slug.includes('professional') ? 'examination-stage' : 'qualification');
for (const [slug, name] of [['ca-foundation-paper-1', 'CA Foundation · Paper 1'], ['ca-foundation-paper-2', 'CA Foundation · Paper 2'], ['ca-intermediate-group-1', 'CA Intermediate · Group 1'], ['ca-intermediate-group-2', 'CA Intermediate · Group 2'], ['ca-final-group-1', 'CA Final · Group 1'], ['ca-final-group-2', 'CA Final · Group 2']] as const) child('ca', slug, name, 'paper');
for (const [slug, name] of [['project-management-certification', 'Project management certifications'], ['cloud-certifications', 'Cloud certifications'], ['cybersecurity-certifications', 'Cybersecurity certifications'], ['data-certifications', 'Data certifications'], ['language-certifications', 'Language certifications']] as const) child('professional-qualifications-industry-certifications', slug, name, 'certification');

// Law, humanities, social sciences, education, creative and built disciplines.
for (const [slug, name] of [['llb-three-year', 'Three-year LL.B.'], ['integrated-law-five-year', 'Five-year integrated law degree'], ['llm', 'LL.M.'], ['law-research', 'Legal research pathway'], ['constitutional-law', 'Constitutional Law'], ['jurisprudence', 'Jurisprudence'], ['contracts', 'Contracts'], ['torts', 'Torts'], ['criminal-law', 'Criminal Law'], ['criminal-procedure', 'Criminal Procedure'], ['civil-procedure', 'Civil Procedure'], ['evidence-law', 'Law of Evidence'], ['family-law', 'Family Law'], ['property-law', 'Property Law'], ['administrative-law', 'Administrative Law'], ['corporate-law', 'Corporate Law'], ['tax-law', 'Tax Law'], ['labour-law', 'Labour Law'], ['intellectual-property-law', 'Intellectual Property Law'], ['environmental-law', 'Environmental Law'], ['international-law', 'International Law'], ['human-rights-law', 'Human Rights Law'], ['legal-drafting', 'Legal Drafting'], ['legal-research', 'Legal Research']] as const) child('law-legal-studies', slug, name, slug.includes('llb') || slug.includes('llm') || slug.includes('integrated') ? 'qualification' : 'subject');
for (const [slug, name] of [['languages', 'Languages'], ['literature', 'Literature'], ['history', 'History'], ['philosophy', 'Philosophy'], ['english-literature', 'English Literature'], ['hindi-literature', 'Hindi Literature'], ['telugu-literature', 'Telugu Literature'], ['linguistics', 'Linguistics']] as const) child('humanities-languages-literature', slug, name, 'field');
for (const [slug, name] of [['economics', 'Economics'], ['psychology', 'Psychology'], ['sociology', 'Sociology'], ['political-science', 'Political Science'], ['anthropology', 'Anthropology'], ['geography', 'Geography'], ['public-administration', 'Public Administration'], ['social-work', 'Social Work']] as const) child('social-sciences-economics-psychology', slug, name, 'field');
for (const [slug, name] of [['b-ed', 'B.Ed.'], ['d-el-ed', 'D.El.Ed.'], ['teacher-training', 'Teacher training'], ['education-research', 'Education research']] as const) child('education-teacher-training', slug, name, 'qualification');
for (const [slug, name] of [['fine-arts', 'Fine Arts'], ['graphic-design', 'Graphic Design'], ['ui-ux-design', 'UI/UX Design'], ['fashion-design', 'Fashion Design'], ['animation', 'Animation'], ['film-studies', 'Film Studies'], ['music', 'Music'], ['theatre', 'Theatre'], ['journalism-media', 'Journalism and Media Studies'], ['communication', 'Communication']] as const) child('fine-arts-media-communication-design', slug, name, 'field');
for (const [slug, name] of [['architecture', 'Architecture'], ['urban-planning', 'Urban Planning'], ['construction-management', 'Construction Management'], ['quantity-surveying', 'Quantity Surveying']] as const) child('architecture-urban-planning-construction', slug, name, 'field');
for (const [slug, name] of [['hospitality-management', 'Hospitality Management'], ['tourism-management', 'Tourism Management'], ['aviation', 'Aviation'], ['logistics', 'Logistics'], ['travel-services', 'Travel Services']] as const) child('hospitality-tourism-aviation-logistics-service', slug, name, 'field');
for (const [slug, name] of [['polytechnic-diploma', 'Polytechnic diploma'], ['iti-trades', 'ITI technical trades'], ['electrician', 'Electrician'], ['fitter', 'Fitter'], ['plumbing', 'Plumbing'], ['welding', 'Welding'], ['automotive-skills', 'Automotive skills'], ['healthcare-assistant', 'Healthcare assistant'], ['digital-marketing-skills', 'Digital marketing skills']] as const) child('vocational-diplomas-technical-trades-applied-skills', slug, name, 'qualification');

// Competitive exams are their own pathway, not degree years.
for (const [slug, name, source, aliases] of [
  ['jee-main', 'JEE Main', NTA, ['Joint Entrance Examination Main']],
  ['jee-advanced', 'JEE Advanced', NTA, []],
  ['neet-ug', 'NEET UG', NTA, ['NEET']],
  ['neet-pg-exam', 'NEET PG', NTA, []],
  ['cuet-ug', 'CUET UG', NTA, []],
  ['cuet-pg', 'CUET PG', NTA, []],
  ['gate', 'GATE', GATE, []],
  ['gate-2026', 'GATE 2026 examination cycle', GATE, ['GATE 2026']],
  ['jam', 'IIT JAM', NTA, []],
  ['upsc-civil-services', 'UPSC Civil Services Examination', UPSC, ['UPSC CSE', 'IAS exam']],
  ['state-public-service', 'State Public Service Commission examinations', STARTER, ['PSC exams']],
  ['ssc-cgl', 'SSC CGL', SSC, []],
  ['ssc-chsl', 'SSC CHSL', SSC, []],
  ['ssc-mts', 'SSC MTS', SSC, []],
  ['ssc-cpo', 'SSC CPO', SSC, []],
  ['ssc-gd', 'SSC GD', SSC, []],
  ['ssc-je', 'SSC JE', SSC, []],
  ['banking-recruitment', 'Banking recruitment examinations', STARTER, ['IBPS', 'SBI exams']],
  ['insurance-recruitment', 'Insurance recruitment examinations', STARTER, []],
  ['railway-recruitment', 'Railway recruitment examinations', STARTER, ['RRB']],
  ['defence-entrance-recruitment', 'Defence entrance and recruitment examinations', STARTER, ['NDA', 'CDS', 'AFCAT']],
  ['ctet', 'CTET', STARTER, []],
  ['state-tet', 'State TET examinations', STARTER, ['TET']],
  ['ugc-net', 'UGC NET', STARTER, []],
  ['csir-net', 'CSIR NET', STARTER, []],
  ['cat', 'CAT', STARTER, ['Common Admission Test']],
  ['xat', 'XAT', STARTER, []],
  ['cmat', 'CMAT', NTA, []],
  ['clat', 'CLAT', STARTER, []],
  ['ailet', 'AILET', STARTER, []],
  ['nata', 'NATA', STARTER, []],
] as const) child('competitive-entrance-recruitment-examinations', slug, name, 'examination', aliases, source);
for (const [slug, name] of [['gate-2026-cs', 'GATE 2026 · Computer Science and Information Technology'], ['gate-2026-da', 'GATE 2026 · Data Science and Artificial Intelligence'], ['gate-2026-maths', 'GATE 2026 · Mathematics'], ['gate-2026-general-aptitude', 'GATE 2026 · General Aptitude']] as const) child('gate-2026', slug, name, 'paper', ['GATE 2026'], GATE);
for (const [slug, name] of [['jee-main-physics', 'JEE Main · Physics'], ['jee-main-chemistry', 'JEE Main · Chemistry'], ['jee-main-mathematics', 'JEE Main · Mathematics'], ['neet-ug-physics', 'NEET UG · Physics'], ['neet-ug-chemistry', 'NEET UG · Chemistry'], ['neet-ug-biology', 'NEET UG · Biology'], ['upsc-gs-paper-1', 'UPSC CSE · General Studies Paper I'], ['upsc-gs-paper-2', 'UPSC CSE · General Studies Paper II']] as const) child('competitive-entrance-recruitment-examinations', slug, name, 'paper');

// Research and lifelong learning.
for (const [slug, name] of [['research-methodology', 'Research methodology'], ['masters-research', 'Master\'s research pathway'], ['doctoral-programme', 'Doctoral programme'], ['phd', 'Ph.D.'], ['postdoctoral-research', 'Postdoctoral research'], ['lifelong-learning', 'Lifelong learning'], ['interdisciplinary-research', 'Interdisciplinary research'], ['research-writing', 'Academic and research writing']] as const) child('research-doctoral-lifelong-learning', slug, name, slug.includes('programme') || slug === 'phd' ? 'qualification' : 'research-area');

export const LEARNING_SEEDS = seeds;

export const LEARNING_RELATIONSHIPS: LearningRelationshipSeed[] = [
  { from: 'pediatrics-mbbs-subject', to: 'pediatrics', type: 'contextualizes' },
  { from: 'pediatrics-postgraduate-specialty', to: 'pediatrics', type: 'contextualizes' },
  { from: 'pathology-mbbs-subject', to: 'pathology', type: 'contextualizes' },
  { from: 'pathology-postgraduate-specialty', to: 'pathology', type: 'contextualizes' },
  { from: 'pathology-entrance-subject', to: 'pathology', type: 'contextualizes' },
  { from: 'pathology', to: 'pathology-mbbs-subject', type: 'shared-subject' },
  { from: 'pathology', to: 'pathology-postgraduate-specialty', type: 'shared-subject' },
  { from: 'operating-systems', to: 'engineering-operating-systems', type: 'shared-subject' },
  { from: 'mathematics', to: 'school-mathematics', type: 'shared-subject' },
  { from: 'mathematics', to: 'higher-secondary-mathematics', type: 'shared-subject' },
  { from: 'physics', to: 'school-physics', type: 'shared-subject' },
  { from: 'physics', to: 'higher-secondary-physics', type: 'shared-subject' },
  { from: 'chemistry', to: 'school-chemistry', type: 'shared-subject' },
  { from: 'chemistry', to: 'higher-secondary-chemistry', type: 'shared-subject' },
];

export const CURRICULUM_SEEDS = [
  { node: 'gate-2026', id: 'gate-2026-cycle', versionName: '2026 examination cycle', academicLevel: 'competitive-examination', source: GATE },
  { node: 'mbbs', id: 'mbbs-curriculum-starter', versionName: 'curriculum-specific professional phases', academicLevel: 'undergraduate-medical', source: NMC },
  { node: 'bds', id: 'bds-curriculum-starter', versionName: 'curriculum-specific professional years', academicLevel: 'undergraduate-dental', source: NMC },
  { node: 'jee-main', id: 'jee-main-cycle', versionName: 'cycle-specific syllabus', academicLevel: 'entrance-examination', source: NTA },
  { node: 'upsc-civil-services', id: 'upsc-cse-cycle', versionName: 'cycle-specific examination stages', academicLevel: 'recruitment-examination', source: UPSC },
];
