-- Safe, repeatable reference data for local development and fresh environments.
-- This file deliberately creates no auth users and no user-owned records.

insert into public.study_categories (slug, name, description, icon_name, sort_order)
values
  ('school-college', 'School and college', 'Build steady habits for school, college, and university coursework.', 'school', 10),
  ('degree-courses', 'Degree courses', 'Organize learning across a degree program and its assignments.', 'menu_book', 20),
  ('engineering', 'B.Tech and engineering', 'Work through engineering subjects, labs, projects, and technical interviews.', 'engineering', 30),
  ('medical-studies', 'Medical studies', 'Create calm study blocks for medicine, nursing, and allied health goals.', 'medical_services', 40),
  ('commerce-ca', 'Commerce and CA', 'Support accounting, finance, commerce, and Chartered Accountancy preparation.', 'account_balance', 50),
  ('government-exams', 'Government examinations', 'Prepare for government job examinations with repeatable revision rounds.', 'gavel', 60),
  ('competitive-exams', 'Competitive examinations', 'Practice questions, mock tests, and review for competitive exams.', 'emoji_events', 70),
  ('skill-development', 'Skill development', 'Learn a new technical, creative, or communication skill with consistency.', 'auto_awesome', 80),
  ('professional-certifications', 'Professional certifications', 'Make progress toward industry credentials and professional exams.', 'workspace_premium', 90),
  ('other', 'Other study goals', 'Create a custom goal when your course or exam is not listed.', 'edit_note', 100)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  icon_name = excluded.icon_name,
  sort_order = excluded.sort_order,
  is_active = true;

insert into public.study_goals (category_id, slug, name, description, sort_order)
select category.id, goal.slug, goal.name, goal.description, goal.sort_order
from public.study_categories category
join (
  values
    ('school-college', 'coursework', 'Coursework and homework', 'Keep up with regular lessons and assignments.', 10),
    ('degree-courses', 'semester-progress', 'Semester progress', 'Move one defined unit or assignment forward.', 10),
    ('engineering', 'technical-practice', 'Technical practice', 'Solve problems, review concepts, and build technical confidence.', 10),
    ('medical-studies', 'clinical-review', 'Clinical review', 'Review a defined topic with careful repetition.', 10),
    ('commerce-ca', 'accounts-practice', 'Accounts practice', 'Practice accounting, tax, audit, or finance questions.', 10),
    ('government-exams', 'mock-questions', 'Mock questions', 'Work through timed questions and explain each answer.', 10),
    ('competitive-exams', 'spaced-review', 'Spaced review', 'Turn notes into a manageable review loop.', 10),
    ('skill-development', 'project-practice', 'Project practice', 'Learn by building or rehearsing a small, visible outcome.', 10),
    ('professional-certifications', 'certification-prep', 'Certification preparation', 'Protect regular study blocks for a professional credential.', 10),
    ('other', 'custom-goal', 'Custom goal', 'Use a custom goal title to describe the exact outcome.', 10)
) as goal(category_slug, slug, name, description, sort_order)
  on goal.category_slug = category.slug
on conflict (category_id, slug) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  is_active = true;

insert into public.languages (code, name, native_name, sort_order)
values
  ('te', 'Telugu', 'తెలుగు', 10),
  ('hi', 'Hindi', 'हिन्दी', 20),
  ('ml', 'Malayalam', 'മലയാളം', 30),
  ('kn', 'Kannada', 'ಕನ್ನಡ', 40),
  ('ta', 'Tamil', 'தமிழ்', 50),
  ('en', 'English', 'English', 60)
on conflict (code) do update set
  name = excluded.name,
  native_name = excluded.native_name,
  sort_order = excluded.sort_order,
  is_active = true;
