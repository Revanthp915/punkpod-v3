import { TimerEngine, migrateTimerPreferences, timerDisplay, timerProgress } from './src/timer.js';
import { aggregateActivity, normalizeActivityPeriod, periodBounds } from './src/activity.js';
import { StudyMedia } from './src/rtc.js';
import { LEARNING_LANGUAGES, LEARNING_PATH_OPTIONS, SESSION_GOALS, STUDY_STYLES, childrenOf, descendantNodes, fallbackTaxonomy, filterLearningNodes, learningPathOption, nodeLabel, nodePathLabel, profileDisplay } from './src/learning.js';

const catalog = [
  { type: 'exam', title: 'JEE Main + Advanced', desc: 'Engineering entrance prep with a clear path from concepts to mock tests.', tags: ['Engineering', 'Physics', 'Chemistry', 'Maths'] },
  { type: 'exam', title: 'NEET-UG', desc: 'A focused space for medical aspirants building a steady daily rhythm.', tags: ['Medical', 'Biology', 'Chemistry', 'Physics'] },
  { type: 'exam', title: 'UPSC Civil Services', desc: 'Stay accountable through General Studies, optional subjects and revision.', tags: ['Government', 'GS', 'Current affairs'] },
  { type: 'degree', title: 'Computer Science & AI', desc: 'Deep work for builders learning systems, code and applied intelligence.', tags: ['Engineering', 'Coding', 'Data'] },
  { type: 'degree', title: 'MBBS foundations', desc: 'Anatomy, physiology, biochemistry and the subjects that make it stick.', tags: ['Medical', 'Anatomy', 'Physiology'] },
  { type: 'exam', title: 'GATE CSE', desc: 'A calm study lane for algorithms, OS, DBMS and problem solving.', tags: ['Engineering', 'CSE', 'Practice'] },
  { type: 'career', title: 'Banking & SSC', desc: 'Quant, reasoning, English and general awareness with consistent peers.', tags: ['Government', 'Quant', 'Reasoning'] },
  { type: 'degree', title: 'Commerce & Finance', desc: 'A shared desk for CA, CMA, BCom and finance learners.', tags: ['Commerce', 'CA', 'Accounts'] },
  { type: 'pathway', title: 'Research & PhD', desc: 'Find other researchers who understand long-form, independent work.', tags: ['Research', 'Writing', 'Deep work'] },
];
const BREAKS = { short: ['Short break', 10], long: ['Long break', 20], breakfast: ['Breakfast', 30], lunch: ['Lunch', 45], dinner: ['Dinner', 45], snack: ['Snack', 15], rest: ['Rest', 10], custom: ['Custom break', 20] };
const seed = { user: { name: 'Aarav Mehta', initials: 'AM', language: 'English', path: 'JEE Main + Advanced', mode: 'Focused pods' }, tasks: [{ id: 1, title: 'Physics: Electrostatics revision', meta: '45 min · Physics', period: 'today', done: true }, { id: 2, title: 'Solve 25 calculus problems', meta: '60 min · Mathematics', period: 'today', done: false }, { id: 3, title: 'Watch organic chemistry lecture', meta: '40 min · Chemistry', period: 'week', done: false }], sessions: [], streak: 0, joined: false, matched: false, room: false, pod: null, messages: [{ id: 1, name: 'Riya', text: 'Starting a focused block — good luck everyone!', me: false, reactions: {} }, { id: 2, name: 'You', text: 'Let’s get this session done.', me: true, reactions: {} }], privateMessages: {}, selectedMode: 'Random pod', selectedLanguage: 'English', matchingPreference: 'any', breakMode: 'short', timerSettings: { focus: 60, pomodoro: 25, shortBreak: 10, longBreak: 20, pomodoroIntervals: 4 }, taskPeriod: 'today', achievements: [] };
let state = { ...seed, ...(JSON.parse(localStorage.getItem('punkpod-state') || 'null') || {}) };
state.sessions ||= []; state.messages ||= []; state.privateMessages ||= {}; state.user ||= {}; state.tasks ||= []; state.tasks.forEach((task) => { task.period = task.period === 'this-week' ? 'week' : task.period === 'later' ? 'month' : (task.period || 'today'); }); const localTaskPositions = {}; state.tasks.forEach((task) => { const key = task.period || 'today'; if (Number.isFinite(task.position)) { localTaskPositions[key] = Math.max(localTaskPositions[key] ?? 0, task.position + 1); } else { task.position = localTaskPositions[key] ?? 0; localTaskPositions[key] += 1; } }); const savedTimerSettings = state.timerSettings || {}; const safeMinutes = (value, fallback) => Math.min(1440, Math.max(1, Math.round(Number(value) || fallback))); state.timerSettings = { focus: safeMinutes(savedTimerSettings.focus, 60), pomodoro: safeMinutes(savedTimerSettings.pomodoro, 25), shortBreak: safeMinutes(savedTimerSettings.shortBreak, 10), longBreak: safeMinutes(savedTimerSettings.longBreak, 20), pomodoroIntervals: Math.min(12, Math.max(1, Math.round(Number(savedTimerSettings.pomodoroIntervals) || 4))) }; state.taskPeriod = state.taskPeriod === 'this-week' ? 'week' : state.taskPeriod === 'later' ? 'month' : (state.taskPeriod || 'today'); state.achievements = Array.isArray(state.achievements) ? state.achievements : []; state.studyDays = Array.isArray(state.studyDays) ? state.studyDays : [];
state.learningProfiles = Array.isArray(state.learningProfiles) ? state.learningProfiles : [];
state.activeLearningProfileId ||= null;
state.taxonomy = Array.isArray(state.taxonomy) && state.taxonomy.length ? state.taxonomy : fallbackTaxonomy();
state.sessionLearningContext ||= null;
state.theme = state.theme === 'dark' ? 'dark' : 'light';
state.social ||= { friends: [], incoming: [], outgoing: [] };
state.myPods = Array.isArray(state.myPods) ? state.myPods : [];
state.friendPanelOpen = false;
state.friendChat = null;
function applyTheme() { document.documentElement.dataset.theme = state.theme; document.querySelectorAll('[data-action="theme"]').forEach((button) => { button.textContent = state.theme === 'dark' ? '☾' : '☼'; button.setAttribute('aria-label', state.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); }); }
function toggleTheme() { state.theme = state.theme === 'dark' ? 'light' : 'dark'; applyTheme(); save(); document.querySelectorAll('[data-action="theme"]').forEach((button) => { button.textContent = state.theme === 'dark' ? '☾' : '☼'; button.setAttribute('aria-label', state.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); }); }
applyTheme();
new MutationObserver(() => applyTheme()).observe(document.querySelector('#app'), { childList: true });
let timer = null; let syncTimer = null; let remaining = 60 * 60; let running = false; let timerKind = 'focus'; let timerStartedAt = null; let timerElapsed = 0; let continuousFocusSeconds = Number(localStorage.getItem('punkpod-continuous-focus-seconds') || 0); let focusReminderShown = localStorage.getItem('punkpod-focus-reminder-shown') === 'true'; let focusReminderLastShown = Number(localStorage.getItem('punkpod-focus-reminder-last') || 0);
const save = () => localStorage.setItem('punkpod-state', JSON.stringify(state));
const timerKey = 'punkpod-active-timer';
const timerDuration = (kind) => { const settings = state.timerSettings || {}; if (kind === 'focus') return Number(settings.focus || 60) * 60; if (kind === 'pomodoro') return Number(settings.pomodoro || 25) * 60; if (kind === 'short') return Number(settings.shortBreak || BREAKS.short[1] || 10) * 60; if (kind === 'long') return Number(settings.longBreak || BREAKS.long[1] || 20) * 60; return (Number(BREAKS[kind]?.[1]) || 20) * 60; };
const saveTimer = () => localStorage.setItem(timerKey, JSON.stringify({ kind: timerKind, remaining, running, startedAt: timerStartedAt, elapsedSeconds: timerElapsed, savedAt: Date.now() }));
const clearTimerState = () => { localStorage.removeItem(timerKey); timerStartedAt = null; timerElapsed = 0; };
const saveFocusReminderState = () => { localStorage.setItem('punkpod-continuous-focus-seconds', String(continuousFocusSeconds)); localStorage.setItem('punkpod-focus-reminder-shown', String(focusReminderShown)); localStorage.setItem('punkpod-focus-reminder-last', String(focusReminderLastShown)); };
const focusReminderMessages = ["You've been focusing for an hour. Give your eyes a little rest.", 'Relax your shoulders, gently move your neck, and take a few deep breaths.', 'Stand up, stretch, drink some water, and come back refreshed.', 'Small breaks can help you return with a clearer mind.'];
function closeFocusReminder() { document.querySelector('[data-focus-reminder]')?.remove(); }
function showFocusReminder() { if (document.querySelector('[data-focus-reminder]')) return; focusReminderShown = true; focusReminderLastShown = continuousFocusSeconds; saveFocusReminderState(); const message = focusReminderMessages[Math.floor(Math.random() * focusReminderMessages.length)]; const modal = document.createElement('div'); modal.className = 'focus-reminder'; modal.dataset.focusReminder = 'true'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-labelledby', 'focus-reminder-title'); modal.innerHTML = `<div class="focus-reminder-card"><div class="eyebrow"><i></i> Wellness check-in</div><h2 id="focus-reminder-title">A small reset can help.</h2><p>${esc(message)}</p><div class="focus-reminder-actions"><button class="btn btn-blue" data-reminder="break">Take a break</button><button class="btn btn-soft" data-reminder="later">Remind me later</button><button class="btn btn-ghost" data-reminder="dismiss">Dismiss</button></div></div>`; document.body.append(modal); modal.addEventListener('click', (event) => { const action = event.target.closest?.('[data-reminder]')?.dataset.reminder; if (!action) return; if (action === 'break') { closeFocusReminder(); setTimerMode('short'); toast('Short break selected. Start it when you are ready.'); } else if (action === 'later') { focusReminderLastShown = continuousFocusSeconds; saveFocusReminderState(); closeFocusReminder(); toast('I’ll remind you again after a little more focus.'); } else { closeFocusReminder(); toast('Reminder dismissed for this focus interval.'); } }); }
function maybeShowFocusReminder() { if (continuousFocusSeconds < 60 * 60) return; if (!focusReminderShown || continuousFocusSeconds - focusReminderLastShown >= 15 * 60) showFocusReminder(); }
function restoreTimer() { try { const saved = JSON.parse(localStorage.getItem(timerKey) || 'null'); if (!saved || (!BREAKS[saved.kind] && !['focus', 'pomodoro'].includes(saved.kind))) return; timerKind = saved.kind; state.breakMode = timerKind === 'focus' || timerKind === 'pomodoro' ? state.breakMode : timerKind; remaining = Math.max(0, Number(saved.remaining) || timerDuration(timerKind)); timerElapsed = Math.max(0, Number(saved.elapsedSeconds) || 0); timerStartedAt = saved.startedAt || null; running = Boolean(saved.running); if (running) { const elapsed = Math.max(0, Math.floor((Date.now() - Number(saved.savedAt || Date.now())) / 1000)); remaining = Math.max(0, remaining - elapsed); timerElapsed += elapsed; if (timerKind === 'focus' || timerKind === 'pomodoro') { continuousFocusSeconds += elapsed; saveFocusReminderState(); maybeShowFocusReminder(); } if (!remaining) completeTimer(); else startTimer(); } } catch { clearTimerState(); } }
restoreTimer(); if (!localStorage.getItem(timerKey)) remaining = timerDuration(timerKind);
window.addEventListener('beforeunload', saveTimer);
window.addEventListener('pagehide', saveTimer);
document.addEventListener('click', (event) => { const button = event.target.closest?.('[data-action]'); const type = button?.dataset.action; if (!['start-timer', 'pause', 'reset-timer', 'finish-timer', 'skip-timer'].includes(type)) return; event.stopImmediatePropagation(); if (type === 'start-timer') startTimer(); else if (type === 'pause') pauseTimer(); else if (type === 'reset-timer') resetTimer(); else if (type === 'finish-timer') finishTimer(); else skipTimer(); }, true);
document.addEventListener('click', (event) => { const saveButton = event.target.closest?.('[data-action="save-timer-settings"]'); const resetButton = event.target.closest?.('[data-action="reset-timer-settings"]'); if (!saveButton && !resetButton) return; event.preventDefault(); event.stopImmediatePropagation(); if (resetButton) resetTimerSettings(); else saveTimerSettings(); }, true);
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
const requestHeaders = (overrides = {}) => { const headers = { ...(!state.authenticated ? { 'X-User-Id': state.user?.id || 'demo-user', 'X-Demo-Auth': 'true' } : {}), ...(state.csrfToken ? { 'X-CSRF-Token': state.csrfToken } : {}) }; for (const [key, value] of Object.entries(overrides || {})) { for (const existing of Object.keys(headers)) if (existing.toLowerCase() === key.toLowerCase()) delete headers[existing]; headers[key] = value; } return headers; };
const api = async (path, options = {}) => {
  try {
    const { headers, ...requestOptions } = options;
    const mergedHeaders = requestHeaders(headers || {});
    const headerKeys = Object.keys(mergedHeaders).map((key) => key.toLowerCase());
    if (requestOptions.body === undefined || requestOptions.body === null) {
      for (const key of Object.keys(mergedHeaders)) if (key.toLowerCase() === 'content-type') delete mergedHeaders[key];
    } else if (!headerKeys.includes('content-type')) {
      mergedHeaders['Content-Type'] = 'application/json';
    }
    const method = String(requestOptions.method || 'GET').toUpperCase();
    const activityWrite = (method === 'POST' && (path === '/tasks' || path === '/focus-sessions'))
      || ((method === 'PATCH' || method === 'PUT' || method === 'DELETE') && path.startsWith('/tasks/'));
    const response = await fetch(`${window.PUNKPOD_API_URL || '/api/v1'}${path}`, { credentials: 'include', ...requestOptions, headers: mergedHeaders });
    const body = response.ok ? await response.json() : null;
    if (body?.csrfToken) { state.csrfToken = body.csrfToken; save(); }
    if (body && activityWrite) queueMicrotask(() => { void refreshRemoteStatsAfterActivity(); });
    return body;
  } catch { return null; }
};
const podCapacityLabel = (pod) => pod ? `${Number(pod.memberCount ?? 0)} of ${Number(pod.capacity ?? 0)} seats` : (state.matched ? '0 of 6 seats' : '0 of 128 seats');
function podSubjectLabel(pod) { const node = pod?.subject || learningNode(pod?.primarySubjectId) || learningNode(state.sessionLearningContext?.subjectNodeId); return nodeLabel(node) || ''; }
function podMetaHtml(pod) { if (!pod) return 'Commons capacity: 128 seats'; const parts = []; const subject = podSubjectLabel(pod); if (subject) parts.push(`Subject: <b>${esc(subject)}</b>`); const language = pod.language || state.user.language; if (language) parts.push(esc(language)); if (pod.invitationCode) parts.push(`Invite code: <b>${esc(pod.invitationCode)}</b>`); return parts.join(' · ') || esc(pod.learningPath || state.user.path || 'Study room'); }
function renderRoomMembers(members) {
  const rows = Array.isArray(members) ? members : [];
  const social = state.social || { friends: [], incoming: [], outgoing: [] };
  const friends = new Set((social.friends || []).map((friend) => String(friend.id)));
  const incomingFrom = new Map((social.incoming || []).map((item) => [String(item.userId), item.invitationId]));
  const outgoingTo = new Set((social.outgoing || []).map((item) => String(item.userId)));
  const meId = String(state.user?.id || 'demo-user');
  return rows.map((member) => {
    const name = String(member?.name || member?.displayName || 'Member');
    const memberId = String(member?.id || '');
    const initials = name.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || '?';
    const me = memberId === meId;
    let actionHtml = '';
    if (!me && memberId && state.authenticated) {
      if (friends.has(memberId)) actionHtml = `<button type="button" class="room-member-action" data-friend-chat="${esc(memberId)}">Message</button>`;
      else if (incomingFrom.has(memberId)) actionHtml = `<button type="button" class="room-member-action" data-friend-accept="${esc(incomingFrom.get(memberId))}">Accept friend</button>`;
      else if (outgoingTo.has(memberId)) actionHtml = '<span class="room-member-note">Request sent</span>';
      else actionHtml = `<button type="button" class="room-member-action" data-friend-request="${esc(memberId)}">Add friend</button>`;
    }
    return `<span class="room-member${me ? ' me' : ''}"><i aria-hidden="true">${esc(initials)}</i><span class="room-member-name">${esc(me ? `${name} (you)` : name)}</span>${actionHtml}</span>`;
  }).join('');
}
function tidyPathText(text) { const parts = String(text || '').split(' · ').map((part) => part.trim()).filter(Boolean); const out = []; for (const part of parts) { const prev = out[out.length - 1]; if (prev && (prev === part || prev.includes(part))) continue; out.push(part); } return out.join(' · '); }
function scrollChatToEnd() { const list = document.querySelector('.chat-list'); if (list) list.scrollTop = list.scrollHeight; }
function applyPodDetails(pod) { if (!pod?.id) return; state.pod = { ...(state.pod || {}), ...pod }; state.sessionLearningContext = { ...(state.sessionLearningContext || {}), profileId: pod.learningProfileId || state.sessionLearningContext?.profileId || null, subjectNodeId: pod.primarySubjectId || state.sessionLearningContext?.subjectNodeId || null, language: pod.language || state.user.language, studyStyle: pod.studyStyle || state.sessionLearningContext?.studyStyle, sessionGoal: pod.sessionGoal || state.sessionLearningContext?.sessionGoal }; save(); const meta = document.querySelector('[data-pod-meta]'); if (meta) meta.innerHTML = podMetaHtml(state.pod); const memberList = document.querySelector('[data-room-members]'); if (memberList) memberList.innerHTML = renderRoomMembers(state.pod?.members); const occupancy = document.querySelector('[data-pod-occupancy]'); if (occupancy) occupancy.textContent = podCapacityLabel(pod); enhanceRoomLearningContext(); }
async function syncPodDetails() { if (!state.pod?.id) return null; const pod = await api(`/pods/${encodeURIComponent(state.pod.id)}`); if (pod) { applyPodDetails(pod); if (state.room) enhanceStudyMediaControl(); } return pod; }
const toast = (message, kind = 'success') => { const region = document.querySelector('#toast-region'); if (!region) return; const el = document.createElement('div'); el.className = `toast ${kind}`; el.textContent = message; region.append(el); setTimeout(() => el.remove(), 3000); };
function currentLearningProfile() {
  return state.learningProfiles.find((profile) => profile.id === state.activeLearningProfileId)
    || state.learningProfiles.find((profile) => profile.isDefault)
    || state.learningProfiles[0]
    || null;
}
function learningNode(id) { return state.taxonomy.find((node) => String(node.id) === String(id) || String(node.slug) === String(id)) || null; }
function learningNodesForFamily(familyId) {
  const option = learningPathOption(familyId);
  return option.categories.map((id) => learningNode(id)).filter(Boolean);
}
function taxonomySubjectOptions(parentId) {
  const branch = descendantNodes(state.taxonomy, parentId);
  const direct = state.taxonomy.filter((node) => node.id === parentId);
  return [...direct, ...branch].filter((node, index, list) => list.findIndex((item) => item.id === node.id) === index);
}
function learningProfileNeedsOnboarding() { return !state.learningProfiles.length || state.learningProfiles.some((profile) => !profile.onboardingComplete); }
function learningProfileSummary(profile = currentLearningProfile()) { return profile ? profileDisplay(profile) : 'No learning profile yet'; }
async function syncTaxonomy() {
  const result = await api('/taxonomy?limit=500');
  if (Array.isArray(result?.nodes) && result.nodes.length) { state.taxonomy = result.nodes; save(); }
  return state.taxonomy;
}
async function syncLearningProfiles() {
  const result = await api('/learning-profiles');
  if (!Array.isArray(result?.profiles)) return state.learningProfiles;
  state.learningProfiles = result.profiles;
  state.activeLearningProfileId = result.defaultProfileId || state.activeLearningProfileId || result.profiles[0]?.id || null;
  const profile = currentLearningProfile();
  if (profile) {
    state.user.language = profile.languagePreferences?.[0] || state.user.language;
    state.user.path = learningProfileSummary(profile);
    state.user.learningProfileId = profile.id;
  }
  save();
  return state.learningProfiles;
}
function nodeOptionsHtml(nodes, selectedId = '', emptyLabel = 'Choose an option') {
  const options = nodes.filter(Boolean).map((node) => `<option value="${esc(node.id)}" ${String(node.id) === String(selectedId) ? 'selected' : ''}>${esc(nodePathLabel(node))}</option>`).join('');
  return `<option value="">${esc(emptyLabel)}</option>${options}`;
}
function familyOptionsHtml(selectedId = '') {
  return LEARNING_PATH_OPTIONS.map((option) => `<button type="button" class="learning-path-card ${option.id === selectedId ? 'selected' : ''}" data-wizard-family="${esc(option.id)}" aria-pressed="${option.id === selectedId}"><span class="learning-path-icon">${option.icon || '✦'}</span><span><strong>${esc(option.label)}</strong><small>${esc(option.description)}</small></span><b aria-hidden="true">✓</b></button>`).join('');
}
function wizardDraftFromProfile(profile) {
  const pathwayId = profile?.pathway?.id || '';
  const family = LEARNING_PATH_OPTIONS.find((option) => option.categories.includes(pathwayId))?.id || '';
  const savedDraft = state.learningWizardDraft && state.learningWizardDraft.profileId === (profile?.id || null) ? state.learningWizardDraft : {};
  const draft = {
    profileName: profile?.profileName || '',
    pathFamily: family,
    pathwayNodeId: pathwayId,
    programmeNodeId: profile?.programme?.id || '',
    stageNodeId: profile?.stage?.id || '',
    specialisationNodeId: profile?.specialisation?.id || '',
    primarySubjectId: profile?.primarySubject?.id || '',
    interestNodeIds: profile?.interestNodeIds || profile?.interests?.map((node) => node.id) || [],
    languagePreferences: profile?.languagePreferences || ['English'],
    studyStyle: profile?.studyStyle || 'quiet-co-study',
    sessionGoal: profile?.sessionGoal || 'quiet co-study',
    academicYear: profile?.academicYear || '',
    academicTerm: profile?.academicTerm || '',
    selectedStudyNodeId: profile?.specialisation?.id || profile?.programme?.id || profile?.stage?.id || profile?.primarySubject?.id || '',
    customProgramme: profile?.metadata?.customProgrammeName || '',
    board: profile?.metadata?.board || '',
    stream: profile?.metadata?.stream || '',
    additionalGoals: profile?.metadata?.additionalGoals || [],
    search: '',
    ...savedDraft,
  };
  if (!draft.languagePreferences?.length) draft.languagePreferences = ['English'];
  return draft;
}
const WIZARD_CANDIDATE_TYPES = new Set(['qualification', 'branch', 'specialisation', 'field', 'examination', 'examination-path', 'examination-stage', 'skill', 'certification', 'research-area', 'research-path', 'programme', 'subject']);
function wizardFamilyRoots(familyId) { return learningPathOption(familyId).categories.map((id) => learningNode(id)).filter(Boolean); }
function wizardFamilyNodes(familyId, query = '') {
  const roots = wizardFamilyRoots(familyId);
  const includeAcademicStructure = familyId === 'school' || familyId === 'higher-secondary';
  const nodes = roots.flatMap((root) => [root, ...descendantNodes(state.taxonomy, root.id)]);
  const unique = nodes.filter((node, index, list) => list.findIndex((item) => item.id === node.id) === index);
  const candidates = unique.filter((node) => !roots.some((root) => root.id === node.id) && (WIZARD_CANDIDATE_TYPES.has(node.entityType) || (includeAcademicStructure && ['academic-stage', 'stream', 'curriculum'].includes(node.entityType))));
  return filterLearningNodes(candidates, query).sort((a, b) => nodeLabel(a).localeCompare(nodeLabel(b)));
}
function wizardRootForNode(node, familyId) {
  const roots = wizardFamilyRoots(familyId);
  return roots.find((root) => root.id === node?.id || node?.path?.some((item) => item.id === root.id)) || roots[0] || null;
}
function wizardSelectedNode(draft) { return learningNode(draft.selectedStudyNodeId) || learningNode(draft.specialisationNodeId) || learningNode(draft.programmeNodeId) || learningNode(draft.stageNodeId); }
function wizardProgrammeChoices(draft) {
  const selected = wizardSelectedNode(draft);
  const root = wizardRootForNode(selected, draft.pathFamily);
  return root ? childrenOf(state.taxonomy, root.id).filter((node) => node.entityType === 'qualification') : [];
}
function wizardSubjectNodes(draft) {
  const selected = wizardSelectedNode(draft);
  const roots = wizardFamilyRoots(draft.pathFamily);
  const related = selected ? descendantNodes(state.taxonomy, selected.id) : [];
  const familySubjects = selected ? [] : roots.flatMap((root) => descendantNodes(state.taxonomy, root.id));
  const candidates = [selected, ...related, ...familySubjects].filter((node) => node && ['subject', 'topic', 'paper', 'examination-subject', 'field', 'skill', 'branch', 'specialisation'].includes(node.entityType));
  return candidates.filter((node, index, list) => list.findIndex((item) => item.id === node.id) === index).sort((a, b) => nodeLabel(a).localeCompare(nodeLabel(b)));
}
function wizardSelectStudyNode(draft, node) {
  const root = wizardRootForNode(node, draft.pathFamily);
  draft.selectedStudyNodeId = node.id;
  draft.pathwayNodeId = root?.id || node.parentId || node.id;
  draft.programmeNodeId = '';
  draft.stageNodeId = '';
  draft.specialisationNodeId = '';
  draft.primarySubjectId = ['subject', 'topic', 'paper', 'examination-subject', 'skill', 'branch', 'specialisation', 'field'].includes(node.entityType) ? (['subject', 'topic', 'paper', 'examination-subject', 'skill'].includes(node.entityType) ? node.id : '') : '';
  if (['qualification', 'examination', 'examination-path', 'examination-stage', 'certification', 'research-area', 'research-path', 'programme'].includes(node.entityType)) draft.programmeNodeId = node.id;
  else if (['branch', 'specialisation', 'field'].includes(node.entityType)) draft.specialisationNodeId = node.id;
  else if (['academic-stage', 'stream', 'curriculum'].includes(node.entityType)) draft.stageNodeId = node.id;
  const qualification = (node.path || []).slice().reverse().find((item) => item.entityType === 'qualification');
  if (qualification && !draft.programmeNodeId) draft.programmeNodeId = qualification.id;
}
function learningProfilePayload(draft) {
  return {
    profileName: draft.profileName || 'My learning profile',
    pathwayNodeId: draft.pathwayNodeId,
    programmeNodeId: draft.programmeNodeId || null,
    stageNodeId: draft.stageNodeId || null,
    specialisationNodeId: draft.specialisationNodeId || null,
    primarySubjectId: draft.primarySubjectId || (draft.selectedStudyNodeId && draft.selectedStudyNodeId !== 'custom' ? draft.selectedStudyNodeId : draft.pathwayNodeId),
    interestNodeIds: draft.interestNodeIds,
    languagePreferences: draft.languagePreferences,
    studyStyle: draft.studyStyle,
    sessionGoal: draft.sessionGoal,
    academicYear: draft.academicYear || null,
    academicTerm: draft.academicTerm || null,
    metadata: { pathFamily: draft.pathFamily, customProgrammeName: draft.customProgramme || null, board: draft.board || null, stream: draft.stream || null, additionalGoals: draft.additionalGoals || [], selectedStudyName: nodeLabel(wizardSelectedNode(draft)) || null },
  };
}
function localLearningProfile(draft, existing) {
  const node = (id) => learningNode(id);
  return {
    id: existing?.id || `local-profile-${Date.now()}`,
    profileName: draft.profileName || 'My learning profile',
    isDefault: existing?.isDefault ?? state.learningProfiles.length === 0,
    onboardingComplete: true,
    pathway: node(draft.pathwayNodeId),
    programme: node(draft.programmeNodeId),
    stage: node(draft.stageNodeId),
    specialisation: node(draft.specialisationNodeId),
    primarySubject: node(draft.primarySubjectId || (draft.selectedStudyNodeId && draft.selectedStudyNodeId !== 'custom' ? draft.selectedStudyNodeId : draft.pathwayNodeId)),
    interests: draft.interestNodeIds.map((id) => node(id)).filter(Boolean),
    interestNodeIds: draft.interestNodeIds,
    languagePreferences: draft.languagePreferences,
    studyStyle: draft.studyStyle,
    sessionGoal: draft.sessionGoal,
    academicYear: draft.academicYear || null,
    academicTerm: draft.academicTerm || null,
    metadata: { pathFamily: draft.pathFamily, customProgrammeName: draft.customProgramme || null, board: draft.board || null, stream: draft.stream || null, additionalGoals: draft.additionalGoals || [], selectedStudyName: nodeLabel(wizardSelectedNode(draft)) || null },
  };
}
async function saveLearningProfileDraft(draft, existing, modal, afterSave = 'dashboard') {
  const payload = learningProfilePayload(draft);
  if (!payload.pathwayNodeId || !payload.primarySubjectId) { toast('Choose a learning path and one primary subject.', 'warning'); return false; }
  const saved = await api(existing?.id && !String(existing.id).startsWith('local-') ? `/learning-profiles/${encodeURIComponent(existing.id)}` : '/learning-profiles', { method: existing?.id && !String(existing.id).startsWith('local-') ? 'PUT' : 'POST', body: JSON.stringify(payload) });
  if (saved?.id) {
    await syncLearningProfiles();
    state.activeLearningProfileId = saved.id;
    toast(existing ? 'Learning profile updated.' : 'Learning profile saved.');
  } else {
    const profile = localLearningProfile(draft, existing);
    state.learningProfiles = existing ? state.learningProfiles.map((item) => item.id === existing.id ? profile : item) : [...state.learningProfiles, profile];
    if (!state.activeLearningProfileId || profile.isDefault) state.activeLearningProfileId = profile.id;
    toast('Learning profile saved in this browser; server sync is unavailable.', 'warning');
  }
  const profile = currentLearningProfile();
  if (profile) { state.user.language = profile.languagePreferences?.[0] || state.user.language; state.user.path = learningProfileSummary(profile); state.user.learningProfileId = profile.id; }
  state.learningWizardDraft = null;
  save();
  modal?.remove();
  mountApp(afterSave);
  return true;
}
function renderWizardSubjects(modal, draft) {
  const programme = draft.specialisationNodeId || draft.programmeNodeId || draft.pathwayNodeId;
  let options = filterLearningNodes(taxonomySubjectOptions(programme), draft.search).filter((node) => !['field', 'curriculum', 'qualification', 'academic-stage', 'stream', 'branch', 'specialisation'].includes(node.entityType));
  if (!options.length && programme !== draft.pathwayNodeId) options = filterLearningNodes(taxonomySubjectOptions(draft.pathwayNodeId), draft.search).filter((node) => !['field', 'curriculum', 'qualification', 'academic-stage', 'stream', 'branch', 'specialisation'].includes(node.entityType));
  const select = modal.querySelector('#wizard-primary-subject');
  const interests = modal.querySelector('#wizard-interest-subjects');
  if (select) select.innerHTML = nodeOptionsHtml(options, draft.primarySubjectId, 'Choose your primary subject or focus');
  if (interests) interests.innerHTML = options.filter((node) => node.id !== draft.primarySubjectId).map((node) => `<option value="${esc(node.id)}" ${draft.interestNodeIds.includes(node.id) ? 'selected' : ''}>${esc(nodePathLabel(node))}</option>`).join('');
}
function openLearningWizard({ profile = null, afterSave = 'dashboard', force = false } = {}) {
  const draft = wizardDraftFromProfile(profile);
  let step = 0;
  const body = '<div data-learning-wizard-body></div>';
  const modal = openDialog(profile ? 'Edit learning profile' : 'Set up your learning profile', body, '<button class="btn btn-ghost" data-wizard-back>Back</button><button class="btn btn-blue" data-wizard-next>Next</button>');
  const wizardDialog = modal.querySelector('.app-dialog');
  wizardDialog?.classList.add('wizard-dialog');
  const wizardSteps = 5;
  const wizardProgress = document.createElement('div');
  wizardProgress.className = 'wizard-progress';
  wizardProgress.innerHTML = `<div class="wizard-dots" role="progressbar" aria-valuemin="1" aria-valuemax="${wizardSteps}" aria-valuenow="1" aria-label="Learning profile setup progress">${Array.from({ length: wizardSteps }, () => '<i class="wizard-dot" aria-hidden="true"></i>').join('')}</div>`;
  wizardDialog?.querySelector('h2')?.insertAdjacentElement('afterend', wizardProgress);
  const bodyRoot = modal.querySelector('[data-learning-wizard-body]');
  bodyRoot?.parentElement?.classList.add('wizard-body');
  const back = modal.querySelector('[data-wizard-back]');
  const next = modal.querySelector('[data-wizard-next]');
  const collect = () => {
    draft.profileName = modal.querySelector('#wizard-profile-name')?.value?.trim() || draft.profileName;
    draft.programmeNodeId = modal.querySelector('#wizard-programme')?.value || draft.programmeNodeId;
    draft.stageNodeId = modal.querySelector('#wizard-stage')?.value || modal.querySelector('#wizard-academic-year')?.value || draft.stageNodeId;
    draft.academicYear = modal.querySelector('#wizard-academic-year')?.value?.trim() || draft.academicYear;
    draft.academicTerm = modal.querySelector('#wizard-academic-term')?.value?.trim() || draft.academicTerm;
    draft.board = modal.querySelector('#wizard-board')?.value?.trim() || draft.board;
    draft.stream = modal.querySelector('#wizard-stream')?.value || draft.stream;
    draft.primarySubjectId = modal.querySelector('#wizard-primary-subject')?.value || draft.primarySubjectId;
    const interestSelect = modal.querySelector('#wizard-interest-subjects');
    if (interestSelect) draft.interestNodeIds = [...interestSelect.selectedOptions].map((option) => option.value);
    const languageInputs = [...modal.querySelectorAll('[data-wizard-language]')];
    if (languageInputs.length) draft.languagePreferences = languageInputs.filter((input) => input.checked).map((input) => input.value);
    draft.studyStyle = modal.querySelector('#wizard-study-style')?.value || draft.studyStyle;
    draft.sessionGoal = modal.querySelector('#wizard-session-goal')?.value || draft.sessionGoal;
    const additionalGoalInputs = [...modal.querySelectorAll('[data-wizard-additional-goal]')];
    if (additionalGoalInputs.length) draft.additionalGoals = additionalGoalInputs.filter((input) => input.checked).map((input) => input.value);
    draft.customProgramme = modal.querySelector('#wizard-custom-programme')?.value?.trim() || draft.customProgramme;
  };
  const render = () => {
    state.learningWizardDraft = { ...draft, profileId: profile?.id || null };
    save();
    const family = learningPathOption(draft.pathFamily);
    const selected = wizardSelectedNode(draft);
    const selectedLabel = draft.customProgramme || nodeLabel(selected) || 'your learning focus';
    const candidates = wizardFamilyNodes(draft.pathFamily, draft.search);
    const programmeChoices = wizardProgrammeChoices(draft);
    const subjectNodes = wizardSubjectNodes(draft).filter((node) => !draft.search || filterLearningNodes([node], draft.search).length);
    const selectedPathway = learningNode(draft.pathwayNodeId);
    const isSchool = draft.pathFamily === 'school';
    const isHigher = draft.pathFamily === 'higher-secondary';
    const academicPath = ['degree-diploma', 'professional'].includes(draft.pathFamily);
    const stageOptions = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Other / not applicable'];
    const stepCopy = [
      `<div class="wizard-step"><div class="wizard-kicker">Step 1 of 5</div><h3>What are you studying or learning?</h3><p class="wizard-help">Choose the path that feels closest. We’ll keep the next choices simple.</p><div class="learning-path-grid">${familyOptionsHtml(draft.pathFamily)}</div></div>`,
      `<div class="wizard-step"><div class="wizard-kicker">Step 2 of 5 · ${esc(family.label || 'Learning path')}</div><h3>What are you studying?</h3><p class="wizard-help">Search for the course, branch, examination or skill by its familiar name.</p><div class="wizard-search"><span aria-hidden="true">⌕</span><input class="input" id="wizard-category-search" placeholder="Search courses, branches, exams or skills…" value="${esc(draft.search)}" aria-label="Search courses, branches, exams or skills"></div><div class="wizard-results" data-wizard-categories role="listbox" aria-label="Course choices">${candidates.length ? candidates.map((node) => `<button type="button" class="wizard-result ${node.id === draft.selectedStudyNodeId ? 'selected' : ''}" data-wizard-study="${esc(node.id)}" role="option" aria-selected="${node.id === draft.selectedStudyNodeId}"><span><strong>${esc(nodeLabel(node))}</strong><small>${esc(node.entityType === 'qualification' ? 'Programme' : node.entityType === 'branch' ? 'Branch' : node.entityType === 'examination' ? 'Examination' : node.entityType === 'skill' ? 'Skill' : 'Learning option')}</small></span><b aria-hidden="true">${node.id === draft.selectedStudyNodeId ? '✓' : '›'}</b></button>`).join('') : '<div class="wizard-empty"><strong>No exact match yet</strong><span>Use “Other / Not listed” to keep your own programme name.</span></div>'}</div><button type="button" class="wizard-other" data-wizard-custom>＋ Other / Not listed</button><div class="wizard-custom-field ${draft.customProgramme ? '' : 'hidden'}"><label for="wizard-custom-programme">Your programme or learning goal</label><input id="wizard-custom-programme" class="input" value="${esc(draft.customProgramme)}" placeholder="Type the name you use for it"></div><button type="button" class="btn btn-ghost wizard-request" data-request-taxonomy>Can’t find a catalogue entry?</button></div>`,
      `<div class="wizard-step"><div class="wizard-kicker">Step 3 of 5 · Your current context</div><h3>What applies to ${esc(selectedLabel)}?</h3><p class="wizard-help">Add only the academic detail that helps. You can leave fields blank when they do not fit.</p><div class="wizard-selection"><span class="learning-path-icon">${family.icon || '✦'}</span><div><strong>${esc(selectedLabel)}</strong><small>${esc(selectedPathway ? nodeLabel(selectedPathway) : family.label || '')}</small></div></div><div class="form-grid wizard-detail-grid">${isSchool ? `<div class="form-field"><label for="wizard-board">Board <em>optional</em></label><input id="wizard-board" class="input" value="${esc(draft.board)}" placeholder="CBSE, CISCE, state board or NIOS"></div><div class="form-field"><label for="wizard-academic-year">Class or stage <em>optional</em></label><select id="wizard-academic-year" class="select"><option value="">Choose class or stage</option>${['Class 1–5', 'Class 6–8', 'Class 9–10', 'Class 11–12', 'Other'].map((value) => `<option value="${esc(value)}" ${draft.academicYear === value || draft.stageNodeId === value ? 'selected' : ''}>${esc(value)}</option>`).join('')}</select></div>` : isHigher ? `<div class="form-field"><label for="wizard-board">Board <em>optional</em></label><input id="wizard-board" class="input" value="${esc(draft.board)}" placeholder="CBSE, CISCE, state board or NIOS"></div><div class="form-field"><label for="wizard-stream">Stream <em>optional</em></label><select id="wizard-stream" class="select"><option value="">Choose stream</option>${['PCM', 'PCB', 'PCMB', 'Commerce', 'Humanities / Arts', 'Vocational'].map((value) => `<option value="${esc(value)}" ${draft.stream === value ? 'selected' : ''}>${esc(value)}</option>`).join('')}</select></div>` : academicPath ? `<div class="form-field"><label for="wizard-academic-year">Current year <em>optional</em></label><select id="wizard-academic-year" class="select"><option value="">Choose current year</option>${stageOptions.map((value) => `<option value="${esc(value)}" ${draft.academicYear === value ? 'selected' : ''}>${esc(value)}</option>`).join('')}</select></div><div class="form-field"><label for="wizard-academic-term">Semester <em>optional</em></label><select id="wizard-academic-term" class="select"><option value="">Choose semester</option>${['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8', 'Not applicable'].map((value) => `<option value="${esc(value)}" ${draft.academicTerm === value ? 'selected' : ''}>${esc(value)}</option>`).join('')}</select></div>` : `<div class="wizard-context-note"><span>✓</span><div><strong>No academic year needed</strong><p>This path is described by its programme and goal.</p></div></div>`}${programmeChoices.length && ['branch', 'specialisation', 'field'].includes(selected?.entityType) ? `<div class="form-field full"><label for="wizard-programme">Degree or diploma <em>optional</em></label><select id="wizard-programme" class="select"><option value="">Choose if useful</option>${programmeChoices.map((node) => `<option value="${esc(node.id)}" ${node.id === draft.programmeNodeId ? 'selected' : ''}>${esc(nodeLabel(node))}</option>`).join('')}</select></div>` : ''}</div></div>`,
      `<div class="wizard-step"><div class="wizard-kicker">Step 4 of 5 · Your focus</div><h3>What are you working towards?</h3><p class="wizard-help">Your course and your goal are different. Choose the goal for this profile, then add the subject you want to study with others.</p><div class="form-grid wizard-goal-grid"><div class="form-field"><label for="wizard-session-goal">Primary goal</label><select id="wizard-session-goal" class="select">${SESSION_GOALS.map(([value, label]) => `<option value="${esc(value)}" ${draft.sessionGoal === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></div><div class="form-field"><label>Additional goals <em>optional</em></label><div class="wizard-check-list">${[['coursework', 'Current coursework'], ['exams', 'Semester or final examinations'], ['entrance', 'Entrance or competitive examinations'], ['placements', 'Placements and job preparation'], ['certification', 'Professional certifications'], ['research', 'Research or projects'], ['skill', 'Learning a specific skill']].map(([value, label]) => `<label><input type="checkbox" data-wizard-additional-goal value="${value}" ${draft.additionalGoals.includes(value) ? 'checked' : ''}>${label}</label>`).join('')}</div></div></div><div class="wizard-search"><span aria-hidden="true">⌕</span><input class="input" id="wizard-subject-search" placeholder="Search subjects, papers or topics…" value="${esc(draft.search)}" aria-label="Search subjects, papers or topics"></div><div class="form-grid"><div class="form-field"><label for="wizard-primary-subject">Subject or focus</label><select id="wizard-primary-subject" class="select">${nodeOptionsHtml(subjectNodes, draft.primarySubjectId, 'Choose a subject or use your selected course')}</select></div><div class="form-field"><label for="wizard-interest-subjects">Additional subjects <em>optional</em></label><select id="wizard-interest-subjects" class="select" multiple size="5">${subjectNodes.filter((node) => node.id !== draft.primarySubjectId).map((node) => `<option value="${esc(node.id)}" ${draft.interestNodeIds.includes(node.id) ? 'selected' : ''}>${esc(nodeLabel(node))}</option>`).join('')}</select></div></div></div>`,
      `<div class="wizard-step"><div class="wizard-kicker">Step 5 of 5 · Preferences</div><h3>Make your profile yours</h3><p class="wizard-help">These preferences shape recommendations and can be changed later.</p><div class="form-field"><label for="wizard-profile-name">Profile name <em>optional</em></label><input id="wizard-profile-name" class="input" value="${esc(draft.profileName)}" placeholder="For example: B.Tech CSE focus"></div><div class="form-field"><label>Preferred language(s)</label><div class="tag-row wizard-language-list">${LEARNING_LANGUAGES.map((language) => `<label class="pill"><input type="checkbox" data-wizard-language value="${esc(language)}" ${draft.languagePreferences.includes(language) ? 'checked' : ''}> ${esc(language)}</label>`).join('')}</div></div><div class="form-grid"><div class="form-field"><label for="wizard-study-style">Study style</label><select id="wizard-study-style" class="select">${STUDY_STYLES.map(([value, label]) => `<option value="${esc(value)}" ${draft.studyStyle === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></div><div class="form-field"><label for="wizard-session-goal-summary">Primary goal</label><input id="wizard-session-goal-summary" class="input" value="${esc(SESSION_GOALS.find(([value]) => value === draft.sessionGoal)?.[1] || draft.sessionGoal)}" readonly></div></div><div class="wizard-summary"><span class="learning-path-icon">✦</span><div><strong>${esc(selectedLabel)}</strong><small>${esc(family.label || '')} · ${esc(draft.languagePreferences[0] || 'English')}</small></div></div></div>`,
    ][step];
    const refocus = bodyRoot.contains(document.activeElement);
    bodyRoot.innerHTML = stepCopy;
    back.hidden = step === 0;
    next.textContent = step === 4 ? 'Save profile' : 'Continue';
    const dots = [...wizardProgress.querySelectorAll('.wizard-dot')];
    dots.forEach((dot, index) => { dot.classList.toggle('done', index < step); dot.classList.toggle('current', index === step); });
    const dotsBar = wizardProgress.querySelector('.wizard-dots');
    dotsBar?.setAttribute('aria-valuenow', String(step + 1));
    dotsBar?.setAttribute('aria-valuetext', `Step ${step + 1} of ${dots.length}`);
    if (refocus) (dialogFocusables(bodyRoot).find((el) => el.tagName !== 'SELECT') || wizardDialog)?.focus({ preventScroll: true });
    const searchId = step === 1 ? '#wizard-category-search' : step === 3 ? '#wizard-subject-search' : '';
    if (searchId) modal.querySelector(searchId)?.addEventListener('input', (event) => { collect(); draft.search = event.target.value; render(); const input = modal.querySelector(searchId); input?.focus(); input?.setSelectionRange(input.value.length, input.value.length); });
  };
  const validStep = () => {
    collect();
    if (step === 0 && !draft.pathFamily) { toast('Choose the learning path that fits best.', 'warning'); return false; }
    if (step === 1 && (!draft.selectedStudyNodeId || (draft.selectedStudyNodeId === 'custom' && !draft.customProgramme))) { toast('Choose a course, exam or skill, or enter your own name.', 'warning'); return false; }
    if (step === 3 && !draft.primarySubjectId && !draft.selectedStudyNodeId) { toast('Choose a subject or use your selected course as the focus.', 'warning'); return false; }
    if (step === 4 && !draft.languagePreferences.length) { toast('Choose at least one preferred language.', 'warning'); return false; }
    return true;
  };
  modal.addEventListener('click', (event) => {
    const familyButton = event.target.closest?.('[data-wizard-family]');
    if (familyButton) { draft.pathFamily = familyButton.dataset.wizardFamily; draft.pathwayNodeId = ''; draft.programmeNodeId = ''; draft.stageNodeId = ''; draft.specialisationNodeId = ''; draft.primarySubjectId = ''; draft.selectedStudyNodeId = ''; draft.customProgramme = ''; draft.search = ''; render(); next.focus({ preventScroll: true }); return; }
    const studyButton = event.target.closest?.('[data-wizard-study]');
    if (studyButton) { const node = learningNode(studyButton.dataset.wizardStudy); if (node) { const list = modal.querySelector('.wizard-results'); const scrollTop = list?.scrollTop || 0; draft.customProgramme = ''; wizardSelectStudyNode(draft, node); draft.search = ''; render(); const nextList = modal.querySelector('.wizard-results'); if (nextList) nextList.scrollTop = scrollTop; } return; }
    if (event.target.closest?.('[data-wizard-custom]')) { const root = wizardFamilyRoots(draft.pathFamily)[0]; draft.selectedStudyNodeId = 'custom'; draft.pathwayNodeId = root?.id || ''; draft.programmeNodeId = ''; draft.stageNodeId = ''; draft.specialisationNodeId = ''; draft.primarySubjectId = ''; draft.customProgramme ||= ''; draft.search = ''; render(); modal.querySelector('#wizard-custom-programme')?.focus({ preventScroll: true }); return; }
    if (event.target.closest?.('[data-request-taxonomy]')) { requestMissingTaxonomy(); return; }
  });
  modal.addEventListener('change', (event) => {
    if (event.target.id === 'wizard-programme') { collect(); draft.programmeNodeId = event.target.value; render(); }
    if (event.target.id === 'wizard-stage') draft.stageNodeId = event.target.value;
    if (event.target.id === 'wizard-academic-year') draft.academicYear = event.target.value;
    if (event.target.id === 'wizard-academic-term') draft.academicTerm = event.target.value;
    if (event.target.id === 'wizard-stream') draft.stream = event.target.value;
    if (event.target.id === 'wizard-primary-subject') draft.primarySubjectId = event.target.value;
  });
  back.addEventListener('click', () => { collect(); step = Math.max(0, step - 1); render(); });
  next.addEventListener('click', async () => { if (!validStep()) return; if (step < 4) { step += 1; render(); return; } next.disabled = true; next.textContent = 'Saving…'; await saveLearningProfileDraft(draft, profile, modal, afterSave); next.disabled = false; });
  modal.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('button, a[href], select, textarea, [role="option"], [contenteditable="true"]')) return;
    event.preventDefault();
    if (!next.disabled) next.click();
  });
  render();
  (dialogFocusables(bodyRoot).find((el) => el.tagName !== 'SELECT') || wizardDialog)?.focus({ preventScroll: true });
  if (force) modal.querySelector('[data-dialog-close]')?.setAttribute('aria-label', 'Close without saving');
  return modal;
}
function requestMissingTaxonomy() {
  const modal = openDialog('Request a missing learning entry', '<p class="muted">Tell us what is missing. This creates a reviewable request; it does not pretend the entry is officially verified.</p><div class="form-field"><label for="taxonomy-request-name">Course, subject or examination</label><input id="taxonomy-request-name" class="input" maxlength="160"></div><div class="form-field"><label for="taxonomy-request-details">Details <span class="muted">(optional)</span></label><textarea id="taxonomy-request-details" class="input" maxlength="1000" rows="4"></textarea></div>', '<button class="btn btn-ghost" data-dialog-close>Cancel</button><button class="btn btn-blue" data-submit-taxonomy-request>Send request</button>');
  modal.querySelector('[data-submit-taxonomy-request]')?.addEventListener('click', async () => { const name = modal.querySelector('#taxonomy-request-name')?.value.trim(); const details = modal.querySelector('#taxonomy-request-details')?.value.trim(); if (!name) { modal.querySelector('#taxonomy-request-name')?.focus(); return; } const saved = await api('/taxonomy/requests', { method: 'POST', body: JSON.stringify({ requestedName: name, details }) }); if (saved?.id) { modal.remove(); toast('Request sent for catalogue review.'); } else toast('Requests need a signed-in account and server connection.', 'warning'); });
}
const PERIODS = { today: 'Today', week: 'This week', month: 'This month' };
const AVATARS = { avatar_01: '✦', avatar_02: '◌', avatar_03: '⌁', avatar_04: '☼' };
function achievement(event) { const key = event === 'focus-complete' ? 'first-focus' : event === 'task-complete' ? 'first-task' : null; if (!key || state.achievements.includes(key)) return; state.achievements.push(key); save(); toast(key === 'first-focus' ? 'Achievement unlocked: first focus block.' : 'Achievement unlocked: first task complete.'); }
let accountedSessionCount = state.sessions.length;
let persistedPomodoroSignature = JSON.stringify(state.pomodoro || null);
function syncStudyStreak() { if (state.sessions.length <= accountedSessionCount) return; const fresh = state.sessions.slice(accountedSessionCount).filter((session) => session.kind === 'focus'); accountedSessionCount = state.sessions.length; if (!fresh.length) return; const dayKey = (value) => { const date = new Date(value || Date.now()); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }; const days = new Set(state.studyDays); fresh.forEach((session) => days.add(dayKey(session.endedAt || session.recordedAt))); state.studyDays = [...days].sort(); const last = state.studyDays[state.studyDays.length - 1]; let streak = 0; let cursor = new Date(`${last}T12:00:00`); while (state.studyDays.includes(dayKey(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1); } state.streak = streak; const today = dayKey(fresh[fresh.length - 1].endedAt || fresh[fresh.length - 1].recordedAt); const dayAchievement = `focus-day-${today}`; if (!state.achievements.includes(dayAchievement)) { state.achievements.push(dayAchievement); toast('Nice work! You completed a focus session today.'); } if (streak > 1) { const streakAchievement = `streak-${streak}`; if (!state.achievements.includes(streakAchievement)) { state.achievements.push(streakAchievement); toast(`A ${streak}-day study streak is taking shape.`); } } save(); }
function timerSettings() { return state.timerSettings || {}; }
function legacyResetTimerSettings() { state.timerSettings = { focus: 60, pomodoro: 25, shortBreak: 10, longBreak: 20, pomodoroIntervals: 4 }; timerKind = 'focus'; running = false; remaining = 60 * 60; clearTimerState(); save(); toast('Timer defaults restored.'); mountApp('profile'); }
function dialogFocusable(el) { return el.getClientRects().length > 0 && !el.closest('[hidden]'); }
function dialogFocusables(root) { return [...root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(dialogFocusable); }
function dialogDefaultFocus(dialog) { const field = [...dialog.querySelectorAll('input:not([type="hidden"]), select, textarea')].filter(dialogFocusable)[0]; if (field) return field; const body = dialog.querySelector(':scope > div:not(.dialog-actions)'); const control = body ? dialogFocusables(body)[0] : null; if (control) return control; const action = dialogFocusables(dialog.querySelector('.dialog-actions') || dialog)[0]; return action || dialog.querySelector('[data-dialog-close]') || dialog; }
function enhanceDialog(overlay, close, options = {}) { const dialog = overlay.querySelector('[role="dialog"]') || overlay; if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1'); const opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null; const initial = typeof options.initialFocus === 'string' ? dialog.querySelector(options.initialFocus) : typeof options.initialFocus === 'function' ? options.initialFocus(dialog) : null; (initial || dialogDefaultFocus(dialog)).focus({ preventScroll: true }); let cleaned = false; const cleanup = () => { if (cleaned) return; cleaned = true; document.removeEventListener('keydown', onKey, true); observer.disconnect(); const active = document.activeElement; if (opener && opener.isConnected && !document.querySelector('[data-app-dialog], [data-session-summary]') && (!active || active === document.body || overlay.contains(active))) opener.focus({ preventScroll: true }); }; const onKey = (event) => { if (!overlay.isConnected) { cleanup(); return; } if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; } if (event.key !== 'Tab') return; const items = dialogFocusables(dialog); if (!items.length) { event.preventDefault(); dialog.focus({ preventScroll: true }); return; } const index = items.indexOf(document.activeElement); if (index === -1) { event.preventDefault(); (event.shiftKey ? items[items.length - 1] : items[0]).focus(); return; } if (event.shiftKey && index === 0) { event.preventDefault(); items[items.length - 1].focus(); } else if (!event.shiftKey && index === items.length - 1) { event.preventDefault(); items[0].focus(); } }; const observer = new MutationObserver(() => { if (!overlay.isConnected) cleanup(); }); observer.observe(document.body, { childList: true }); document.addEventListener('keydown', onKey, true); }
function openDialog(title, body, actions = '', options = {}) { const old = document.querySelector('[data-app-dialog]'); old?.remove(); const modal = document.createElement('div'); modal.className = 'app-dialog-backdrop'; modal.dataset.appDialog = 'true'; modal.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true" aria-labelledby="app-dialog-title"><button class="dialog-close" data-dialog-close aria-label="Close">×</button><h2 id="app-dialog-title">${esc(title)}</h2><div>${body}</div><div class="dialog-actions">${actions}</div></div>`; document.body.append(modal); const close = () => modal.remove(); modal.addEventListener('click', (event) => { if (event.target === modal || event.target.closest('[data-dialog-close]')) close(); }); enhanceDialog(modal, close, { initialFocus: options.initialFocus }); return modal; }
function reportDialog() { const me = String(state.user?.id || 'demo-user'); const members = (state.pod?.members || []).filter((member) => member.id && String(member.id) !== me); if (!members.length) { toast('There is no other participant to report in this room.', 'warning'); return; } const body = `<p class="muted">Your report is sent privately for review.</p><div class="form-field"><label for="report-target">Participant</label><select id="report-target" class="select"><option value="">Select participant</option>${members.map((member) => `<option value="${esc(member.id)}">${esc(member.name || 'Member')}</option>`).join('')}</select></div><div class="form-field"><label for="report-reason">Reason</label><select id="report-reason" class="select"><option value="harassment">Harassment</option><option value="abusive language">Abusive language</option><option value="spam">Spam</option><option value="impersonation">Impersonation</option><option value="other">Other</option></select></div><div class="form-field"><label for="report-note">Additional detail <span class="muted">(optional)</span></label><textarea id="report-note" class="input" maxlength="500" rows="3" placeholder="Briefly describe what happened"></textarea></div>`; const modal = openDialog('Report a participant', body, '<button class="btn btn-ghost" data-dialog-close>Cancel</button><button class="btn btn-danger" data-submit-report>Submit report</button>'); modal.querySelector('[data-submit-report]').addEventListener('click', async () => { const submit = modal.querySelector('[data-submit-report]'); const target = modal.querySelector('#report-target').value; const category = modal.querySelector('#report-reason').value; const detail = modal.querySelector('#report-note').value.trim(); if (!target) { modal.querySelector('#report-target').focus(); return; } if (category === 'other' && !detail) { modal.querySelector('#report-note').focus(); return; } const reported = state.pod?.members?.find((member) => String(member.id) === String(target)); submit.disabled = true; submit.textContent = 'Submitting…'; const saved = state.pod?.id ? await api('/reports', { method: 'POST', body: JSON.stringify({ podId: state.pod.id, reportedUserId: reported?.id || null, reason: category, details: detail || undefined }) }) : null; if (saved) { modal.remove(); toast('Report submitted privately for moderator review.'); } else { submit.disabled = false; submit.textContent = 'Submit report'; toast('The report could not be submitted. Try again when the room backend is available.', 'warning'); } }); }
const brand = () => '<div class="brand"><span class="brand-mark">P</span><span>PunkPod</span></div>';
function landing(){return `<header class="topbar">${brand()}<nav class="nav-links"><a href="#how">How it works</a><a href="#catalog">Learning paths</a><a href="#pricing">Pricing</a></nav><div class="top-actions"><button class="icon-btn" data-action="theme" aria-label="Toggle theme">☼</button><button class="btn btn-ghost" data-action="enter">Sign in</button><button class="btn btn-primary" data-action="enter">Try the workspace</button></div></header><main><section class="hero"><div><div class="eyebrow"><i></i> Find your focus people</div><h1>Study time feels better <span>together.</span></h1><p class="lead">PunkPod pairs your goals, language and learning path with a calm community that helps you show up — without the noise.</p><div class="hero-actions"><button class="btn btn-blue" data-action="enter">Build my study space →</button><button class="btn btn-ghost" data-action="demo">See the workspace</button></div><div class="hero-note">Free public study · Small pods of six · Quiet, friendly rooms</div></div><div class="hero-visual"><div class="hero-timer" role="img" aria-label="Study room timer preview: focusing, 24 minutes 18 seconds of 60 minutes"><div class="hero-timer-top"><span class="hero-timer-room">Study room preview</span><span class="hero-timer-seats"><i></i>Focus in progress</span></div><div class="hero-timer-ring"><div class="hero-timer-face"><span class="hero-timer-state">FOCUSING</span><strong>24:18</strong><span class="hero-timer-sub">of 60 min</span></div></div><div class="hero-timer-foot"><div class="hero-avatars"><span>AM</span><span>RK</span><span>+5</span></div><p class="hero-bubble">Let’s get this session done.</p></div></div><div class="floating-chip chip-top">6 seats · 1 goal</div><div class="floating-chip chip-bottom">● calm room, clear mind</div></div></section><section class="section" id="how"><div class="section-head"><div><div class="eyebrow">A better study loop</div><h2>Less searching.<br>More starting.</h2></div><p class="section-copy">Choose a path, tell us how you like to study, and we’ll make the next session feel easy to enter. You can be specific or go completely random.</p></div><div class="feature-grid"><article class="feature-card"><div class="mini-icon">⌁</div><h3>Match with intention</h3><p>Language, exam, subject, degree or topic — your priorities shape the room, with a genuine random mode when you want a surprise.</p></article><article class="feature-card"><div class="mini-icon">◉</div><h3>Pods that remember</h3><p>Join a public room, find a six-person pod, or keep a private group going when the chemistry feels right.</p></article><article class="feature-card"><div class="mini-icon">◷</div><h3>Progress that tells the truth</h3><p>Track focus time, breaks and each planned task separately. Two of three tasks is progress — not a fake 100%.</p></article></div></section><div class="stat-strip"><div><strong>01</strong><span>Pick your path</span></div><div><strong>02</strong><span>Find your people</span></div><div><strong>03</strong><span>Focus in rhythm</span></div><div><strong>04</strong><span>Keep the streak</span></div></div><section class="section" id="catalog"><div class="section-head"><div><div class="eyebrow">Built for many ways to learn</div><h2>One desk, many<br>directions.</h2></div><p class="section-copy">From school revision to professional exams, PunkPod keeps education paths distinct so your match feels relevant.</p></div><div class="feature-grid">${catalog.slice(0,3).map((x,i)=>`<article class="feature-card"><div class="mini-icon">${['⌘','◒','▦'][i]}</div><h3>${x.title}</h3><p>${x.desc}</p></article>`).join('')}</div></section><section class="section" id="pricing"><div class="section-head"><div><div class="eyebrow">Simple access</div><h2>Start free.<br>Go deeper when ready.</h2></div><p class="section-copy">Pricing rules are configurable in the product. This preview keeps the proposed model visible without pretending billing is live.</p></div><div class="pricing"><article class="price-card"><div class="eyebrow">Free</div><div class="price">₹0 <small>/ to begin</small></div><ul class="check-list"><li>Public study community</li><li>Basic random matching</li><li>Timer, tasks and statistics</li></ul><button class="btn btn-soft" data-action="enter">Enter free workspace</button></article><article class="price-card premium"><div class="eyebrow">Premium path</div><div class="price">₹99 <small>/ month proposed</small></div><ul class="check-list"><li>Continuing matched pods</li><li>Preferred language & subject rooms</li><li>Configurable trials and entitlements</li></ul><button class="btn btn-blue" data-action="enter">Explore the workspace</button></article></div></section></main><footer class="footer"><span>${brand()}</span><span>Made for the next focused hour.</span><span>© 2026 PunkPod</span></footer>`}
const NAV_ICONS = { home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z"/>', compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5.1-5.1 2 2-5.1z"/>', users: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M16 7.2a3 3 0 0 1 0 5.6"/><path d="M17.2 14.6a4.6 4.6 0 0 1 3.3 4.4"/>', grid: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 10h16M10 10v10"/>', chart: '<path d="M5 19v-7M10 19V7M15 19v-5M20 19V4"/>', user: '<circle cx="12" cy="9" r="3.2"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/>', exit: '<path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4"/><path d="m15 8 4 4-4 4M19 12H9"/>' };
function navIcon(name) { return `<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">${NAV_ICONS[name] || ''}</svg>`; }
let lastNavIndex = 0;
function sidebar(active){const items=[['dashboard','home','Today'],['match','compass','Find a pod'],['room','users','Study room'],['catalog','grid','Catalogue'],['stats','chart','Statistics']];const activeIndex=Math.max(0,items.findIndex(([id])=>id===active));const fromIndex=lastNavIndex;lastNavIndex=activeIndex;return `<aside class="sidebar">${brand()}<div class="side-label">Workspace</div><nav class="side-nav main-nav" style="--active-index:${activeIndex};--from-index:${fromIndex}">${items.map(([id,icon,label])=>`<button class="${active===id?'active':''}" data-view="${id}" aria-label="${label}"${active===id?' aria-current="page"':''}>${navIcon(icon)}<span>${label}</span></button>`).join('')}</nav><div class="side-bottom"><div class="side-label">Account</div><nav class="side-nav"><button data-action="profile" aria-label="Profile">${navIcon('user')}<span>Profile</span></button><button data-action="logout" aria-label="${state.authenticated ? 'Sign out' : 'Exit demo'}">${navIcon('exit')}<span>${state.authenticated ? 'Sign out' : 'Exit demo'}</span></button></nav><div class="profile-mini"><div class="avatar">${state.user.initials}</div><div><strong>${state.user.name}</strong><small>${tidyPathText(state.user.path)}</small></div></div></div></aside>`}
function shell(view, content, title) { return `<div class="app-layout">${sidebar(view)}<section class="app-main"><header class="app-topbar"><h1>${title}</h1><div class="app-top-actions"><button class="icon-btn" data-action="theme" aria-label="Toggle theme">☼</button><button class="btn btn-ghost" data-action="auth">${state.authenticated ? 'Profile' : 'Sign in'}</button><button class="btn btn-primary" data-view="room">Start focus ↗</button></div></header><main class="app-content">${content}</main></section></div>`; }
const taskCounts = () => ({ done: state.tasks.filter((task) => task.done).length, total: state.tasks.length });
const focusMinutes = () => state.sessions.filter((session) => session.kind === 'focus').reduce((sum, session) => sum + Number(session.minutes || 0), 0);
const focusMinutesToday = () => { const now = new Date(); const dayKey = (value) => { const date = new Date(value); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }; const today = dayKey(now); return state.sessions.filter((session) => session.kind === 'focus' && dayKey(session.endedAt || session.recordedAt || session.startedAt) === today).reduce((sum, session) => sum + Number(session.minutes || 0), 0); };
const localDateKey = (value) => { const date = new Date(value); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const focusTodaySummary = () => {
  const today = localDateKey(new Date());
  const sessions = state.sessions.filter((session) => session.kind === 'focus' && localDateKey(session.endedAt || session.recordedAt || session.startedAt) === today);
  return { minutes: sessions.reduce((sum, session) => sum + Number(session.minutes || 0), 0), sessions: sessions.length };
};
function focusMinutesIncludingServer() {
  const local = focusTodaySummary().minutes;
  const server = state.authenticated ? state.todayFocusServer : null;
  const serverMinutes = server && server.date === localDateKey(new Date()) ? Number(server.minutes) || 0 : 0;
  return Math.max(local, serverMinutes);
}
async function syncTodayFocus() {
  if (!state.authenticated) return;
  const heat = await api('/focus-heatmap?weeks=1&hourDays=1');
  if (!heat || !heat.today || !Array.isArray(heat.perDay)) return;
  const day = heat.perDay.find((item) => item.date === heat.today);
  state.todayFocusServer = { date: String(heat.today), minutes: Number(day?.focusMinutes) || 0, sessions: Number(day?.sessions) || 0 };
  renderGoalCard();
  const metric = document.querySelectorAll('.metric-card')[0]?.querySelector('strong');
  if (metric) { const focused = focusMinutesIncludingServer(); metric.textContent = `${Math.floor(focused / 60)}h ${focused % 60}m`; }
}
function minuteLabel(total) { const value = Math.max(0, Math.round(Number(total) || 0)); const h = Math.floor(value / 60); const m = value % 60; return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`; }
function dailyGoalMinutes() { const value = Number(state.dailyGoalMinutes); return Number.isFinite(value) ? Math.min(1440, Math.max(0, Math.round(value))) : 60; }
function renderGoalCard() {
  const card = document.querySelector('[data-goal-card]');
  if (!card) return;
  const goal = dailyGoalMinutes();
  const today = focusTodaySummary();
  const focused = focusMinutesIncludingServer();
  const pct = goal > 0 ? Math.min(100, Math.round((focused / goal) * 100)) : 0;
  const remaining = Math.max(0, goal - focused);
  const met = goal > 0 && focused >= goal;
  const goalLabel = minuteLabel(goal);
  let note = 'Set a daily goal to track your progress here.';
  if (goal > 0 && met) note = 'Daily goal met. Keep going if you like.';
  else if (goal > 0 && focused === 0) note = `Focus ${goalLabel} today to reach your goal.`;
  else if (goal > 0) note = `Focus ${minuteLabel(remaining)} more to reach your goal.`;
  const ring = goal > 0
    ? `<div class="goal-ring" style="--goal-pct:${pct}%" role="img" aria-label="Daily focus goal: ${pct} percent done, ${minuteLabel(focused)} of ${goalLabel}"><div class="goal-ring-inner"><div><strong>${pct}%</strong><small>of ${goalLabel} goal</small></div></div></div>`
    : '<div class="goal-ring empty" role="img" aria-label="No daily goal set"><div class="goal-ring-inner"><div><strong>—</strong><small>no goal set</small></div></div></div>';
  card.innerHTML = `<div class="card-head"><div><h3>Daily focus goal</h3><p>${goal > 0 ? `${goalLabel} a day · your own target` : 'Choose a daily target'}</p></div><button class="btn btn-ghost" type="button" data-adjust-goal>Adjust</button></div>${ring}<div class="goal-lines"><div><span>Focused today</span><b>${minuteLabel(focused)}</b></div><div><span>${met ? 'Goal' : 'Still to go'}</span><b>${met ? 'Met' : goal > 0 ? minuteLabel(remaining) : '—'}</b></div></div><p class="goal-note">${note}</p>`;
  card.classList.toggle('goal-met', met);
  card.querySelector('[data-adjust-goal]')?.addEventListener('click', goalDialog);
}
function goalDialog() {
  const current = dailyGoalMinutes();
  const presets = [30, 45, 60, 90, 120];
  const body = `<p class="muted">Pick a daily focus target. You can change it at any time.</p><div class="goal-presets" role="group" aria-label="Goal presets">${presets.map((m) => `<button type="button" class="goal-preset${m === current ? ' selected' : ''}" data-goal-preset="${m}" aria-pressed="${m === current}">${minuteLabel(m)}</button>`).join('')}</div><div class="form-field"><label for="goal-minutes">Or enter minutes (0 to turn off)</label><input id="goal-minutes" class="input" type="number" min="0" max="1440" step="5" value="${current}" inputmode="numeric"></div><p class="goal-dialog-error" data-goal-error hidden></p>`;
  const modal = openDialog('Daily focus goal', body, '<button class="btn btn-soft" type="button" data-dialog-close>Cancel</button><button class="btn btn-blue" type="button" data-goal-save>Save goal</button>', { initialFocus: '.goal-preset.selected' });
  const input = modal.querySelector('#goal-minutes');
  const error = modal.querySelector('[data-goal-error]');
  modal.querySelectorAll('[data-goal-preset]').forEach((btn) => btn.addEventListener('click', () => {
    if (input) input.value = btn.dataset.goalPreset;
    modal.querySelectorAll('[data-goal-preset]').forEach((b) => { const on = b === btn; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on)); });
    if (error) error.hidden = true;
  }));
  input?.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); modal.querySelector('[data-goal-save]')?.click(); } });
  modal.querySelector('[data-goal-save]')?.addEventListener('click', async () => {
    const value = Math.round(Number(input?.value));
    if (input?.value === '' || !Number.isFinite(value) || value < 0 || value > 1440) { if (error) { error.hidden = false; error.textContent = 'Enter minutes from 0 to 1440.'; } input?.focus(); return; }
    const button = modal.querySelector('[data-goal-save]');
    if (button) button.disabled = true;
    state.dailyGoalMinutes = value;
    save();
    if (state.authenticated) {
      const saved = await api('/preferences', { method: 'PUT', body: JSON.stringify({ dailyGoalMinutes: value }) });
      if (saved && Number.isFinite(Number(saved.version))) { state.timerSettingsVersion = Number(saved.version); save(); }
      if (!saved) { modal.remove(); renderGoalCard(); toast('Goal saved on this device. Sync failed.', 'warning'); return; }
    }
    modal.remove();
    renderGoalCard();
    toast(value > 0 ? `Daily focus goal set to ${minuteLabel(value)}.` : 'Daily focus goal turned off.');
  });
}
const breakMinutes = () => state.sessions.filter((session) => session.kind === 'break').reduce((sum, session) => sum + Number(session.minutes || 0), 0);
state.stats ||= [0, 0, 0, 0, 0, 0, 0]; state.dailyGoalMinutes = Math.min(1440, Math.max(0, Math.round(Number(state.dailyGoalMinutes ?? 60)) || 0));
function greetingText() { const hour = new Date().getHours(); return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'; }
function studyPlanHeading() { const label = PERIODS[state.taskPeriod] || 'Today'; return `${label}’s study plan`; }
function podStatusInfo() { const pods = state.myPods || []; if (pods.length) { const modes = [...new Set(pods.map((pod) => pod.mode || 'Study pod'))]; return { value: `${pods.length} ${pods.length === 1 ? 'pod' : 'pods'}`, detail: modes.join(' · ') }; } if (state.matched) return { value: 'Matched', detail: state.pod?.podType === 'one_to_one' ? 'One-to-one pod · max 2' : 'Standard pod · max 6' }; return { value: 'Open', detail: 'Find your people' }; }
function renderPodStatusMetric() { const card = document.querySelector('[data-pod-status]'); if (!card) return; const info = podStatusInfo(); const value = card.querySelector('strong'); const detail = card.querySelector('em'); if (value) value.textContent = info.value; if (detail) detail.textContent = info.detail; }
function podActivityTime(value) { const then = new Date(value || 0).getTime(); if (!then) return ''; const mins = Math.max(0, Math.floor((Date.now() - then) / 60000)); if (mins < 1) return 'Just now'; if (mins < 60) return `${mins} min ago`; const hours = Math.floor(mins / 60); if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`; const days = Math.floor(hours / 24); if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`; return new Date(then).toLocaleDateString(); }
function emptyState(icon, title, text, compact = false) { return `<div class="empty-state${compact ? ' compact' : ''}"><span class="empty-state-icon" aria-hidden="true">${icon}</span><strong>${esc(title)}</strong><p>${esc(text)}</p></div>`; }
function renderPodActivity() { const list = document.querySelector('[data-pod-activity]'); if (!list) return; if (state.authenticated && !myPodsLoaded && !(state.myPods || []).length) { list.innerHTML = podsSkeletonHtml; return; } const pods = (state.myPods || []).filter((pod) => pod.lastMessage); if (!pods.length) { list.innerHTML = emptyState('◌', 'No pod messages yet', 'Open a pod and say hello.'); return; } list.innerHTML = pods.slice(0, 4).map((pod) => `<button type="button" class="activity activity-row" data-open-pod="${esc(pod.id)}"><div class="avatar" aria-hidden="true">◌</div><p><b>${esc(pod.mode || 'Study pod')} · ${esc(pod.language || 'English')}</b> ${esc(pod.lastMessage)}<time>${esc(podActivityTime(pod.lastMessageAt))}</time></p></button>`).join(''); }
function dashboard(){const podStatus=podStatusInfo();const periodTasks=state.tasks.filter(t=>(t.period||'today')===state.taskPeriod),done=periodTasks.filter(t=>t.done).length,pct=periodTasks.length?Math.round(done/periodTasks.length*100):0;return shell('dashboard',`<section class="welcome-row"><div><div class="eyebrow"><i></i> ${state.user.language} workspace</div><h2>${greetingText()}, ${state.user.name.split(' ')[0]}.</h2><p class="muted">Your next focused hour is closer than it looks.</p></div><button class="btn btn-blue" data-action="start-focus">Start a ${state.timerSettings.focus} min focus block →</button></section><div class="grid-4"><div class="metric-card"><div class="metric-top"><span>Focused today</span><span>◷</span></div><strong>${Math.floor(focusMinutesToday()/60)}h ${focusMinutesToday()%60}m</strong><em>Recorded timer minutes</em></div><div class="metric-card"><div class="metric-top"><span>Goal completion</span><span>↗</span></div><strong>${pct}%</strong><em>${done} of ${periodTasks.length} tasks</em></div><div class="metric-card"><div class="metric-top"><span>Current streak</span><span>✦</span></div><strong>${state.streak} ${state.streak === 1 ? 'day' : 'days'}</strong><em>Keep the rhythm</em></div><div class="metric-card" data-pod-status><div class="metric-top"><span>Pod status</span><span>●</span></div><strong>${esc(podStatus.value)}</strong><em>${esc(podStatus.detail)}</em></div></div><div class="dash-grid"><section class="card"><div class="card-head"><div><h3>${studyPlanHeading()}</h3><p>Small, specific and honest.</p></div><button class="btn btn-soft" data-action="add-task">+ Add task</button></div><div class="goal-list">${periodTasks.map(taskRowHtml).join('')}</div><div class="progress-bar"><i style="width:${pct}%"></i></div><div class="progress-row"><span>${done} completed · ${periodTasks.length-done} remaining</span><b>${pct}%</b></div></section><section class="card goal-card" data-goal-card></section><section class="card"><div class="card-head"><div><h3>Make a move</h3><p>Your shortcuts to focus.</p></div></div><div class="action-grid"><button class="action-tile" data-view="match"><span class="action-symbol">✦</span><span><b>Find a matching pod</b><span>Language, subject or random</span></span></button><button class="action-tile" data-view="room"><span class="action-symbol">◌</span><span><b>Join public study</b><span>A quiet room is already open</span></span></button><button class="action-tile" data-view="catalog"><span class="action-symbol">▦</span><span><b>Browse learning paths</b><span>Explore the catalogue</span></span></button></div></section><section class="card my-pods-card" data-my-pods></section></div><section class="card" style="margin-top:16px"><div class="card-head"><div><h3>Pod activity</h3><p>Latest messages from your pods.</p></div></div><div class="activity-list" data-pod-activity></div></section>`,`Today`)}
function matchPathDefault(profile) { const summary = tidyPathText(profile ? learningProfileSummary(profile) : (state.user.path || '')); const pathway = nodeLabel(profile?.pathway) || ''; const found = catalog.find((item) => summary.includes(item.title) || (pathway && (item.title.includes(pathway) || pathway.includes(item.title)))); return state.matchPath || found?.title || catalog[0].title; }
function match(){const mp=currentLearningProfile();const ml=state.matchLanguage||mp?.languagePreferences?.[0]||state.selectedLanguage||state.user.language||'English';const mpath=matchPathDefault(mp);return shell('match',`<div class="welcome-row"><div><div class="eyebrow">Your match settings</div><h2>Find the right room.</h2><p class="muted">Be precise, or let chance put you beside someone interesting.</p></div></div><div class="matching-layout"><section class="card"><div class="card-head"><div><h3>How do you want to study?</h3><p>We prioritize your chosen mode first.</p></div></div><div class="choice-grid">${[['Random pod','Join an open six-person room','✦'],['Preferred match','Language + learning path','◎'],['One-to-one','A private study partner','◌'],['Private group','Invite friends, up to 6 seats','⌁']].map(([a,b,c])=>`<button type="button" class="choice ${state.selectedMode===a?'selected':''}" data-mode="${a}" aria-pressed="${state.selectedMode===a}"><strong>${c} &nbsp;${a}</strong><small>${b}</small></button>`).join('')}</div><div class="form-grid"><div class="form-field"><label for="match-language">Study language</label><select id="match-language" class="select">${LEARNING_LANGUAGES.map(l=>`<option ${ml===l?'selected':''}>${l}</option>`).join('')}</select></div><div class="form-field"><label for="match-path">Learning path</label><select id="match-path" class="select">${catalog.map(x=>`<option ${mpath===x.title?'selected':''}>${x.title}</option>`).join('')}</select></div></div><div style="margin-top:18px;display:flex;gap:9px;align-items:center"><button class="btn btn-blue" data-action="match-now">Start matching →</button><span class="muted">${!state.authenticated || mp ? 'Matching uses your saved learning profile when you have one.' : 'Add a learning profile before your first match.'}</span></div></section><section class="card"><div class="card-head"><div><h3>What happens next?</h3><p>Transparent, not magical.</p></div></div><div class="goal-list"><div class="goal"><span class="action-symbol">01</span><span><b class="goal-title">We hold a safe seat</b><br><small class="muted">No duplicate joins or over-capacity pods.</small></span></div><div class="goal"><span class="action-symbol">02</span><span><b class="goal-title">We widen gently</b><br><small class="muted">We join a matching open pod, or open a new one for you.</small></span></div><div class="goal"><span class="action-symbol">03</span><span><b class="goal-title">You enter muted</b><br><small class="muted">Camera, mic and raise-hand stay in your control.</small></span></div></div>${state.matched&&state.pod?`<div class="card" style="background:#eaf8f2;border-color:#c9edde;margin-top:18px"><b>Pod found · ${state.pod.privateGroup?'Private group':state.pod.podType==='one_to_one'?'Study partner pod':'Focus Crew'}</b><p class="muted">${esc(podCapacityLabel(state.pod))} · ${esc(state.pod.language||state.selectedLanguage)} · ${esc(tidyPathText(state.pod.learningPath||state.user.path))}</p><button class="btn btn-blue" data-view="room">Enter pod room →</button></div>`:''}</section></div><section class="card invite-card" style="margin-top:16px"><div class="card-head"><div><h3>Join with invite code</h3><p>Got a code from a pod member? Enter it to join their room.</p></div></div><form class="invite-join" id="invite-join-form"><input id="invite-code-input" class="input" maxlength="16" placeholder="Enter the 8-character code" aria-label="Invite code" autocomplete="off" spellcheck="false"><button class="btn btn-blue" type="submit">Join pod</button></form></section>`,`Find a pod`)}
const BASE_DOCUMENT_TITLE = 'PunkPod — study better together';
let timerAudio = null;
function timerAudioContext() { try { const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return null; if (!timerAudio) timerAudio = new Ctx(); return timerAudio; } catch { return null; } }
function primeTimerAudio() { const ctx = timerAudioContext(); if (ctx && ctx.state === 'suspended') { const resumed = ctx.resume(); resumed?.catch?.(() => {}); } }
function playTimerChime(kind = 'focus') { const ctx = timerAudioContext(); if (!ctx) return; const notes = kind === 'focus' ? [523.25, 659.25, 783.99] : [783.99, 659.25]; const start = () => { try { notes.forEach((frequency, index) => { const at = ctx.currentTime + index * 0.22; const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.type = 'sine'; osc.frequency.value = frequency; gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.42); osc.connect(gain); gain.connect(ctx.destination); osc.start(at); osc.stop(at + 0.45); }); } catch { /* sound is optional */ } }; if (ctx.state === 'running') { start(); return; } const resumed = ctx.resume(); if (resumed?.then) resumed.then(start).catch(() => {}); }
function updateDocumentTitle(snapshot) { const status = snapshot?.status; if (!snapshot || (status !== 'running' && status !== 'paused')) { if (document.title !== BASE_DOCUMENT_TITLE) document.title = BASE_DOCUMENT_TITLE; return; } const label = timerDisplay(snapshot); const phase = snapshot.phase === 'focus' ? 'Focus' : (snapshot.phase === 'long' ? 'Long break' : 'Break'); document.title = status === 'paused' ? `${label} paused · PunkPod` : `${label} · ${phase} · PunkPod`; }
function timerLabel() {
  if (typeof timerEngine !== 'undefined' && timerEngine) return timerDisplay(timerEngine.snapshot());
  const seconds = Math.max(0, Math.ceil(Number(remaining) || 0));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function room() { const timerSnap = timerEngine?.snapshot?.(); const timerStatus = timerSnap?.status || (running ? 'running' : 'ready'); const focusPhase = timerKind === 'focus' || timerKind === 'pomodoro'; const timerTotal = timerSnap?.durationSeconds || 0; const timerPct = timerTotal ? Math.min(100, Math.max(0, ((timerTotal - (timerSnap.remainingSeconds || 0)) / timerTotal) * 100)) : 0; const pod = state.pod; if (state.privateWith && Array.isArray(pod?.members) && !pod.members.some((member) => String(member.id) === String(state.privateUserId))) { delete state.privateWith; state.privateUserId = null; } const privateKey = state.privateWith || ''; const privateMessages = state.privateMessages[privateKey] || []; return shell('room', `<div class="room-hero"><div><div class="eyebrow">Study room · ${state.room ? 'connected' : 'ready to join'}</div><h2>${pod?.podType === 'one_to_one' ? 'Study partner pod' : (state.matched ? 'Focus Crew' : 'Public study commons')}</h2><p data-pod-meta>${podMetaHtml(pod)}</p></div><button class="btn ${state.room ? 'btn-danger' : 'btn-blue'}" data-action="${state.room ? 'leave-room' : 'join-room'}">${state.room ? 'Leave room' : 'Join muted'}</button></div><div class="room-layout"><section class="card timer-card" data-timer-status="${timerStatus}" data-timer-phase="${focusPhase ? 'focus' : 'break'}"><div class="timer-state">${timerStatus === 'running' ? `● ${focusPhase ? 'FOCUS' : 'BREAK'} IN PROGRESS` : timerStatus === 'paused' ? 'PAUSED · TAKE YOUR TIME' : 'READY WHEN YOU ARE'}</div><div class="timer-ring" style="--timer-progress:${timerPct.toFixed(1)}%"><div class="timer">${timerLabel()}</div></div><p class="muted timer-caption">${focusPhase ? 'Focus time' : BREAKS[state.breakMode][0]} · tracked separately</p><div class="timer-controls"><button class="btn btn-blue timer-primary" data-action="${running ? 'pause' : 'start-timer'}"><svg class="timer-icon" viewBox="0 0 24 24" aria-hidden="true">${running ? '<rect x="6" y="5" width="4" height="14" rx="1.5"></rect><rect x="14" y="5" width="4" height="14" rx="1.5"></rect>' : '<path d="M8 5.2v13.6L19 12z"></path>'}</svg>${running ? 'Pause' : timerStatus === 'paused' ? 'Resume' : focusPhase ? 'Start focus' : 'Start break'}</button><button class="btn btn-soft" data-action="reset-timer">Reset</button></div><div class="form-field timer-mode-field"><label for="timer-mode">Mode</label><select id="timer-mode" class="select"><option value="focus" ${timerKind === 'focus' ? 'selected' : ''}>Focus · ${timerSettings().focus} min</option>${Object.entries(BREAKS).map(([key, [label, minutes]]) => `<option value="${key}" ${timerKind === key ? 'selected' : ''}>${label} · ${minutes} min</option>`).join('')}</select></div></section><aside class="card room-chat-card"><div class="card-head"><div><h3>Room chat</h3><p>${state.room ? 'Messages sync with everyone in this pod.' : 'Type a message to join the room.'}</p></div><span class="pill" data-pod-occupancy>${podCapacityLabel(pod)}</span></div><div class="room-members" data-room-members>${renderRoomMembers(pod?.members)}</div><div class="chat-list">${(privateKey ? privateMessages : state.messages).length ? renderMessages(privateKey ? privateMessages : state.messages, privateKey) : `<div class="chat-empty">${emptyState('◌', state.room ? 'No messages yet' : 'Room is ready', state.room ? 'Say hello to your pod.' : 'Join the room to see and send messages.', true)}</div>`}</div><div class="chat-tools"><button class="btn btn-soft" type="button" data-action="emoji">😀 Emoji</button>${(state.pod?.members || []).some((member) => String(member.id) !== String(state.user?.id || 'demo-user')) ? `<button class="btn btn-soft" type="button" data-action="private-chat" ${state.room ? '' : 'disabled'}>Private 1:1</button>` : ''}${privateKey ? '<button class="btn btn-ghost" type="button" data-action="group-chat">← Back to group</button>' : ''}</div><form id="chat-form" class="chat-form"><input id="chat-input" class="input" placeholder="Write a message…"><button class="btn btn-blue">Send</button></form><div id="emoji-picker" class="emoji-picker" hidden></div></aside></div>`, 'Study room'); }
function catalogue() { return shell('catalog', `<div class="welcome-row"><div><div class="eyebrow">Living catalogue</div><h2>Find your learning path.</h2></div></div><div class="catalog-toolbar"><input class="input" id="catalog-search" placeholder="Search exams, degrees, subjects…"><select class="select" id="catalog-filter"><option>All pathways</option><option>Exam</option><option>Degree</option><option>Career</option><option>Pathway</option></select></div><div class="catalog-grid" id="catalog-grid">${catalog.map((entry) => `<article class="catalog-item" data-catalog="${esc(`${entry.title} ${entry.tags.join(' ')}`.toLowerCase())}" data-type="${entry.type}"><span class="tag">${entry.type}</span><h3>${esc(entry.title)}</h3><p>${esc(entry.desc)}</p><div class="tag-row">${entry.tags.map((tag) => `<span class="pill">${esc(tag)}</span>`).join('')}</div></article>`).join('')}</div>`, 'Catalogue'); }
function statsSkeleton() {
  const head = '<div class="sk-card-head"><div><span class="skeleton sk-title"></span><span class="skeleton sk-line mid"></span></div><span class="skeleton sk-pill"></span></div>';
  const blocks = '<span class="skeleton sk-block"></span>'.repeat(4);
  return `<div class="stats-charts stats-skeleton" data-stats-loading aria-hidden="true"><section class="card stats-chart-card">${head}<div class="sk-metrics">${blocks}</div></section><section class="card stats-chart-card">${head}<span class="skeleton sk-chart"></span></section><section class="card stats-chart-card"><div class="sk-card-head"><div><span class="skeleton sk-title"></span></div></div><div class="sk-ring-row"><span class="skeleton sk-circle"></span><div class="sk-ring-lines"><span class="skeleton sk-line"></span><span class="skeleton sk-line mid"></span><span class="skeleton sk-line short"></span></div></div></section></div>`;
}
function stats(){return shell('stats',`<div class="welcome-row"><div><div class="eyebrow">Your real numbers</div><h2>Progress, without the theatre.</h2><p class="muted">Timer data and self-reported task completion stay separate.</p><p class="stats-summary-line" id="stats-summary-line"></p></div></div><div class="stats-grid stats-rich" aria-busy="true">${statsSkeleton()}</div>`,`Statistics`)}
function mountLanding() { updateDocumentTitle(null); document.querySelector('#app').innerHTML = landing(); bind(); }
function renderMessages(messages, privateKey = '') { return messages.map((message, index) => `<div class="chat-message${message.me ? ' me' : ''}"><b>${esc(message.name || (message.me ? 'You' : 'Member'))}</b><span>${esc(message.text)}</span><div class="reactions"><button type="button" data-react="${privateKey ? `private:${privateKey}:${index}` : index}" data-emoji="👍" aria-label="Like message">👍</button>${Object.entries(message.reactions || {}).map(([emoji, count]) => `<button type="button" data-react="${privateKey ? `private:${privateKey}:${index}` : index}" data-emoji="${esc(emoji)}" aria-label="React with ${esc(emoji)}">${esc(emoji)} ${count}</button>`).join('')}</div></div>`).join(''); }
function addTimerControls() { const controls = document.querySelector('.timer-controls'); if (!controls) return; controls.querySelectorAll('[data-timer-extra]').forEach((button) => button.remove()); if (!timerEngine || !['running', 'paused'].includes(timerEngine.snapshot().status)) return; for (const [label, type] of [['Finish', 'finish-timer'], ['Skip', 'skip-timer']]) { const button = document.createElement('button'); button.className = 'btn btn-soft'; button.dataset.timerExtra = 'true'; button.textContent = label; button.addEventListener('click', () => type === 'finish-timer' ? finishTimer() : skipTimer()); controls.append(button); } }
function profile() { return shell('profile', `<div class="welcome-row"><div><div class="eyebrow">Private profile settings</div><h2>Your study identity.</h2><p class="muted">Age, gender and matching preferences are used only where needed and are not shown in the room member list.</p></div></div><section class="card"><div class="form-grid"><div class="form-field"><label>Display name</label><input class="input" id="profile-name" value="${esc(state.user.name)}" maxlength="80"></div><div class="form-field"><label>Age · optional, 13+</label><input class="input" id="profile-age" type="number" min="13" max="120" placeholder="Optional"></div><div class="form-field"><label>Gender · private</label><select class="select" id="profile-gender"><option value="unspecified" ${(state.user.gender || 'unspecified') === 'unspecified' ? 'selected' : ''}>Prefer not to say</option><option value="female" ${state.user.gender === 'female' ? 'selected' : ''}>Woman</option><option value="male" ${state.user.gender === 'male' ? 'selected' : ''}>Man</option><option value="nonbinary" ${state.user.gender === 'nonbinary' ? 'selected' : ''}>Non-binary</option></select></div><div class="form-field" data-women-only-field ${state.user.gender === 'female' ? '' : 'hidden'}><label>Women-only 1:1 preference</label><select class="select" id="profile-preference"><option value="any" ${state.matchingPreference === 'women-only' ? '' : 'selected'}>No preference</option><option value="women-only" ${state.matchingPreference === 'women-only' ? 'selected' : ''}>Women-only study partner</option></select><small class="muted">Shown for women profiles only.</small></div><div class="form-field full"><label>Cartoon avatar</label><div class="tag-row"><button class="choice selected" data-avatar="avatar_01">✦ Avatar one</button><button class="choice" data-avatar="avatar_02">◌ Avatar two</button><button class="choice" data-avatar="avatar_03">⌁ Avatar three</button></div><small class="muted">Upload a private PNG, JPEG or WebP photo, or keep a cartoon avatar.</small></div></div><div style="display:flex;gap:9px;align-items:center;margin-top:20px"><button class="btn btn-blue" data-action="save-profile">Save profile</button><span class="muted">Your selected learning path remains: ${esc(state.user.path)}</span></div></section>`, 'Profile'); }
async function reportUser() { reportDialog(); }
function updateProfileMediaCopy() {
  const upload = document.querySelector('.avatar-upload');
  if (!upload) return;
  const help = upload.querySelector('small');
  if (help) help.textContent = 'Signed-in users can upload a private PNG, JPEG, or WebP photo; the local avatar remains available if the server is unavailable.';
  let remove = upload.querySelector('[data-remove-avatar]');
  if (!remove) {
    remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-soft';
    remove.dataset.removeAvatar = 'true';
    remove.textContent = 'Remove uploaded photo';
    remove.addEventListener('click', async () => {
      const hadRemotePhoto = Boolean(state.user.avatarPhotoUrl);
      remove.disabled = true;
      const deleted = hadRemotePhoto ? await api('/profile/photo', { method: 'DELETE' }) : { ok: true };
      if (deleted?.ok) {
        state.user.avatarPhotoUrl = null;
        state.user.avatarImage = null;
        state.user.avatarId = 'avatar_01';
        save();
        remove.hidden = true;
        toast('Uploaded photo removed.');
      } else {
        remove.disabled = false;
        toast('The uploaded photo could not be removed.', 'warning');
      }
    });
    upload.append(remove);
  }
  remove.hidden = !state.user.avatarPhotoUrl && !state.user.avatarImage;
}
function normalizeStatsFallback() { const grid = document.querySelector('.stats-grid'); if (!grid || grid.textContent.includes('actual activity')) return; [...grid.querySelectorAll('.card')].find((card) => card.textContent.includes('Example study breakdown'))?.remove(); const description = grid.querySelector('.card-head p'); if (description) description.textContent = 'Recorded focus time from this browser when the API is unavailable.'; grid.querySelectorAll('.bars .bar').forEach((bar) => { bar.style.height = '8px'; }); }
function findTask(id) { return state.tasks.find((item) => String(item.id) === String(id)); }
function visiblePeriodTasks() { return state.tasks.filter((task) => (task.period || 'today') === state.taskPeriod); }
function nextLocalTaskPosition(period = state.taskPeriod) { const positions = state.tasks.filter((task) => (task.period || 'today') === period).map((task) => task.position).filter(Number.isFinite); return positions.length ? Math.max(...positions) + 1 : 0; }
function focusTaskGrip(taskId) { [...document.querySelectorAll('[data-task-grip]')].find((el) => String(el.dataset.taskGrip) === String(taskId))?.focus({ preventScroll: true }); }
function clearTaskDropMarkers() { document.querySelectorAll('.goal.drop-before, .goal.drop-after').forEach((row) => row.classList.remove('drop-before', 'drop-after')); }
async function persistTaskOrder(tasks) {
  tasks.forEach((task, index) => { task.position = index; });
  state.tasks.sort((a, b) => a.position - b.position);
  save();
  enhanceDashboard();
  const remote = await api('/tasks/reorder', { method: 'POST', body: JSON.stringify({ period: state.taskPeriod, ids: tasks.map((task) => task.id) }) });
  if (!remote) toast('New order saved on this device.', 'warning');
  return remote;
}
function moveVisibleTask(taskId, targetIndex) {
  const tasks = visiblePeriodTasks();
  const index = tasks.findIndex((task) => String(task.id) === String(taskId));
  if (index < 0 || targetIndex < 0 || targetIndex >= tasks.length || targetIndex === index) return false;
  const [moved] = tasks.splice(index, 1);
  tasks.splice(targetIndex, 0, moved);
  void persistTaskOrder(tasks);
  focusTaskGrip(taskId);
  return true;
}
function taskDropIndex(taskId, targetId, place) {
  const tasks = visiblePeriodTasks();
  const from = tasks.findIndex((task) => String(task.id) === String(taskId));
  const target = tasks.findIndex((task) => String(task.id) === String(targetId));
  if (from < 0 || target < 0 || from === target) return -1;
  if (place === 'after') return target + (from < target ? 0 : 1);
  return target - (from < target ? 1 : 0);
}
function startTaskDrag(event, grip) {
  if (event.button !== 0) return;
  const row = grip.closest('.goal');
  const list = row?.parentElement;
  if (!row || !list) return;
  event.preventDefault();
  grip.focus({ preventScroll: true });
  try { grip.setPointerCapture(event.pointerId); } catch {}
  const drag = { grip, row, list, pointerId: event.pointerId, startY: event.clientY, id: grip.dataset.taskGrip, active: false, targetId: null, place: 'after' };
  const onMove = (moveEvent) => {
    if (moveEvent.pointerId !== drag.pointerId) return;
    if (!drag.active) {
      if (Math.abs(moveEvent.clientY - drag.startY) < 6) return;
      drag.active = true;
      drag.row.classList.add('dragging');
      document.body.classList.add('task-dragging');
    }
    moveEvent.preventDefault();
    clearTaskDropMarkers();
    drag.targetId = null;
    const rows = [...drag.list.querySelectorAll('.goal')].filter((item) => item !== drag.row);
    if (!rows.length) return;
    let target = rows[rows.length - 1];
    let place = 'after';
    for (const candidate of rows) {
      const box = candidate.getBoundingClientRect();
      if (moveEvent.clientY < box.top + box.height / 2) { target = candidate; place = 'before'; break; }
    }
    target.classList.add(place === 'after' ? 'drop-after' : 'drop-before');
    drag.targetId = target.dataset.taskRow;
    drag.place = place;
  };
  const finish = (endEvent) => {
    if (endEvent.pointerId !== drag.pointerId) return;
    grip.removeEventListener('pointermove', onMove);
    grip.removeEventListener('pointerup', finish);
    grip.removeEventListener('pointercancel', finish);
    grip.removeEventListener('lostpointercapture', finish);
    try { grip.releasePointerCapture(endEvent.pointerId); } catch {}
    drag.row.classList.remove('dragging');
    document.body.classList.remove('task-dragging');
    clearTaskDropMarkers();
    if (drag.active && endEvent.type === 'pointerup' && drag.targetId) moveVisibleTask(drag.id, taskDropIndex(drag.id, drag.targetId, drag.place));
  };
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', finish);
  grip.addEventListener('pointercancel', finish);
  grip.addEventListener('lostpointercapture', finish);
}
function bindTaskGrip(grip) {
  grip.addEventListener('pointerdown', (event) => startTaskDrag(event, grip));
  grip.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const taskId = grip.dataset.taskGrip;
    const index = visiblePeriodTasks().findIndex((task) => String(task.id) === String(taskId));
    moveVisibleTask(taskId, index + (event.key === 'ArrowUp' ? -1 : 1));
  });
}
function taskRowHtml(task) {
  const id = esc(task.id);
  const title = esc(task.title);
  return `<div class="goal ${task.done ? 'done' : ''}" data-task-row="${id}"><span class="goal-grip" data-task-grip="${id}" role="button" tabindex="0" aria-label="Reorder task: ${title}" title="Drag to reorder, or use the arrow keys">⋮⋮</span><button class="goal-check" data-task="${id}" aria-label="${task.done ? 'Mark as not done' : 'Mark as done'}: ${title}" aria-pressed="${task.done}">${task.done ? '✓' : ''}</button><span class="goal-title">${title}</span><span class="goal-meta">${esc(task.meta || '')}</span><span class="goal-actions"><button type="button" class="goal-action" data-task-edit="${id}" aria-label="Edit task: ${title}">Edit</button><button type="button" class="goal-action" data-task-move="${id}" aria-label="Move task: ${title}">Move</button><button type="button" class="goal-action goal-action-danger" data-task-delete="${id}" aria-label="Delete task: ${title}">Delete</button></span></div>`;
}
function editTaskDialog(rawId) {
  const task = findTask(rawId);
  if (!task) return;
  const modal = openDialog('Edit task', `<p class="muted">Change the title or note for this task.</p><div class="form-field"><label for="edit-task-title">Task title</label><input id="edit-task-title" class="input" maxlength="160" value="${esc(task.title)}"></div><div class="form-field"><label for="edit-task-meta">Note <em>optional</em></label><input id="edit-task-meta" class="input" maxlength="160" value="${esc(task.meta || '')}" placeholder="For example: 45 min · Physics"></div>`, '<button class="btn btn-ghost" data-dialog-close>Cancel</button><button class="btn btn-blue" data-save-task-edit>Save changes</button>');
  const titleInput = modal.querySelector('#edit-task-title');
  const metaInput = modal.querySelector('#edit-task-meta');
  const submit = async () => {
    const title = titleInput.value.trim();
    if (!title) { titleInput.focus(); return; }
    const meta = metaInput.value.trim();
    const live = findTask(rawId);
    if (!live) { modal.remove(); toast('This task no longer exists.', 'warning'); return; }
    modal.remove();
    live.title = title;
    live.meta = meta;
    save();
    const remote = await api(`/tasks/${encodeURIComponent(live.id)}`, { method: 'PATCH', body: JSON.stringify({ title, metadata: meta }) });
    mountApp('dashboard');
    toast(remote ? 'Task updated.' : 'Task updated on this device.', remote ? 'success' : 'warning');
  };
  modal.querySelector('[data-save-task-edit]').addEventListener('click', submit);
  [titleInput, metaInput].forEach((input) => input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); submit(); } }));
}
function moveTaskDialog(rawId) {
  const task = findTask(rawId);
  if (!task) return;
  const current = task.period || 'today';
  const modal = openDialog('Move task', `<p class="muted">Move “${esc(task.title)}” to another list.</p><div class="form-field"><label for="move-task-period">Move to</label><select id="move-task-period" class="select">${Object.entries(PERIODS).map(([key, label]) => `<option value="${key}" ${key === current ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></div>`, '<button class="btn btn-ghost" data-dialog-close>Cancel</button><button class="btn btn-blue" data-confirm-task-move>Move task</button>');
  const select = modal.querySelector('#move-task-period');
  select.value = current;
  modal.querySelector('[data-confirm-task-move]').addEventListener('click', async () => {
    const live = findTask(rawId);
    if (!live) { modal.remove(); toast('This task no longer exists.', 'warning'); return; }
    const from = live.period || 'today';
    const period = PERIODS[select.value] ? select.value : from;
    modal.remove();
    if (period === from) { toast(`This task is already in ${PERIODS[from] || 'Today'}.`); return; }
    live.period = period;
    save();
    const remote = await api(`/tasks/${encodeURIComponent(live.id)}`, { method: 'PATCH', body: JSON.stringify({ period }) });
    mountApp('dashboard');
    const label = PERIODS[period] || 'the new list';
    toast(remote ? `Task moved to ${label}.` : `Task moved to ${label} on this device.`, remote ? 'success' : 'warning');
  });
}
function deleteTaskDialog(rawId) {
  const task = findTask(rawId);
  if (!task) return;
  const modal = openDialog('Delete task?', `<p class="muted">Remove “${esc(task.title)}” from your study plan. This cannot be undone.</p>`, '<button class="btn btn-ghost" data-dialog-close>Cancel</button><button class="btn btn-danger" data-confirm-task-delete>Delete task</button>');
  modal.querySelector('[data-confirm-task-delete]').addEventListener('click', async () => {
    modal.remove();
    state.tasks = state.tasks.filter((item) => String(item.id) !== String(task.id));
    save();
    const remote = await api(`/tasks/${encodeURIComponent(task.id)}`, { method: 'DELETE' });
    mountApp('dashboard');
    if (remote?.deleted) toast('Task deleted.');
    else toast('Task deleted on this device.', state.authenticated ? 'warning' : 'success');
  });
}
function enhanceDashboard() { const plan = document.querySelector('.dash-grid .card'); if (!plan) return; renderGoalCard(); void syncTodayFocus(); const planTitle = plan.querySelector('.card-head h3'); if (planTitle) planTitle.textContent = studyPlanHeading(); const heading = plan.querySelector('.card-head'); if (heading && !plan.querySelector('#task-period')) { const selector = document.createElement('select'); selector.id = 'task-period'; selector.className = 'select task-period'; selector.setAttribute('aria-label', 'Task period'); selector.innerHTML = Object.entries(PERIODS).map(([key, label]) => `<option value="${key}">${label}</option>`).join(''); selector.value = state.taskPeriod; heading.append(selector); selector.addEventListener('change', () => { state.taskPeriod = selector.value; save(); enhanceDashboard(); }); } const list = plan.querySelector('.goal-list'); if (!list) return; const tasks = state.tasks.filter((task) => (task.period || 'today') === state.taskPeriod); const done = tasks.filter((task) => task.done).length; const pct = tasks.length ? Math.round(done / tasks.length * 100) : 0; list.innerHTML = tasks.length ? tasks.map((task) => taskRowHtml(task)).join('') : emptyState('✓', 'No tasks yet', 'Add a task to plan your next focus block.', true); const progress = plan.querySelector('.progress-bar i'); if (progress) progress.style.width = `${pct}%`; const progressRow = plan.querySelector('.progress-row'); if (progressRow) progressRow.innerHTML = `<span>${done} completed · ${tasks.length - done} remaining</span><b>${pct}%</b>`; const goalCard = document.querySelectorAll('.metric-card')[1]; if (goalCard) { const strong = goalCard.querySelector('strong'); const em = goalCard.querySelector('em'); if (strong) strong.textContent = `${pct}%`; if (em) em.textContent = `${done} of ${tasks.length} tasks`; } list.querySelectorAll('[data-task]').forEach((el) => el.addEventListener('click', async () => { const task = state.tasks.find((item) => item.id == el.dataset.task); if (!task) return; task.done = !task.done; task.completed = task.done ? 1 : 0; save(); const remote = await api(`/tasks/${encodeURIComponent(task.id)}`, { method: 'PATCH', body: JSON.stringify({ completed: task.done }) }); if (remote) { task.completedAt = remote.completedAt; } if (task.done) achievement('task-complete'); mountApp('dashboard'); })); list.querySelectorAll('[data-task-edit]').forEach((el) => el.addEventListener('click', () => editTaskDialog(el.dataset.taskEdit))); list.querySelectorAll('[data-task-move]').forEach((el) => el.addEventListener('click', () => moveTaskDialog(el.dataset.taskMove))); list.querySelectorAll('[data-task-delete]').forEach((el) => el.addEventListener('click', () => deleteTaskDialog(el.dataset.taskDelete))); list.querySelectorAll('[data-task-grip]').forEach(bindTaskGrip); }
function enhanceProfile() { const card = document.querySelector('#profile-name')?.closest('.card'); if (!card || card.querySelector('[data-timer-settings]')) return; const settings = timerSettings(); const panel = document.createElement('section'); panel.className = 'timer-settings card'; panel.dataset.timerSettings = 'true'; panel.innerHTML = `<div class="card-head"><div><h3>Timer defaults</h3><p>Standard focus starts at 60 minutes. Changes stay in this browser.</p></div></div><div class="form-grid"><div class="form-field"><label for="timer-focus">Standard focus (minutes)</label><input class="input" id="timer-focus" type="number" min="1" max="1440" value="${settings.focus}"></div><div class="form-field"><label for="timer-pomodoro">Pomodoro focus</label><input class="input" id="timer-pomodoro" type="number" min="1" max="1440" value="${settings.pomodoro}"></div><div class="form-field"><label for="timer-short">Short break</label><input class="input" id="timer-short" type="number" min="1" max="1440" value="${settings.shortBreak}"></div><div class="form-field"><label for="timer-long">Long break</label><input class="input" id="timer-long" type="number" min="1" max="1440" value="${settings.longBreak}"></div><div class="form-field"><label for="timer-intervals">Pomodoro intervals</label><input class="input" id="timer-intervals" type="number" min="1" max="12" value="${settings.pomodoroIntervals}"></div></div><div class="dialog-actions"><button class="btn btn-blue" data-action="save-timer-settings">Save timer settings</button><button class="btn btn-soft" data-action="reset-timer-settings">Restore defaults</button></div>`; card.after(panel); const upload = document.createElement('div'); upload.className = 'avatar-upload'; upload.innerHTML = `<label for="profile-avatar-upload">Optional image avatar</label><input id="profile-avatar-upload" type="file" accept="image/*"><small class="muted">Signed-in users can upload a private PNG, JPEG or WebP photo; it is stored on your account.</small>`; card.querySelector('.form-grid')?.append(upload); }
function enhanceLearningProfiles() {
  const card = document.querySelector('#profile-name')?.closest('.card');
  if (!card || document.querySelector('[data-learning-profiles-panel]')) return;
  const panel = document.createElement('section');
  panel.className = 'card learning-profiles-panel';
  panel.dataset.learningProfilesPanel = 'true';
  const profiles = state.learningProfiles;
  panel.innerHTML = `<div class="card-head"><div><h3>Learning profiles</h3><p>Tell PunkPod what you study once. Add another profile when your degree and exam preparation are both active.</p></div><button class="btn btn-soft" type="button" data-learning-profile-add>+ Add profile</button></div><div class="learning-profile-list">${profiles.length ? profiles.map((profile) => `<article class="learning-profile-row ${profile.id === currentLearningProfile()?.id ? 'active' : ''}"><div><strong>${esc(profile.profileName || 'Learning profile')}</strong><p class="muted">${esc(learningProfileSummary(profile))}</p><small class="muted">${esc((profile.languagePreferences || ['English']).join(', '))} · ${esc(profile.sessionGoal || 'quiet co-study')}${profile.isDefault ? ' · Default' : ''}</small></div><div class="learning-profile-actions"><button class="btn btn-ghost" type="button" data-learning-profile-switch="${esc(profile.id)}">Use</button><button class="btn btn-soft" type="button" data-learning-profile-edit="${esc(profile.id)}">Edit</button>${profiles.length > 1 ? `<button class="btn btn-danger" type="button" data-learning-profile-delete="${esc(profile.id)}">Remove</button>` : ''}</div></article>`).join('') : emptyState('✦', 'No saved learning profile yet', 'Complete setup before finding your first pod.', true)}</div><button type="button" class="btn btn-ghost" data-request-taxonomy>Request a missing course or examination</button>`;
  card.after(panel);
  panel.querySelector('[data-learning-profile-add]')?.addEventListener('click', () => openLearningWizard({ afterSave: 'profile' }));
  panel.querySelectorAll('[data-learning-profile-edit]').forEach((button) => button.addEventListener('click', () => { const profile = state.learningProfiles.find((item) => item.id === button.dataset.learningProfileEdit); if (profile) openLearningWizard({ profile, afterSave: 'profile' }); }));
  panel.querySelectorAll('[data-learning-profile-switch]').forEach((button) => button.addEventListener('click', async () => { const profile = state.learningProfiles.find((item) => item.id === button.dataset.learningProfileSwitch); if (!profile) return; state.activeLearningProfileId = profile.id; state.user.language = profile.languagePreferences?.[0] || state.user.language; state.user.path = learningProfileSummary(profile); save(); const saved = await api(`/learning-profiles/${encodeURIComponent(profile.id)}/default`, { method: 'POST' }); if (!saved) { toast('The default profile could not be updated. Try again.', 'warning'); return; } await syncLearningProfiles(); mountApp('profile'); toast('Default learning profile updated.'); }));
  panel.querySelectorAll('[data-learning-profile-delete]').forEach((button) => button.addEventListener('click', async () => { const profile = state.learningProfiles.find((item) => item.id === button.dataset.learningProfileDelete); if (!profile || !confirm(`Remove ${profile.profileName || 'this learning profile'}?`)) return; const deleted = String(profile.id).startsWith('local-') ? { ok: true } : await api(`/learning-profiles/${encodeURIComponent(profile.id)}`, { method: 'DELETE' }); if (!deleted?.ok) { toast('The profile could not be removed.', 'warning'); return; } state.learningProfiles = state.learningProfiles.filter((item) => item.id !== profile.id); state.activeLearningProfileId = currentLearningProfile()?.id || null; save(); mountApp('profile'); toast('Learning profile removed.'); }));
  panel.querySelector('[data-request-taxonomy]')?.addEventListener('click', requestMissingTaxonomy);
}

function enhanceMatch() {
  const layout = document.querySelector('.matching-layout');
  if (!layout || document.querySelector('[data-learning-match-panel]')) return;
  const profile = currentLearningProfile();
  const panel = document.createElement('section');
  panel.className = 'card learning-match-panel';
  panel.dataset.learningMatchPanel = 'true';
  const candidates = profile ? [profile.primarySubject, ...(profile.interests || [])].filter(Boolean) : [];
  const subjectOptions = candidates.filter((node, index, list) => list.findIndex((item) => item.id === node.id) === index);
  panel.innerHTML = `<div class="card-head"><div><h3>Saved learning context</h3><p>Use your profile automatically, or change the focus for this session only.</p></div><button class="btn btn-ghost" type="button" data-learning-profile-edit-link>Edit profile</button></div><div class="form-grid"><div class="form-field"><label for="match-profile">Current learning profile</label><select id="match-profile" class="select">${state.learningProfiles.map((item) => `<option value="${esc(item.id)}" ${item.id === profile?.id ? 'selected' : ''}>${esc(item.profileName || learningProfileSummary(item))}</option>`).join('') || '<option value="">No saved profile yet</option>'}</select></div><div class="form-field"><label for="match-session-subject">Subject for this session <span class="muted">(optional override)</span></label><select id="match-session-subject" class="select"><option value="">Use primary subject</option>${subjectOptions.map((node) => `<option value="${esc(node.id)}">${esc(nodePathLabel(node))}</option>`).join('')}</select></div></div><p class="muted" data-match-profile-summary>${profile ? `Primary focus: ${esc(nodeLabel(profile.primarySubject))} · ${esc((profile.languagePreferences || ['English']).join(', '))} · ${esc(profile.sessionGoal || 'quiet co-study')}` : 'Complete a learning profile to get context-aware recommendations.'}</p>`;
  layout.prepend(panel);
  panel.querySelector('[data-learning-profile-edit-link]')?.addEventListener('click', () => { if (profile) openLearningWizard({ profile, afterSave: 'match' }); else openLearningWizard({ afterSave: 'match' }); });
  panel.querySelector('#match-profile')?.addEventListener('change', async (event) => {
    const previousId = state.activeLearningProfileId;
    const nextId = event.target.value;
    const selected = state.learningProfiles.find((item) => item.id === nextId);
    if (!selected) return;
    if (!String(nextId).startsWith('local-')) {
      const saved = await api(`/learning-profiles/${encodeURIComponent(nextId)}/default`, { method: 'POST' });
      if (!saved) { event.target.value = previousId || ''; toast('Could not change the default learning profile.', 'warning'); return; }
    }
    state.activeLearningProfileId = nextId;
    state.user.language = selected.languagePreferences?.[0] || state.user.language;
    state.selectedLanguage = state.user.language;
    state.matchLanguage = state.user.language;
    state.matchPath = '';
    state.user.path = learningProfileSummary(selected);
    save();
    await syncLearningProfiles();
    mountApp('match');
  });
}

function legacyEnhanceRoom() { const roomCard = document.querySelector('.timer-card'); if (!roomCard || roomCard.querySelector('[data-pomodoro-start]')) return; const focusOption = roomCard.querySelector('#timer-mode option[value="focus"]'); if (focusOption) focusOption.textContent = `Focus · ${timerSettings().focus} min`; const button = document.createElement('button'); button.className = 'btn btn-soft'; button.dataset.pomodoroStart = 'true'; button.textContent = 'Start Pomodoro'; roomCard.querySelector('.timer-controls')?.append(button); button.addEventListener('click', startPomodoro); }
function mountApp(view = 'dashboard') { clearInterval(syncTimer); document.querySelector('#app').innerHTML = ({ dashboard, match, room, catalog: catalogue, stats, profile }[view] || dashboard)(); bind(); renderFriendDock(); if (state.authenticated) { syncSocial(); syncPresence(); } if (view === 'dashboard') { enhanceDashboard(); renderMyPodsCard(); renderPodActivity(); syncMyPods(); } if (view === 'profile') { enhanceProfile(); void syncRemoteProfile().then(applyProfileFormValues); } if (view === 'room') { enhanceRoom(); addTimerControls(); const reportButton = document.createElement('button'); reportButton.className = 'btn btn-ghost room-report-btn'; reportButton.dataset.reportUser = 'true'; reportButton.textContent = 'Report a participant'; document.querySelector('.room-layout aside')?.append(reportButton); } if (view === 'match') { if (state.user.gender === 'female') { const control = document.createElement('div'); control.className = 'form-field'; control.style.marginTop = '12px'; control.innerHTML = '<label>One-to-one safety preference</label><select id="matching-preference" class="select"><option value="any">Any compatible study partner</option><option value="women-only">Women-only study partner</option></select><small class="muted">Only applies to one-to-one matching. No silent fallback if unavailable.</small>'; document.querySelector('.choice-grid')?.after(control); const select = control.querySelector('select'); select.value = state.matchingPreference === 'women-only' ? 'women-only' : 'any'; select.addEventListener('change', () => { state.matchingPreference = select.value; save(); }); } else { state.matchingPreference = 'any'; } } if (view === 'room' && state.pod?.id) { syncPodDetails(); } if (view === 'room' && state.room && state.pod?.id) { syncRoomMessages(); if (state.privateWith) syncPrivateMessages(); syncTimer = setInterval(() => { syncRoomMessages(); if (state.privateWith) syncPrivateMessages(); }, 5000); } }
function bindReactions(list) { list?.querySelectorAll('[data-react]').forEach((el) => el.addEventListener('click', () => react(el.dataset.react, el.dataset.emoji))); }
async function syncRoomMessages() { const rows = await api(`/pods/${encodeURIComponent(state.pod.id)}/messages`); if (!Array.isArray(rows)) return; state.messages = rows.map((row) => ({ id: row.id, name: row.name, text: row.text, me: String(row.userId) === String(state.user?.id || 'demo-user'), reactions: Object.fromEntries((row.reactions || []).map((reaction) => [reaction.emoji, reaction.count])) })); save(); const list = document.querySelector('.chat-list'); if (list && !state.privateWith) { list.innerHTML = state.messages.length ? renderMessages(state.messages) : `<p class="chat-empty muted">${state.room ? 'No messages yet. Say hello.' : 'Join the room to see and send messages.'}</p>`; bindReactions(list); scrollChatToEnd(); } }
async function syncPrivateMessages() { const key = state.privateWith; const userId = state.privateUserId; if (!key || !userId || !state.pod?.id) return; const rows = await api(`/pods/${encodeURIComponent(state.pod.id)}/direct-messages/${encodeURIComponent(userId)}`); if (!Array.isArray(rows)) return; const meId = String(state.user?.id || 'demo-user'); state.privateMessages[key] = rows.map((row) => ({ id: row.id, name: String(row.fromUserId) === meId ? 'You' : key, text: row.text, me: String(row.fromUserId) === meId, reactions: {} })); save(); const list = document.querySelector('.chat-list'); if (list && state.privateWith === key) { list.innerHTML = state.privateMessages[key].length ? renderMessages(state.privateMessages[key], key) : '<p class="chat-empty muted">No private messages yet.</p>'; bindReactions(list); scrollChatToEnd(); } }
function setupEmojiPicker() { const picker = document.querySelector('#emoji-picker'); if (!picker) return; if (!picker.querySelector('button')) picker.innerHTML = ['👍', '❤️', '😂', '🎉', '🔥', '💡'].map((emoji) => `<button type="button" data-emoji="${emoji}" aria-label="Insert ${emoji}">${emoji}</button>`).join(''); picker.querySelectorAll('button').forEach((button) => { if (button.dataset.bound) return; button.dataset.bound = 'true'; button.addEventListener('click', () => { const input = document.querySelector('#chat-input'); if (!input) return; const emoji = button.dataset.emoji; const start = input.selectionStart ?? input.value.length; const end = input.selectionEnd ?? input.value.length; input.value = `${input.value.slice(0, start)}${emoji}${input.value.slice(end)}`; input.focus(); input.setSelectionRange(start + emoji.length, start + emoji.length); picker.hidden = true; }); }); }
function bind() { setupEmojiPicker(); document.querySelectorAll('[data-view]').forEach((el) => el.addEventListener('click', () => mountApp(el.dataset.view))); document.querySelectorAll('[data-action]').forEach((el) => el.addEventListener('click', () => action(el.dataset.action))); document.querySelectorAll('[data-mode]').forEach((el) => el.addEventListener('click', () => { const lang = document.querySelector('#match-language')?.value; const path = document.querySelector('#match-path')?.value; if (lang) { state.selectedLanguage = lang; state.matchLanguage = lang; } if (path) state.matchPath = path; state.selectedMode = el.dataset.mode; save(); mountApp('match'); })); document.querySelectorAll('[data-avatar]').forEach((el) => el.addEventListener('click', () => { state.user.avatarId = el.dataset.avatar; document.querySelectorAll('[data-avatar]').forEach((button) => button.classList.toggle('selected', button === el)); })); document.querySelectorAll('[data-task]').forEach((el) => el.addEventListener('click', () => { const task = state.tasks.find((item) => item.id == el.dataset.task); task.done = !task.done; save(); mountApp('dashboard'); })); document.querySelectorAll('[data-react]').forEach((el) => el.addEventListener('click', () => react(el.dataset.react, el.dataset.emoji))); document.querySelector('#chat-form')?.addEventListener('submit', sendMessage); document.querySelector('#catalog-search')?.addEventListener('input', filterCatalog); document.querySelector('#catalog-filter')?.addEventListener('change', filterCatalog); document.querySelector('#timer-mode')?.addEventListener('change', (event) => setTimerMode(event.target.value)); document.querySelector('#match-language')?.addEventListener('change', (event) => { state.selectedLanguage = event.target.value; state.matchLanguage = event.target.value; save(); }); document.querySelector('#match-path')?.addEventListener('change', (event) => { state.matchPath = event.target.value; save(); }); }
function filterCatalog() { const query = (document.querySelector('#catalog-search').value || '').toLowerCase(); const filter = document.querySelector('#catalog-filter').value.toLowerCase(); document.querySelectorAll('[data-catalog]').forEach((el) => { el.style.display = el.dataset.catalog.includes(query) && (filter === 'all pathways' || el.dataset.type === filter) ? 'block' : 'none'; }); }
function legacySetTimerMode(mode) { clearInterval(timer); running = false; timerKind = mode === 'focus' ? 'focus' : (BREAKS[mode] ? mode : 'custom'); state.breakMode = timerKind === 'focus' ? state.breakMode : timerKind; remaining = timerDuration(timerKind); timerElapsed = 0; timerStartedAt = null; saveTimer(); mountApp('room'); }
async function recordTimer(startedAt = timerStartedAt || new Date(Date.now() - timerDuration(timerKind) * 1000).toISOString()) { const endedAt = new Date().toISOString(); const kind = timerKind === 'focus' || timerKind === 'pomodoro' ? 'focus' : 'break'; const minutes = Math.floor(timerDuration(timerKind) / 60); const session = { kind, minutes, startedAt, endedAt, breakCategory: kind === 'break' ? timerKind : null, recordedAt: endedAt }; state.sessions.push(session); state.streak = Math.max(state.streak, 1); save(); const saved = await api('/focus-sessions', { method: 'POST', body: JSON.stringify({ startedAt, endedAt, kind, minutes, breakCategory: session.breakCategory }) }); toast(saved ? `${kind === 'focus' ? 'Focus' : 'Break'} complete. Synced.` : `${kind === 'focus' ? 'Focus' : 'Break'} complete. Recorded locally.`, saved ? 'success' : 'warning'); }
function legacyRenderPomodoroOverlay() { let overlay = document.querySelector('[data-pomodoro-overlay]'); if (!overlay) { overlay = document.createElement('div'); overlay.className = 'pomodoro-overlay'; overlay.dataset.pomodoroOverlay = 'true'; overlay.innerHTML = `<div class="pomodoro-chamber"><div class="eyebrow"><i></i> Pomodoro chamber</div><h2 data-pomodoro-title>Focus interval</h2><div class="pomodoro-ring"><div class="pomodoro-countdown" data-pomodoro-countdown></div></div><p class="muted" data-pomodoro-cycle></p><div class="timer-controls"><button class="btn btn-blue" data-pomodoro-pause>Pause</button><button class="btn btn-soft" data-pomodoro-skip>Skip break</button><button class="btn btn-danger" data-pomodoro-end>End session</button><button class="btn btn-ghost" data-pomodoro-exit>Exit overlay</button></div></div>`; document.body.append(overlay); overlay.addEventListener('click', (event) => { if (event.target.closest('[data-pomodoro-pause]')) running ? pauseTimer() : startTimer(); if (event.target.closest('[data-pomodoro-skip]')) { state.pomodoro.phase = 'focus'; timerKind = 'pomodoro'; remaining = timerDuration('pomodoro'); timerElapsed = 0; running = false; saveTimer(); legacyRenderPomodoroOverlay(); } if (event.target.closest('[data-pomodoro-end]')) { skipTimer(); overlay.remove(); } if (event.target.closest('[data-pomodoro-exit]')) overlay.remove(); }); } const settings = timerSettings(); const cycle = state.pomodoro || { cycle: 1, phase: 'focus' }; overlay.querySelector('[data-pomodoro-title]').textContent = cycle.phase === 'break' ? 'Recovery break' : 'Focus interval'; overlay.querySelector('[data-pomodoro-countdown]').textContent = timerLabel(); overlay.querySelector('[data-pomodoro-cycle]').textContent = `Cycle ${cycle.cycle} of ${settings.pomodoroIntervals}`; overlay.querySelector('[data-pomodoro-pause]').textContent = running ? 'Pause' : 'Resume'; }
function legacyStartPomodoro() { clearInterval(timer); timerKind = 'pomodoro'; state.pomodoro ||= { cycle: 1, phase: 'focus' }; if (state.pomodoro.phase === 'break') timerKind = 'short'; remaining = remaining > 0 && timerKind === 'pomodoro' ? remaining : timerDuration(timerKind); timerElapsed = 0; running = false; legacyRenderPomodoroOverlay(); startTimer(); }
function legacyCompleteTimer() { if (!running && remaining > 0) return; clearInterval(timer); remaining = 0; running = false; const startedAt = timerStartedAt; const completedKind = timerKind; const completedSeconds = timerElapsed; const pomodoroActive = Boolean(state.pomodoro && document.querySelector('[data-pomodoro-overlay]')); clearTimerState(); if (completedKind === 'focus' || completedKind === 'pomodoro') { achievement('focus-complete'); saveFocusReminderState(); maybeShowFocusReminder(); } else if (completedSeconds >= 5 * 60) { continuousFocusSeconds = 0; focusReminderShown = false; focusReminderLastShown = 0; saveFocusReminderState(); closeFocusReminder(); } recordTimer(startedAt); if (completedKind === 'pomodoro' || pomodoroActive) { const settings = timerSettings(); state.pomodoro ||= { cycle: 1, phase: 'focus' }; if (state.pomodoro.phase === 'focus') { state.pomodoro.phase = 'break'; timerKind = state.pomodoro.cycle === settings.pomodoroIntervals ? 'long' : 'short'; } else { state.pomodoro.cycle = state.pomodoro.cycle >= settings.pomodoroIntervals ? 1 : state.pomodoro.cycle + 1; state.pomodoro.phase = 'focus'; timerKind = 'pomodoro'; } remaining = timerDuration(timerKind); timerElapsed = 0; saveTimer(); legacyRenderPomodoroOverlay(); } }
function legacyStartTimer() { if (remaining <= 0) remaining = timerDuration(timerKind); if (!timerStartedAt) timerStartedAt = new Date(Date.now() - timerElapsed * 1000).toISOString(); running = true; saveTimer(); clearInterval(timer); timer = setInterval(() => { remaining -= 1; timerElapsed += 1; if (timerKind === 'focus' || timerKind === 'pomodoro') { continuousFocusSeconds += 1; saveFocusReminderState(); maybeShowFocusReminder(); } if (remaining <= 0) legacyCompleteTimer(); else saveTimer(); const el = document.querySelector('.timer'); if (el) el.textContent = timerLabel(); const overlay = document.querySelector('[data-pomodoro-overlay]'); if (overlay) legacyRenderPomodoroOverlay(); }, 1000); if (timerKind === 'pomodoro' || document.querySelector('[data-pomodoro-overlay]')) legacyRenderPomodoroOverlay(); else mountApp('room'); }
function legacyPauseTimer() { running = false; clearInterval(timer); saveTimer(); if (document.querySelector('[data-pomodoro-overlay]')) legacyRenderPomodoroOverlay(); else mountApp('room'); }
function legacyResetTimer() { clearInterval(timer); running = false; remaining = timerDuration(timerKind); clearTimerState(); saveTimer(); mountApp('room'); }
function legacyFinishTimer() { if (remaining <= 0) legacyCompleteTimer(); else { clearInterval(timer); running = false; remaining = timerDuration(timerKind); clearTimerState(); saveTimer(); mountApp('room'); toast('Incomplete timer discarded.'); } }
function legacySkipTimer() { clearInterval(timer); running = false; remaining = timerDuration(timerKind); clearTimerState(); saveTimer(); mountApp('room'); toast('Timer skipped. Nothing was recorded.'); }
async function react(target, emoji) { const [scope, key, index] = target.startsWith('private:') ? target.split(':') : ['group', '', target]; const list = scope === 'private' ? (state.privateMessages[key] || []) : state.messages; const message = list[Number(index)]; if (!message) return; message.reactions ||= {}; message.reactions[emoji] = (message.reactions[emoji] || 0) + 1; save(); if (scope === 'group' && state.pod?.id && message.id) await api(`/pods/${encodeURIComponent(state.pod.id)}/messages/${encodeURIComponent(message.id)}/reactions`, { method: 'POST', body: JSON.stringify({ emoji }) }); mountApp('room'); }
async function sendMessage(event) { event.preventDefault(); const input = document.querySelector('#chat-input'); const text = input?.value.trim(); if (!text) return; if (!state.room) { await action('join-room'); } const key = state.privateWith; const message = { id: Date.now(), name: 'You', text, me: true, reactions: {} }; if (key) { (state.privateMessages[key] ||= []).push(message); if (state.pod?.id && state.privateUserId) { const savedMessage = await api(`/pods/${encodeURIComponent(state.pod.id)}/direct-messages/${encodeURIComponent(state.privateUserId)}`, { method: 'POST', body: JSON.stringify({ text }) }); if (savedMessage?.id) message.id = savedMessage.id; } } else { state.messages.push(message); if (state.pod?.id) { const savedMessage = await api(`/pods/${encodeURIComponent(state.pod.id)}/messages`, { method: 'POST', body: JSON.stringify({ text }) }); if (savedMessage?.id) message.id = savedMessage.id; } } save(); mountApp('room'); }
async function action(type) { if (type === 'private-chat') { const me = String(state.user?.id || 'demo-user'); const partner = (state.pod?.members || []).find((member) => member.id && String(member.id) !== me); if (!partner) { toast('Private chat needs another member in the room.', 'warning'); return; } state.privateWith = partner.name || 'Member'; state.privateUserId = partner.id; (state.privateMessages[state.privateWith] ||= []); mountApp('room'); toast('Private conversation opened.'); return; } if (type === 'group-chat') { delete state.privateWith; mountApp('room'); return; } if (type === 'emoji') { const picker = document.querySelector('#emoji-picker'); if (picker) picker.hidden = !picker.hidden; return; } if (type === 'enter' || type === 'demo') { mountApp('dashboard'); toast('Your workspace is ready.'); return; } if (type === 'logout') { clearInterval(timer); clearInterval(syncTimer); mountLanding(); toast('You left the workspace.'); return; } if (type === 'join-room') { const pod = state.pod?.id ? await syncPodDetails() : null; if (state.pod?.id && !pod) { const matched = await api('/matching', { method: 'POST', body: JSON.stringify({ language: state.user.language, learningPath: state.user.path, mode: state.selectedMode }) }); if (matched) applyPodDetails(matched); } state.room = true; save(); mountApp('room'); toast('You joined muted.'); return; } if (type === 'leave-room') { const podId = state.pod?.id; if (podId && !String(podId).startsWith('local-')) await api(`/pods/${encodeURIComponent(podId)}/leave`, { method: 'POST' }); state.room = false; clearInterval(timer); clearInterval(syncTimer); running = false; save(); mountApp('room'); toast('You left the room.'); return; } if (type === 'match-now') { state.user.language = document.querySelector('#match-language').value; state.user.path = document.querySelector('#match-path').value; state.selectedLanguage = state.user.language; state.matched = true; state.pod ||= { id: `local-${Date.now()}`, invitationCode: Math.random().toString(36).slice(2, 8).toUpperCase(), learningPath: state.user.path, capacity: 128, memberCount: 0 }; save(); api('/profile', { method: 'PUT', body: JSON.stringify({ name: state.user.name, language: state.user.language, learningPath: state.user.path, mode: state.selectedMode }) }); api('/matching', { method: 'POST', body: JSON.stringify({ language: state.user.language, learningPath: state.user.path, mode: state.selectedMode }) }).then((pod) => { if (pod) { state.pod = { ...state.pod, ...pod }; save(); } }); mountApp('match'); toast('Match saved — standard pods have a maximum of 6 participants.'); return; } if (type === 'start-timer') { startTimer(); return; } if (type === 'pause') { running = false; clearInterval(timer); toast('Timer paused.'); mountApp('room'); return; } if (type === 'reset-timer') { running = false; clearInterval(timer); remaining = (timerKind === 'focus' ? 25 : BREAKS[timerKind][1]) * 60; mountApp('room'); return; } if (type === 'add-task') { const title = prompt('What do you want to study?'); if (title?.trim()) { state.tasks.push({ id: Date.now(), title: title.trim(), meta: 'Personal goal · planned', done: false }); save(); mountApp('dashboard'); } } }
async function saveProfile() { const ageValue = document.querySelector('#profile-age')?.value; const payload = { name: document.querySelector('#profile-name')?.value?.trim(), age: ageValue ? Number(ageValue) : null, gender: document.querySelector('#profile-gender')?.value || 'unspecified', matchingPreference: document.querySelector('#profile-gender')?.value === 'female' ? (document.querySelector('#profile-preference')?.value || 'any') : 'any', avatarId: state.user.avatarId || 'avatar_01', language: state.user.language, learningPath: state.user.path, mode: state.user.mode }; const saved = await api('/profile', { method: 'PUT', body: JSON.stringify(payload) }); state.user.name = payload.name || state.user.name; state.user.initials = state.user.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase(); state.user.age = payload.age; state.user.gender = payload.gender; state.user.matchingPreference = payload.matchingPreference; state.user.avatarId = payload.avatarId; state.matchingPreference = payload.gender === 'female' && payload.matchingPreference === 'women-only' ? 'women-only' : 'any'; save(); toast(saved ? 'Profile saved privately.' : 'Profile saved locally; backend sync is unavailable.', saved ? 'success' : 'warning'); mountApp('dashboard'); }
document.addEventListener('click', (event) => { if (event.target.closest?.('[data-report-user]')) reportUser(); if (event.target.closest?.('[data-action="profile"]')) mountApp('profile'); if (event.target.closest?.('[data-action="save-profile"]')) saveProfile(); if (event.target.closest?.('[data-action="save-timer-settings"]')) { state.timerSettings = { focus: Math.max(1, Number(document.querySelector('#timer-focus')?.value) || 60), pomodoro: Math.max(1, Number(document.querySelector('#timer-pomodoro')?.value) || 25), shortBreak: Math.max(1, Number(document.querySelector('#timer-short')?.value) || 10), longBreak: Math.max(1, Number(document.querySelector('#timer-long')?.value) || 20), pomodoroIntervals: Math.min(12, Math.max(1, Number(document.querySelector('#timer-intervals')?.value) || 4)) }; save(); toast('Timer settings saved.'); mountApp('profile'); } if (event.target.closest?.('[data-action="reset-timer-settings"]')) resetTimerSettings(); });
document.addEventListener('change', (event) => { if (event.target.id !== 'profile-avatar-upload') return; const file = event.target.files?.[0]; if (!file || !file.type.startsWith('image/')) { toast('Choose an image file.', 'warning'); return; } if (file.size > 2 * 1024 * 1024) { toast('Choose an image under 2 MB.', 'warning'); event.target.value = ''; return; } const reader = new FileReader(); reader.onload = () => { state.user.avatarImage = reader.result; save(); toast('Avatar image stored locally.'); }; reader.readAsDataURL(file); });
document.addEventListener('change', async (event) => { if (event.target.id !== 'profile-avatar-upload') return; event.stopImmediatePropagation(); const file = event.target.files?.[0]; if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { toast('Choose a PNG, JPEG, or WebP image.', 'warning'); event.target.value = ''; return; } if (file.size > 2 * 1024 * 1024) { toast('Choose an image under 2 MB.', 'warning'); event.target.value = ''; return; } try { const response = await fetch(`${window.PUNKPOD_API_URL || '/api/v1'}/profile/photo`, { method: 'PUT', credentials: 'include', headers: requestHeaders({ 'Content-Type': file.type }), body: file }); if (response.ok) { const photo = await response.json(); state.user.avatarId = photo.id; state.user.avatarPhotoUrl = photo.photoUrl; save(); toast('Profile photo uploaded securely.'); } else { toast('The server rejected that image. The local avatar was kept.', 'warning'); } } catch { toast('Photo upload is unavailable; choose a built-in avatar or try again later.', 'warning'); } }, true);
document.addEventListener('click', async (event) => { const addTask = event.target.closest?.('[data-action="add-task"]'); if (!addTask) return; event.preventDefault(); event.stopImmediatePropagation(); const modal = openDialog('Add a task', `<p class="muted">Add a small, clear task for ${esc(PERIODS[state.taskPeriod] || 'Today')}.</p><div class="form-field"><label for="add-task-title">Task title</label><input id="add-task-title" class="input" maxlength="160" placeholder="For example: Revise Chapter 4"></div>`, '<button class="btn btn-ghost" data-dialog-close>Cancel</button><button class="btn btn-blue" data-save-task>Add task</button>'); const input = modal.querySelector('#add-task-title'); const saveTask = async () => { const title = input.value.trim(); if (!title) { input.focus(); return; } modal.remove(); const clientEventId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; const localTask = { id: Date.now(), title, meta: 'Personal goal · planned', period: state.taskPeriod, dateBucket: new Date().toISOString().slice(0, 10), position: nextLocalTaskPosition(), done: false, clientEventId }; state.tasks.push(localTask); save(); const remote = await api('/tasks', { method: 'POST', body: JSON.stringify({ title: localTask.title, period: localTask.period, dateBucket: localTask.dateBucket, clientEventId }) }); if (remote?.id) { Object.assign(localTask, { id: remote.id, period: remote.period, dateBucket: remote.dateBucket, completed: remote.completed, position: remote.position ?? localTask.position }); save(); } mountApp('dashboard'); }; modal.querySelector('[data-save-task]').addEventListener('click', saveTask); input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveTask(); } }); input.focus(); }, true);

function enhanceCatalogue() {
  const content = document.querySelector('.app-content');
  if (!content || document.querySelector('[data-learning-catalogue-browser]')) return;
  const panel = document.createElement('section');
  panel.className = 'card learning-catalogue-browser';
  panel.dataset.learningCatalogueBrowser = 'true';
  panel.innerHTML = '<div class="card-head"><div><h3>Universal learning taxonomy</h3><p>Search by canonical name, alias or abbreviation. Select a category to browse its children.</p></div><button class="btn btn-soft" type="button" data-catalogue-request>Request a missing entry</button></div><div class="catalogue-search"><span class="catalogue-search-icon" aria-hidden="true">⌕</span><input class="input" type="search" data-catalogue-search placeholder="Search courses, subjects, papers or skills…" aria-label="Search learning taxonomy"></div><div class="catalogue-meta"><nav class="learning-breadcrumbs" data-catalogue-breadcrumbs aria-label="Taxonomy breadcrumbs"></nav><span class="catalogue-count" data-catalogue-count></span></div><div class="learning-catalogue-results" data-catalogue-results></div>';
  content.prepend(panel);
  content.querySelector('.welcome-row')?.remove();
  content.querySelector('.catalog-toolbar')?.remove();
  content.querySelector('#catalog-grid')?.remove();
  let parentId = '';
  const search = panel.querySelector('[data-catalogue-search]');
  const breadcrumbs = panel.querySelector('[data-catalogue-breadcrumbs]');
  const results = panel.querySelector('[data-catalogue-results]');
  const count = panel.querySelector('[data-catalogue-count]');
  const typeLabels = { field: 'Category', qualification: 'Programme', branch: 'Branch', examination: 'Examination', 'examination-stage': 'Exam stage', subject: 'Subject', specialisation: 'Specialisation', skill: 'Skill' };
  const metaFor = (node, query) => {
    if (query) return (node.path || []).map(nodeLabel).filter(Boolean).join(' / ') || typeLabels[node.entityType] || 'Catalogue entry';
    const childCount = childrenOf(state.taxonomy, node.id).length;
    if (childCount) return `${childCount} ${childCount === 1 ? 'subcategory' : 'subcategories'}`;
    return node.entityType === 'field' ? 'No subcategories yet' : (typeLabels[node.entityType] || 'Catalogue entry');
  };
  const render = () => {
    const query = search.value.trim();
    const current = learningNode(parentId);
    const rows = query ? filterLearningNodes(state.taxonomy, query).slice(0, 80) : (current ? childrenOf(state.taxonomy, current.id) : state.taxonomy.filter((node) => !node.parentId));
    breadcrumbs.innerHTML = current ? `<button type="button" class="breadcrumb" data-catalogue-parent="">All categories</button>${(current.path || []).map((node) => `<button type="button" class="breadcrumb" data-catalogue-parent="${esc(node.id)}">${esc(nodeLabel(node))}</button>`).join('')}` : '<span class="breadcrumb current">All categories</span>';
    count.textContent = query ? `${rows.length} ${rows.length === 1 ? 'result' : 'results'}` : current ? `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}` : `${rows.length} categories`;
    results.innerHTML = rows.length ? rows.map((node) => `<button type="button" class="learning-catalogue-row" data-catalogue-node="${esc(node.id)}"><span class="catalogue-card-icon" aria-hidden="true">${esc(nodeLabel(node).trim().charAt(0).toUpperCase())}</span><span class="catalogue-card-body"><strong>${esc(nodeLabel(node))}</strong><small>${esc(metaFor(node, query))}</small></span><b aria-hidden="true">›</b></button>`).join('') : `<div class="catalogue-no-results">${emptyState('⌕', 'No matching category', 'Request it and the catalogue team can review it.', true)}</div>`;
  };
  panel.addEventListener('click', (event) => {
    const row = event.target.closest?.('[data-catalogue-node]');
    const crumb = event.target.closest?.('[data-catalogue-parent]');
    if (crumb) { parentId = crumb.dataset.catalogueParent || ''; search.value = ''; render(); return; }
    if (row) { const node = learningNode(row.dataset.catalogueNode); const children = childrenOf(state.taxonomy, node?.id); if (children.length) { parentId = node.id; search.value = ''; render(); } else openDialog(nodeLabel(node), `<p class="muted">${esc(nodePathLabel(node))}</p><p class="muted">Type: ${esc(node?.entityType || 'learning entry')} · ${esc(node?.verificationStatus || 'starter catalogue')}</p>`, '<button class="btn btn-ghost" data-dialog-close>Close</button>'); }
  });
  search.addEventListener('input', render);
  panel.querySelector('[data-catalogue-request]')?.addEventListener('click', requestMissingTaxonomy);
  render();
}

function enhanceRoomLearningContext() {
  const hero = document.querySelector('.room-hero');
  if (!hero) return;
  const profile = currentLearningProfile();
  const subject = learningNode(state.sessionLearningContext?.subjectNodeId) || state.pod?.subject || profile?.primarySubject;
  let panel = document.querySelector('[data-room-learning-context]');
  if (!panel) {
    panel = document.createElement('section');
    panel.className = 'card room-learning-context';
    panel.dataset.roomLearningContext = 'true';
    hero.after(panel);
  }
  const pathText = tidyPathText(profile ? learningProfileSummary(profile) : 'Public study');
  panel.innerHTML = `<div class="room-context-item room-context-wide"><span class="room-context-label">Learning path</span><strong>${esc(pathText)}</strong></div><div class="room-context-item"><span class="room-context-label">Subject</span><strong>${esc(nodeLabel(subject) || 'Open subject')}</strong></div><div class="room-context-item"><span class="room-context-label">Language</span><strong>${esc(state.pod?.language || state.sessionLearningContext?.language || profile?.languagePreferences?.[0] || state.user.language || 'English')}</strong></div><div class="room-context-item"><span class="room-context-label">Goal</span><strong>${esc(state.pod?.sessionGoal || state.sessionLearningContext?.sessionGoal || profile?.sessionGoal || 'quiet co-study')}</strong></div>`;
}

async function runSmartMatch() {
  const profile = currentLearningProfile();
  if (state.authenticated && !profile) {
    openLearningWizard({ afterSave: 'match' });
    return;
  }
  const button = document.querySelector('[data-action="match-now"]');
  if (button?.disabled) return;
  const previousPodId = state.pod?.id && !String(state.pod.id).startsWith('local-') ? state.pod.id : null;
  if (button) { button.disabled = true; button.textContent = 'Matching…'; }
  const subjectOverride = document.querySelector('#match-session-subject')?.value || '';
  const language = document.querySelector('#match-language')?.value || profile?.languagePreferences?.[0] || state.user.language || 'English';
  const mode = state.selectedMode;
  const oneToOneMode = /one[\s-]*to[\s-]*one|1\s*[:\-]\s*1/i.test(mode);
  const payload = {
    profileId: document.querySelector('#match-profile')?.value || profile?.id || null,
    sessionSubjectId: subjectOverride || profile?.primarySubject?.id || null,
    language,
    mode,
    learningPath: document.querySelector('#match-path')?.value || matchPathDefault(profile),
    matchingPreference: oneToOneMode && state.user.gender === 'female' && state.matchingPreference === 'women-only' ? 'women-only' : 'any',
    studyStyle: profile?.studyStyle,
    sessionGoal: profile?.sessionGoal,
  };
  const matched = await api('/matching', { method: 'POST', body: JSON.stringify(payload) });
  if (!matched?.id) { if (button) { button.disabled = false; button.textContent = 'Start matching →'; } toast('Matching is unavailable right now. Your saved profile was not changed.', 'warning'); return; }
  state.selectedLanguage = language;
  state.matchLanguage = language;
  state.sessionLearningContext = { profileId: payload.profileId, subjectNodeId: payload.sessionSubjectId, language, studyStyle: payload.studyStyle, sessionGoal: payload.sessionGoal, temporarySubjectOverride: Boolean(subjectOverride) };
  state.matched = true;
  state.room = false;
  if (previousPodId && previousPodId !== matched.id) await api(`/pods/${encodeURIComponent(previousPodId)}/leave`, { method: 'POST' });
  state.matchPath = '';
  applyPodDetails(matched);
  save();
  mountApp('room');
  if (matched.privateGroup) { openDialog('Invite friends to your private group', `<p class="muted">Share this invite code. Only people with the code can join.</p><p style="font-size:24px;font-weight:800;letter-spacing:.12em">${esc(matched.invitationCode || '')}</p>`, '<button class="btn btn-blue" data-dialog-close>Go to room</button>'); toast('Private group created.'); }
  else toast(matched.podType === 'one_to_one' && matched.womenOnly ? 'Pod found in the women-only one-to-one pool.' : subjectOverride ? 'Pod found for this session-only subject.' : 'Pod found from your saved learning profile.');
}

document.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-action="match-now"]');
  if (!button) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  void runSmartMatch();
}, true);

document.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-action="enter"]');
  if (!button || button.textContent.trim() !== 'Sign in') return;
  event.preventDefault();
  event.stopImmediatePropagation();
  authDialog('login');
}, true);

const legacyMountApp = mountApp;
function refreshRemoteStatsAfterActivity() {
  if (!document.querySelector('.stats-grid')) return Promise.resolve(null);
  return syncRemoteStats().catch(() => null);
}
mountApp = function syncedMountApp(view = 'dashboard') { if (view === 'room' && typeof timerEngine !== 'undefined' && timerEngine) syncTimerFields(); const mounted = legacyMountApp(view); if (view === 'stats') void refreshRemoteStatsAfterActivity(); return mounted; };
const learningMountApp = mountApp;
mountApp = function learningAwareMountApp(view = 'dashboard') { const mounted = learningMountApp(view); if (view === 'profile') { enhanceLearningProfiles(); updateProfileMediaCopy(); } if (view === 'match') enhanceMatch(); if (view === 'catalog') enhanceCatalogue(); if (view === 'room') enhanceRoomLearningContext(); return mounted; };
const legacyAction = action;
action = async function wrappedAction(type) {
  if (type === 'start-focus') { startFocusBlock(); return; }
  if (type === 'leave-room') return leaveStudyRoom();
  if (type === 'logout') {
    state.room = false;
    clearInterval(timer);
    clearInterval(syncTimer);
    running = false;
    await destroyStudyMedia();
    await api('/auth/logout', { method: 'POST' });
    state.authenticated = false;
    state.csrfToken = null;
    state.pod = null;
    state.matched = false;
    state.messages = [];
    state.privateMessages = {};
    state.privateWith = null;
    state.privateUserId = null;
    save();
  }
  return legacyAction(type);
};

// The original preview timer is kept as a visual compatibility layer, while
// this engine is the single source of truth for countdowns and records. It
// also migrates the old unversioned 25-minute Standard Focus preference.
let timerEngine = null;
let timerEventQueue = Promise.resolve();
let timerMigrationNotice = '';

function timerEnginePreferences() {
  return { version: 2, settings: state.timerSettings, explicitFocus: state.explicitFocus === true };
}

function syncTimerFields() {
  if (!timerEngine) return;
  const snapshot = timerEngine.snapshot();
  timerKind = snapshot.mode === 'pomodoro' && snapshot.phase === 'focus' ? 'pomodoro' : snapshot.phase;
  if (snapshot.mode === 'standard' && snapshot.phase === 'focus') timerKind = 'focus';
  state.breakMode = snapshot.phase === 'focus' ? state.breakMode : snapshot.phase;
  remaining = snapshot.remainingSeconds;
  timerElapsed = snapshot.activeSeconds;
  running = snapshot.status === 'running';
  const timerRing = document.querySelector('.timer-ring'); if (timerRing) { const total = snapshot.durationSeconds || 0; const pct = total ? Math.min(100, Math.max(0, ((total - snapshot.remainingSeconds) / total) * 100)) : 0; timerRing.style.setProperty('--timer-progress', `${pct.toFixed(1)}%`); }
  timerStartedAt = snapshot.startedAt;
  state.pomodoro = snapshot.mode === 'pomodoro'
    ? { phase: snapshot.phase === 'focus' ? 'focus' : 'break', cycle: snapshot.completedIntervals + 1, completedIntervals: snapshot.completedIntervals, cycleTarget: snapshot.cycleTarget }
    : state.pomodoro;
  updateDocumentTitle(snapshot);
  return snapshot;
}

function persistTimerEngine() {
  const snapshot = syncTimerFields();
  if (!snapshot) return;
  localStorage.setItem(timerKey, JSON.stringify({ ...snapshot, savedAt: Date.now() }));
  save();
}

function clearPersistedTimer() {
  localStorage.removeItem(timerKey);
  timerStartedAt = null;
  timerElapsed = 0;
}

function currentTimerConfiguration() {
  const snapshot = timerEngine?.snapshot() || {};
  const mode = snapshot.mode || (timerKind === 'pomodoro' ? 'pomodoro' : 'standard');
  const phase = snapshot.phase || (timerKind === 'focus' || timerKind === 'pomodoro' ? 'focus' : timerKind);
  const taskId = document.querySelector('#session-task')?.value || state.currentTaskId || null;
  const durationInput = document.querySelector('#session-duration')?.value;
  const durationMinutes = !state.sessionDurationExplicit || durationInput === undefined || durationInput === '' ? undefined : Number(durationInput);
  return { mode, phase, taskId: taskId || null, durationMinutes };
}

function configureTimerFromControls({ mode, phase, force = false } = {}) {
  if (!timerEngine) return;
  const current = timerEngine.snapshot();
  if (!force && (current.status === 'running' || current.status === 'paused')) return current;
  const configuration = currentTimerConfiguration();
  const nextMode = mode || configuration.mode;
  const nextPhase = phase || (nextMode === 'pomodoro' ? 'focus' : configuration.phase);
  const durationMinutes = configuration.durationMinutes;
  if (durationMinutes !== undefined && (!Number.isFinite(durationMinutes) || durationMinutes <= 0)) {
    toast('Duration must be a positive number of minutes.', 'warning');
    return null;
  }
  timerEngine.configure({ mode: nextMode, phase: nextPhase, taskId: configuration.taskId, durationMinutes, resetActive: true });
  syncTimerFields();
  return timerEngine.snapshot();
}

function timerEventPayload(event) {
  return {
    startedAt: event.startedAt,
    endedAt: event.endedAt,
    kind: event.kind,
    breakCategory: event.breakCategory,
    activeSeconds: event.activeSeconds,
    plannedSeconds: event.plannedSeconds,
    status: event.status,
    mode: event.mode,
    taskId: event.taskId,
    clientEventId: event.clientEventId,
  };
}

function recordTimerEvent(event, silent = false) {
  if (!event || Number(event.activeSeconds) <= 0) return Promise.resolve(null);
  timerEventQueue = timerEventQueue.then(async () => {
    const local = {
      id: event.clientEventId,
      clientEventId: event.clientEventId,
      kind: event.kind,
      mode: event.mode,
      taskId: event.taskId,
      status: event.status,
      activeSeconds: Number(event.activeSeconds),
      plannedSeconds: Number(event.plannedSeconds),
      minutes: Math.floor(Number(event.activeSeconds) / 60),
      startedAt: event.startedAt,
      endedAt: event.endedAt,
      breakCategory: event.breakCategory,
      recordedAt: event.endedAt,
    };
    const existing = state.sessions.find((session) => session.clientEventId === event.clientEventId);
    if (!existing) state.sessions.push(local);
    save();
    const saved = await api('/focus-sessions', { method: 'POST', body: JSON.stringify(timerEventPayload(event)) });
    if (!silent) toast(saved ? `${event.kind === 'focus' ? 'Focus' : 'Break'} ${event.status === 'completed' ? 'complete' : 'ended early'}. Synced.` : `${event.kind === 'focus' ? 'Focus' : 'Break'} ${event.status === 'completed' ? 'complete' : 'ended early'}. Recorded locally.`, saved ? 'success' : 'warning');
    return { session: saved || local, synced: Boolean(saved) };
  }).catch(() => null);
  return timerEventQueue;
}

async function fillSessionSummary(overlay) {
  const heat = await api('/focus-heatmap?weeks=4&hourDays=28');
  if (!overlay.isConnected || !heat || !Array.isArray(heat.perDay) || !heat.today) return;
  const today = String(heat.today);
  const byDay = new Map(heat.perDay.map((day) => [day.date, Number(day.focusMinutes) || 0]));
  const todayDate = heatDay(today);
  const dow = (todayDate.getUTCDay() + 6) % 7;
  const monday = new Date(todayDate.getTime() - dow * 86400000);
  let weekMinutes = 0;
  const cells = HEAT_WEEKDAYS.map((label, index) => {
    const key = heatKey(new Date(monday.getTime() + index * 86400000));
    const future = key > today;
    const minutes = future ? 0 : byDay.get(key) || 0;
    if (!future) weekMinutes += minutes;
    const level = future ? 'next' : minutes <= 0 ? 'l0' : minutes < 30 ? 'l1' : minutes < 60 ? 'l2' : minutes < 120 ? 'l3' : 'l4';
    const cls = ['ss-day-cell', level, key === today ? 'today' : ''].filter(Boolean).join(' ');
    const aria = future ? `${label}, upcoming` : `${label}, ${minutes ? `${minutes} minutes of focus` : 'no focus recorded'}`;
    return `<div class="ss-day"><i class="${cls}" role="img" aria-label="${esc(aria)}"></i><span>${label}</span></div>`;
  }).join('');
  const weekBox = overlay.querySelector('[data-ss-week]');
  if (weekBox) { weekBox.hidden = false; weekBox.innerHTML = `<p class="ss-week-label">This week</p><div class="ss-days">${cells}</div>`; }
  const extra = overlay.querySelector('[data-ss-extra]');
  const best = heat.bestHour && Number(heat.bestHour.focusSeconds) > 0 ? heat.bestHour : null;
  if (extra) {
    extra.hidden = false;
    extra.innerHTML = best ? `<strong>${esc(heatHourLabel(Number(best.hour)))}</strong><span>Your best hour</span>` : `<strong>${minuteLabel(weekMinutes)}</strong><span>Focus this week</span>`;
  }
}
function showSessionSummary(event, synced) {
  if (document.querySelector('[data-session-summary]') || !document.querySelector('.timer-card')) return;
  const minutes = Math.max(1, Math.round(Number(event?.activeSeconds || 0) / 60));
  const today = focusTodaySummary();
  const breakLabel = Math.max(1, Math.round(Number(timerSettings().shortBreak || 10))) + ' min';
  const overlay = document.createElement('div');
  overlay.className = 'app-dialog-backdrop ss-backdrop';
  overlay.dataset.sessionSummary = 'true';
  overlay.innerHTML = `<div class="app-dialog ss-card" role="dialog" aria-modal="true" aria-labelledby="ss-title"><button class="dialog-close" type="button" data-ss-close aria-label="Close">×</button><div class="ss-top"><span class="ss-badge" aria-hidden="true">✓</span><div><h3 id="ss-title">Focus block complete</h3><p>${minutes} min focus · ${synced ? 'synced to your account' : 'saved on this device'}</p></div></div><div class="ss-stats"><div><strong>${minuteLabel(today.minutes)}</strong><span>Focused today · ${today.sessions} ${today.sessions === 1 ? 'session' : 'sessions'}</span></div><div data-ss-extra hidden></div></div><div class="ss-week" data-ss-week hidden></div><div class="ss-actions"><button class="btn btn-blue" type="button" data-ss-break>Start a ${esc(breakLabel)} break</button><button class="btn btn-soft" type="button" data-ss-today>Back to Today</button></div></div>`;
  document.body.append(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', (click) => { if (click.target === overlay) close(); });
  overlay.querySelector('[data-ss-close]')?.addEventListener('click', close);
  overlay.querySelector('[data-ss-today]')?.addEventListener('click', () => { close(); mountApp('dashboard'); });
  overlay.querySelector('[data-ss-break]')?.addEventListener('click', () => { close(); setTimerMode('short'); startTimer(); });
  enhanceDialog(overlay, close, { initialFocus: '[data-ss-break]' });
  void fillSessionSummary(overlay);
}
function handleTimerEvent(event) {
  if (event?.status === 'completed') playTimerChime(event.kind === 'focus' ? 'focus' : 'break');
  const isPomodoro = event?.mode === 'pomodoro';
  const showSummary = event?.kind === 'focus' && event?.status === 'completed' && !isPomodoro;
  const outcome = recordTimerEvent(event, showSummary);
  if (showSummary) outcome.then((result) => showSessionSummary(event, Boolean(result?.synced)));
  if (isPomodoro && event?.status === 'completed') {
    timerEngine.next();
    persistTimerEngine();
    renderPomodoroOverlay();
  } else { timerEngine.reset(); clearPersistedTimer(); syncTimerFields(); persistTimerEngine(); if (isPomodoro) renderPomodoroOverlay(); else if (!document.querySelector('.stats-grid')) mountApp('room'); }
  return outcome;
}

function initialiseTimerEngine() {
  clearInterval(timer);
  const savedPreferences = { version: state.timerSettingsVersion, timerSettings: state.timerSettings, explicitFocus: state.explicitFocus };
  const migrated = migrateTimerPreferences(savedPreferences);
  state.timerSettings = migrated.settings;
  state.timerSettingsVersion = migrated.version;
  state.explicitFocus = migrated.explicitFocus;
  timerMigrationNotice = migrated.migrationNotice || '';
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(timerKey) || 'null'); } catch { saved = null; }
  timerEngine = new TimerEngine({ preferences: migrated, saved, idFactory: () => `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}` });
  syncTimerFields();
  if (timerMigrationNotice) setTimeout(() => toast(timerMigrationNotice, 'warning'), 0);
  persistTimerEngine();
}

function startFocusBlock() {
  if (!timerEngine) initialiseTimerEngine();
  const snap = timerEngine.snapshot();
  const focusActive = snap.mode === 'standard' && snap.phase === 'focus' && (snap.status === 'running' || snap.status === 'paused');
  if (!focusActive) {
    state.sessionDurationExplicit = false;
    timerEngine.configure({ mode: 'standard', phase: 'focus', taskId: state.currentTaskId || null, resetActive: true });
    persistTimerEngine();
  }
  mountApp('room');
  startTimer();
}

function startTimer() {
  if (!timerEngine) initialiseTimerEngine();
  const snapshot = timerEngine.snapshot();
  if (snapshot.status === 'ready' || snapshot.status === 'completed' || snapshot.status === 'cancelled') {
    const configured = configureTimerFromControls({ mode: snapshot.mode, phase: snapshot.phase });
    if (!configured) return;
  }
  primeTimerAudio();
  timerEngine.start(Date.now());
  syncTimerFields();
  persistTimerEngine();
  clearInterval(timer);
  timer = setInterval(() => {
    const event = timerEngine.tick(Date.now());
    syncTimerFields();
    if (event) handleTimerEvent(event);
    else persistTimerEngine();
    if (document.querySelector('[data-pomodoro-overlay]')) renderPomodoroOverlay();
    else if (document.querySelector('.timer')) document.querySelector('.timer').textContent = timerLabel();
  }, 250);
  if (timerEngine.snapshot().mode === 'pomodoro') renderPomodoroOverlay();
  else mountApp('room');
}

function pauseTimer() {
  if (!timerEngine) return;
  timerEngine.pause(Date.now());
  clearInterval(timer);
  syncTimerFields();
  persistTimerEngine();
  if (document.querySelector('[data-pomodoro-overlay]')) renderPomodoroOverlay();
  else mountApp('room');
}

function resetTimer() {
  if (!timerEngine) return;
  clearInterval(timer);
  timerEngine.reset();
  clearPersistedTimer();
  syncTimerFields();
  persistTimerEngine();
  if (document.querySelector('[data-pomodoro-overlay]')) { document.querySelector('[data-pomodoro-overlay]')?.remove(); }
  mountApp('room');
}

function finishTimer() {
  if (!timerEngine) return;
  clearInterval(timer);
  const event = timerEngine.cancel(Date.now());
  if (event) handleTimerEvent(event);
  else { timerEngine.reset(); clearPersistedTimer(); syncTimerFields(); persistTimerEngine(); mountApp('room'); }
}

function skipTimer() {
  if (!timerEngine) return;
  clearInterval(timer);
  const snapshot = timerEngine.snapshot();
  if (snapshot.mode === 'pomodoro' && snapshot.phase !== 'focus') {
    timerEngine.next();
    persistTimerEngine();
    renderPomodoroOverlay();
    return;
  }
  const event = timerEngine.cancel(Date.now());
  if (event) handleTimerEvent(event);
  else { timerEngine.reset(); clearPersistedTimer(); syncTimerFields(); persistTimerEngine(); mountApp('room'); }
}

function completeTimer() {
  if (!timerEngine) return;
  const event = timerEngine.tick(Date.now());
  if (event) handleTimerEvent(event);
}

function setTimerMode(mode) {
  if (!timerEngine) initialiseTimerEngine();
  const current = timerEngine.snapshot();
  if (current.status === 'running' || current.status === 'paused') {
    toast('Pause or end the current timer before changing mode.', 'warning');
    mountApp('room');
    return;
  }
  const phase = mode === 'focus' ? 'focus' : (mode === 'pomodoro' ? 'focus' : mode);
  const nextMode = mode === 'pomodoro' ? 'pomodoro' : 'standard';
  state.sessionDurationExplicit = false;
  timerEngine.configure({ mode: nextMode, phase, taskId: state.currentTaskId || null, resetActive: true });
  persistTimerEngine();
  if (nextMode === 'pomodoro') renderPomodoroOverlay();
  else mountApp('room');
}

function startPomodoro() {
  if (!timerEngine) initialiseTimerEngine();
  const current = timerEngine.snapshot();
  if (current.mode === 'standard' && (current.status === 'running' || current.status === 'paused')) {
    toast('End the Standard Focus interval before entering Pomodoro.', 'warning');
    return;
  }
  if (current.mode !== 'pomodoro' || current.status === 'completed' || current.status === 'cancelled') {
    state.sessionDurationExplicit = false;
    const configured = configureTimerFromControls({ mode: 'pomodoro', phase: 'focus', force: true });
    if (!configured) return;
  }
  renderPomodoroOverlay();
  startTimer();
}

function renderPomodoroOverlay() {
  let overlay = document.querySelector('[data-pomodoro-overlay]');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'pomodoro-overlay';
    overlay.dataset.pomodoroOverlay = 'true';
    overlay.innerHTML = `<div class="pomodoro-chamber"><div class="eyebrow"><i></i> Pomodoro chamber</div><h2 data-pomodoro-title>Focus interval</h2><div class="pomodoro-ring"><div class="pomodoro-countdown" data-pomodoro-countdown></div></div><p class="muted" data-pomodoro-task></p><p class="muted" data-pomodoro-cycle></p><div class="timer-controls"><button class="btn btn-blue" data-pomodoro-pause>Pause</button><button class="btn btn-soft" data-pomodoro-skip>Skip break</button><button class="btn btn-danger" data-pomodoro-end>End session</button><button class="btn btn-ghost" data-pomodoro-exit>Exit overlay</button></div></div>`;
    document.body.append(overlay);
    overlay.addEventListener('click', (event) => {
      if (event.target.closest('[data-pomodoro-pause]')) { if (timerEngine?.snapshot().status === 'running') pauseTimer(); else startTimer(); }
      if (event.target.closest('[data-pomodoro-skip]')) skipTimer();
      if (event.target.closest('[data-pomodoro-end]')) { finishTimer(); overlay.remove(); }
      if (event.target.closest('[data-pomodoro-exit]')) overlay.remove();
    });
  }
  const snapshot = syncTimerFields() || {};
  const pomodoro = snapshot.mode === 'pomodoro';
  if (!pomodoro) { overlay.remove(); return; }
  const isBreak = snapshot.phase !== 'focus';
  overlay.querySelector('[data-pomodoro-title]').textContent = isBreak ? `${snapshot.phase === 'long' ? 'Long' : 'Short'} recovery break` : 'Focus interval';
  overlay.querySelector('[data-pomodoro-countdown]').textContent = timerDisplay(snapshot);
  const task = snapshot.taskId ? state.tasks.find((item) => String(item.id) === String(snapshot.taskId)) : null;
  overlay.querySelector('[data-pomodoro-task]').textContent = task ? `Task: ${task.title}` : 'No task selected';
  overlay.querySelector('[data-pomodoro-cycle]').textContent = `Completed ${snapshot.completedIntervals} of ${snapshot.cycleTarget} focus intervals`;
  overlay.querySelector('[data-pomodoro-pause]').textContent = snapshot.status === 'running' ? 'Pause' : 'Resume';
  overlay.querySelector('[data-pomodoro-skip]').hidden = !isBreak;
  const ring = overlay.querySelector('.pomodoro-ring');
  const progress = timerProgress(snapshot);
  ring.style.background = `conic-gradient(#68a0ff ${progress * 360}deg, #182332 ${progress * 360}deg)`;
}

let studyMediaClient = null;
let studyMediaPodId = '';
const studyMediaUi = { presence: 'offline', media: 'offline', participants: 0, microphone: false, camera: false, error: '', lastError: '', lastErrorAt: 0 };

function isRealPodRoom() {
  const podId = state.pod?.id;
  return Boolean(state.room && podId && !String(podId).startsWith('local-'));
}

function studyMediaStatusLabel() {
  if (studyMediaUi.error) return `Media unavailable: ${studyMediaUi.error}`;
  if (!studyMediaClient) return 'Not joined · microphone and camera off';
  if (studyMediaUi.presence === 'joining') return 'Joining live media…';
  if (studyMediaUi.presence === 'reconnecting') return 'Reconnecting to live media…';
  if (studyMediaUi.presence === 'degraded') return 'Live media connection is degraded';
  if (studyMediaUi.media === 'requesting') return 'Requesting device permission…';
  if (studyMediaUi.media === 'unavailable') return 'Live media is unavailable in this browser';
  if (studyMediaUi.media === 'connected') return 'Live media connected';
  if (studyMediaUi.media === 'enabled') return 'Connected · media enabled';
  if (studyMediaUi.presence === 'online') return 'Connected · microphone and camera off';
  return 'Not joined · microphone and camera off';
}

function updateStudyMediaUi() {
  const panel = document.querySelector('[data-study-media]');
  if (!panel) return;
  const client = studyMediaClient;
  const joined = Boolean(client?.joined);
  const joining = Boolean(client && ['joining', 'reconnecting'].includes(studyMediaUi.presence));
  const status = panel.querySelector('[data-rtc-status]');
  const participants = panel.querySelector('[data-rtc-participants]');
  const joinButton = panel.querySelector('[data-rtc-join]');
  const microphoneButton = panel.querySelector('[data-rtc-microphone]');
  const cameraButton = panel.querySelector('[data-rtc-camera]');
  if (status) status.textContent = studyMediaStatusLabel();
  if (participants) {
    const count = Math.max(0, Number(studyMediaUi.participants) || 0);
    participants.textContent = `${count} ${count === 1 ? 'participant' : 'participants'}`;
  }
  if (joinButton) {
    joinButton.hidden = joined;
    joinButton.disabled = joining;
    joinButton.textContent = joining ? 'Joining…' : 'Join live media';
  }
  for (const [button, enabled, label] of [[microphoneButton, studyMediaUi.microphone, 'microphone'], [cameraButton, studyMediaUi.camera, 'camera']]) {
    if (!button) continue;
    button.disabled = !joined || joining || button.dataset.pending === 'true';
    button.textContent = enabled ? `Disable ${label}` : `Enable ${label}`;
    button.setAttribute('aria-pressed', String(enabled));
  }
  renderStudyMediaLocalStream(client);
}

function updateStudyMediaStatus(status, source) {
  if (source && studyMediaClient && source !== studyMediaClient) return;
  studyMediaUi.presence = status?.presenceStatus || status?.presence || studyMediaUi.presence;
  studyMediaUi.media = status?.mediaStatus || status?.media || studyMediaUi.media;
  if (['joined', 'heartbeat', 'audio-enabled', 'video-enabled', 'audio-disabled', 'video-disabled'].includes(status?.reason)) studyMediaUi.error = '';
  if (status?.reason === 'media-device-unavailable') studyMediaUi.error = 'device access is unavailable';
  if (status?.reason === 'request-camera-denied' || status?.reason === 'request-audio-denied') studyMediaUi.error = 'permission was denied';
  if (source) {
    studyMediaUi.microphone = Boolean(source.microphoneEnabled);
    studyMediaUi.camera = Boolean(source.cameraEnabled);
  }
  updateStudyMediaUi();
}

function renderStudyMediaStream(stream, participant, local = false) {
  const stage = document.querySelector('[data-rtc-stage]');
  if (!stage) return;
  const key = local ? 'local' : String(participant?.sessionId || '');
  if (!key) return;
  const tile = [...stage.children].find((item) => item.dataset.rtcStream === key);
  if (!stream) { tile?.remove(); return; }
  const nextTile = tile || document.createElement('div');
  nextTile.dataset.rtcStream = key;
  nextTile.className = 'rtc-tile';
  nextTile.style.cssText = 'position:relative;min-width:120px;min-height:78px;border-radius:11px;overflow:hidden;background:#182332;display:grid;place-items:center';
  let video = nextTile.querySelector('video');
  if (!video) { video = document.createElement('video'); video.autoplay = true; video.playsInline = true; nextTile.append(video); }
  video.muted = local;
  video.srcObject = stream;
  video.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
  let label = nextTile.querySelector('[data-rtc-label]');
  if (!label) { label = document.createElement('span'); label.dataset.rtcLabel = 'true'; label.style.cssText = 'position:absolute;left:7px;bottom:6px;color:#fff;background:rgba(0,0,0,.55);border-radius:6px;padding:3px 6px;font-size:10px'; nextTile.append(label); }
  label.textContent = local ? 'You' : (participant?.displayName || 'Participant');
  if (!tile) stage.append(nextTile);
}

function renderStudyMediaLocalStream(client = studyMediaClient) { renderStudyMediaStream(client?.cameraEnabled ? client.getLocalStream?.() : null, { displayName: state.user.name }, true); }

function reportStudyMediaError(error, source) {
  if (source && studyMediaClient && source !== studyMediaClient) return;
  const message = String(error?.message || error || 'The live media connection could not start').trim().slice(0, 140);
  studyMediaUi.error = message;
  studyMediaUi.media = studyMediaUi.media === 'offline' ? 'error' : studyMediaUi.media;
  updateStudyMediaUi();
  const now = Date.now();
  if (studyMediaUi.lastError !== message || now - studyMediaUi.lastErrorAt > 5000) {
    studyMediaUi.lastError = message;
    studyMediaUi.lastErrorAt = now;
    toast(`Live media unavailable: ${message}`, 'warning');
  }
}

async function destroyStudyMedia() {
  const client = studyMediaClient;
  studyMediaClient = null;
  studyMediaPodId = '';
  studyMediaUi.presence = 'offline';
  studyMediaUi.media = 'offline';
  studyMediaUi.participants = 0;
  studyMediaUi.microphone = false;
  studyMediaUi.camera = false;
  studyMediaUi.error = '';
  document.querySelector('[data-rtc-stage]')?.replaceChildren();
  updateStudyMediaUi();
  if (!client) return;
  try {
    await client.destroy();
  } catch (error) {
    reportStudyMediaError(error);
  }
}

async function joinStudyMedia() {
  if (!isRealPodRoom()) {
    toast('Live media is available in a connected pod only.', 'warning');
    return;
  }
  const podId = String(state.pod.id);
  if (studyMediaClient && studyMediaPodId !== podId) await destroyStudyMedia();
  if (studyMediaClient?.joined || studyMediaUi.presence === 'joining') return;
  studyMediaUi.error = '';
  studyMediaUi.presence = 'joining';
  studyMediaUi.media = 'offline';
  updateStudyMediaUi();
  if (typeof globalThis.RTCPeerConnection !== 'function') {
    studyMediaUi.presence = 'offline';
    studyMediaUi.media = 'unavailable';
    reportStudyMediaError(new Error('WebRTC is unavailable in this browser'));
    updateStudyMediaUi();
    return;
  }
  let client;
  client = new StudyMedia({
    podId,
    api,
    onStatus: (status) => updateStudyMediaStatus(status, client),
    onParticipants: (participants) => {
      if (studyMediaClient !== client) return;
      studyMediaUi.participants = Array.isArray(participants) ? participants.length : 0;
      updateStudyMediaUi();
    },
    onStream: (stream, participant) => {
      if (studyMediaClient !== client) return;
      renderStudyMediaStream(stream, participant);
    },
    onError: (error) => reportStudyMediaError(error, client),
  });
  studyMediaClient = client;
  studyMediaPodId = podId;
  try {
    await client.join();
    if (studyMediaClient !== client || !state.room || !isRealPodRoom()) {
      await client.destroy();
      return;
    }
    updateStudyMediaStatus(client.lastStatus || { presenceStatus: 'online', mediaStatus: 'offline' }, client);
    updateStudyMediaUi();
    toast('Live media joined. Microphone and camera stay off until you enable them.');
  } catch (error) {
    reportStudyMediaError(error, client);
    if (studyMediaClient === client) {
      studyMediaClient = null;
      studyMediaPodId = '';
      try { await client.destroy(); } catch (cleanupError) { reportStudyMediaError(cleanupError); }
      studyMediaUi.presence = 'offline';
      studyMediaUi.media = 'error';
      updateStudyMediaUi();
    } else {
      try { await client.destroy(); } catch { /* cleanup is best effort */ }
    }
  }
}

async function setStudyMediaDevice(kind) {
  const client = studyMediaClient;
  if (!client?.joined) {
    toast('Join live media before enabling a device.', 'warning');
    return;
  }
  const isMicrophone = kind === 'microphone';
  const button = document.querySelector(isMicrophone ? '[data-rtc-microphone]' : '[data-rtc-camera]');
  const enabled = isMicrophone ? !Boolean(client.microphoneEnabled) : !Boolean(client.cameraEnabled);
  if (button) button.dataset.pending = 'true';
  try {
    if (isMicrophone) await client.enableMicrophone(enabled);
    else await client.enableCamera(enabled);
    studyMediaUi.error = '';
    studyMediaUi.microphone = Boolean(client.microphoneEnabled);
    studyMediaUi.camera = Boolean(client.cameraEnabled);
    updateStudyMediaUi();
  } catch (error) {
    reportStudyMediaError(error, client);
  } finally {
    if (button) delete button.dataset.pending;
    updateStudyMediaUi();
  }
}

function enhanceStudyMediaControl() {
  const current = document.querySelector('[data-study-media]');
  if (!isRealPodRoom()) {
    current?.remove();
    if (studyMediaClient) void destroyStudyMedia();
    return;
  }
  const podId = String(state.pod.id);
  if (studyMediaClient && studyMediaPodId !== podId) void destroyStudyMedia();
  if (current) {
    updateStudyMediaUi();
    return;
  }
  const roomHero = document.querySelector('.room-hero');
  if (!roomHero) return;
  const panel = document.createElement('section');
  panel.className = 'card';
  panel.dataset.studyMedia = 'true';
  panel.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px;padding:13px 16px';
  panel.innerHTML = '<div style="min-width:180px"><strong style="font-size:12px">Live media</strong><div class="muted" data-rtc-status aria-live="polite">Not joined · microphone and camera off</div><div class="muted" data-rtc-participants>0 participants</div></div><div style="display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap"><button type="button" class="btn btn-soft" data-rtc-join>Join live media</button><button type="button" class="btn btn-soft" data-rtc-microphone disabled>Enable microphone</button><button type="button" class="btn btn-soft" data-rtc-camera disabled>Enable camera</button></div>';
  const stage = document.createElement('div');
  stage.dataset.rtcStage = 'true';
  stage.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;width:100%';
  panel.prepend(stage);
  roomHero.after(panel);
  panel.querySelector('[data-rtc-join]')?.addEventListener('click', joinStudyMedia);
  panel.querySelector('[data-rtc-microphone]')?.addEventListener('click', () => setStudyMediaDevice('microphone'));
  panel.querySelector('[data-rtc-camera]')?.addEventListener('click', () => setStudyMediaDevice('camera'));
  updateStudyMediaUi();
}

function leaveStudyRoom() {
  const podId = state.pod?.id;
  return destroyStudyMedia().then(async () => {
    if (podId && !String(podId).startsWith('local-')) { const left = await api(`/pods/${encodeURIComponent(podId)}/leave`, { method: 'POST' }); if (!left?.left) { toast('You could not leave the pod. Check your connection and try again.', 'warning'); return; } }
    state.room = false;
    clearInterval(timer);
    clearInterval(syncTimer);
    running = false;
    save();
    mountApp('room');
    toast('You left the room.');
  });
}

function applySessionDuration() {
  if (!timerEngine) initialiseTimerEngine();
  const input = document.querySelector('#session-duration');
  const minutes = Math.round(Number(input?.value));
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
    toast('Enter a timer duration from 1 to 1440 minutes.', 'warning');
    input?.focus();
    return;
  }
  const current = timerEngine.snapshot();
  if (current.status === 'running' || current.status === 'paused') {
    toast('Pause or finish the current timer before changing its duration.', 'warning');
    return;
  }
  state.sessionDurationExplicit = true;
  const configured = configureTimerFromControls({ mode: current.mode, phase: current.phase, force: true });
  if (!configured) return;
  input.value = String(Math.round(configured.durationSeconds / 60));
  persistTimerEngine();
  const display = document.querySelector('.timer');
  if (display) display.textContent = timerDisplay(configured);
  toast(`Timer set to ${input.value} minutes for this interval.`);
}

function ensureSessionDurationControl() {
  const input = document.querySelector('#session-duration');
  const field = input?.closest('.form-field');
  if (!input || !field || field.querySelector('[data-session-duration-apply]')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-soft';
  button.dataset.sessionDurationApply = 'true';
  button.textContent = 'Apply duration';
  button.addEventListener('click', applySessionDuration);
  field.append(button);
}

function enhanceRoom() {
  const roomCard = document.querySelector('.timer-card');
  if (!roomCard) return;
  const focusOption = roomCard.querySelector('#timer-mode option[value="focus"]');
  if (focusOption) focusOption.textContent = `Focus · ${state.timerSettings.focus} min`;
  const controls = roomCard.querySelector('.timer-controls');
  if (controls && !controls.querySelector('[data-pomodoro-start]') && !['running', 'paused'].includes(timerEngine?.snapshot().status)) {
    const button = document.createElement('button'); button.className = 'btn btn-soft'; button.dataset.pomodoroStart = 'true'; button.textContent = `Start Pomodoro · ${state.timerSettings.pomodoro} min`; button.addEventListener('click', startPomodoro); controls.append(button);
  }
  if (!roomCard.querySelector('#session-task')) {
    const setup = document.createElement('div'); setup.className = 'session-setup'; setup.innerHTML = `<div class="form-field"><label for="session-task">Task for this session <span class="muted">(optional)</span></label><select id="session-task" class="select"><option value="">No task selected</option>${state.tasks.map((task) => `<option value="${esc(task.id)}">${esc(task.title)}</option>`).join('')}</select></div><div class="form-field"><label for="session-duration">Custom duration (minutes)</label><input id="session-duration" class="input" type="number" min="1" max="1440" value="${timerEngine?.snapshot().mode === 'pomodoro' ? state.timerSettings.pomodoro : state.timerSettings.focus}"></div>`; roomCard.append(setup); setup.querySelector('#session-duration').addEventListener('input', () => { state.sessionDurationExplicit = true; });
    const snapshot = timerEngine?.snapshot(); if (snapshot?.taskId) setup.querySelector('#session-task').value = snapshot.taskId; if (snapshot?.durationSeconds) setup.querySelector('#session-duration').value = Math.max(1, Math.round(snapshot.durationSeconds / 60));
  }
  addTimerControls();
  ensureSessionDurationControl();
  enhanceRoomLearningContext();
  enhanceStudyMediaControl();
  scrollChatToEnd();
}

function saveTimerSettings() {
  const read = (id, fallback) => Math.max(1, Math.min(1440, Math.round(Number(document.querySelector(id)?.value) || fallback)));
  state.timerSettings = { ...state.timerSettings, focus: read('#timer-focus', 60), pomodoro: read('#timer-pomodoro', 25), shortBreak: read('#timer-short', 10), longBreak: read('#timer-long', 20), pomodoroIntervals: Math.min(12, Math.max(1, Math.round(Number(document.querySelector('#timer-intervals')?.value) || 4))) };
  state.timerSettingsVersion = 2;
  state.explicitFocus = true;
  timerEngine?.setPreferences(timerEnginePreferences());
  persistTimerEngine();
  void api('/preferences', { method: 'PUT', body: JSON.stringify({ version: 2, settings: state.timerSettings, explicitFocus: state.explicitFocus }) });
  toast('Timer defaults saved.');
}

function resetTimerSettings() {
  state.timerSettings = { focus: 60, pomodoro: 25, shortBreak: 10, longBreak: 20, breakfast: 30, lunch: 45, dinner: 45, snack: 15, rest: 10, custom: 20, pomodoroIntervals: 4 };
  state.timerSettingsVersion = 2; state.explicitFocus = false;
  timerEngine?.setPreferences(timerEnginePreferences());
  if (timerEngine && !['running', 'paused'].includes(timerEngine.snapshot().status)) timerEngine.reset();
  save(); persistTimerEngine(); toast('Timer defaults restored.'); mountApp('profile');
}

function authDialog(mode = 'login') {
  const register = mode === 'register';
  const body = `<p class="muted">${register ? 'Create an account to sync tasks, focus history and your private profile across supported devices.' : 'Use your PunkPod account for server-backed tasks, sessions and profile data.'}</p>${register ? '<div class="form-field"><label for="auth-name">Name</label><input id="auth-name" class="input" maxlength="120"></div>' : ''}<div class="form-field"><label for="auth-email">Email</label><input id="auth-email" class="input" type="email" autocomplete="email" required></div><div class="form-field"><label for="auth-password">Password</label><input id="auth-password" class="input" type="password" minlength="8" autocomplete="${register ? 'new-password' : 'current-password'}" required></div><p class="muted" data-auth-error></p>`;
  const modal = openDialog(register ? 'Create your PunkPod account' : 'Sign in to PunkPod', body, `${register ? '' : '<button class="btn btn-ghost" data-auth-forgot>Forgot password?</button>'}<button class="btn btn-ghost" data-auth-toggle>${register ? 'Already have an account?' : 'Create an account'}</button><button class="btn btn-blue" data-auth-submit>${register ? 'Create account' : 'Sign in'}</button>`);
  modal.querySelector('[data-auth-toggle]').addEventListener('click', () => { modal.remove(); authDialog(register ? 'login' : 'register'); });
  modal.querySelector('[data-auth-forgot]')?.addEventListener('click', async () => { const error = modal.querySelector('[data-auth-error]'); const email = modal.querySelector('#auth-email').value.trim(); if (!email) { error.textContent = 'Enter your email first, then choose Forgot password.'; modal.querySelector('#auth-email').focus(); return; } await api('/auth/reset/request', { method: 'POST', body: JSON.stringify({ email }) }); error.textContent = 'If that email is registered, reset instructions were sent.'; });
  modal.querySelector('[data-auth-submit]').addEventListener('click', async () => { const submit = modal.querySelector('[data-auth-submit]'); const error = modal.querySelector('[data-auth-error]'); const email = modal.querySelector('#auth-email').value.trim(); const password = modal.querySelector('#auth-password').value; const name = modal.querySelector('#auth-name')?.value.trim(); if (!email || password.length < 8 || (register && !name)) { error.textContent = register ? 'Enter a name, valid email and password of at least 8 characters.' : 'Enter a valid email and password of at least 8 characters.'; return; } submit.disabled = true; submit.textContent = register ? 'Creating…' : 'Signing in…'; const result = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body: JSON.stringify(register ? { name, email, password } : { email, password }) }); if (!result?.user) { submit.disabled = false; submit.textContent = register ? 'Create account' : 'Sign in'; error.textContent = 'We could not complete that request. Check the details and try again.'; return; } state.user.id = result.user.id; state.user.name = result.user.name || state.user.name; state.user.initials = state.user.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase(); state.tasks = []; state.messages = []; state.privateMessages = {}; state.sessions = []; state.studyDays = []; state.streak = 0; state.achievements = []; state.pod = null; state.matched = false; state.room = false; state.privateWith = null; state.privateUserId = null; state.sessionLearningContext = null; state.user.path = ''; state.user.language = 'English'; state.authenticated = true; save(); modal.remove(); toast(register ? 'Account created. Your session is active.' : 'Signed in.'); await syncRemotePreferences(); await syncRemoteTasks(); await syncTaxonomy(); await syncLearningProfiles(); await syncRemoteProfile(); mountApp('dashboard'); if (learningProfileNeedsOnboarding()) setTimeout(() => openLearningWizard({ afterSave: 'dashboard' }), 80); });
}

document.addEventListener('click', (event) => { const account = event.target.closest?.('[data-action="auth"]'); if (account) { event.preventDefault(); event.stopImmediatePropagation(); if (state.authenticated) mountApp('profile'); else authDialog('login'); return; } if (event.target.closest?.('[data-action="profile"]')) queueMicrotask(updateProfileMediaCopy); }, true);
document.addEventListener('click', (event) => { if (!event.target.closest?.('[data-action="save-timer-settings"]')) return; const read = (id, fallback) => Math.max(1, Math.min(1440, Math.round(Number(document.querySelector(id)?.value) || fallback))); state.timerSettings = { ...state.timerSettings, focus: read('#timer-focus', 60), pomodoro: read('#timer-pomodoro', 25), shortBreak: read('#timer-short', 10), longBreak: read('#timer-long', 20), pomodoroIntervals: Math.min(12, Math.max(1, Math.round(Number(document.querySelector('#timer-intervals')?.value) || 4))) }; state.timerSettingsVersion = 2; state.explicitFocus = true; timerEngine?.setPreferences(timerEnginePreferences()); persistTimerEngine(); api('/preferences', { method: 'PUT', body: JSON.stringify({ version: 2, settings: state.timerSettings, explicitFocus: state.explicitFocus }) }); }, true);

initialiseTimerEngine();
function syncPomodoroVisual() { if (document.querySelector('[data-pomodoro-overlay]')) renderPomodoroOverlay(); const focusOption = document.querySelector('#timer-mode option[value="focus"]'); if (focusOption) focusOption.textContent = `Focus · ${state.timerSettings.focus} min`; document.querySelector('[data-action="save-timer-settings"]')?.replaceChildren(document.createTextNode('Save as default')); ensureSessionDurationControl(); normalizeStatsFallback(); updateProfileMediaCopy(); }
let remoteTasksLoaded = false;
async function syncRemoteTasks() { const rows = await api('/tasks'); if (!Array.isArray(rows)) return; remoteTasksLoaded = true; state.tasks = rows.map((row) => ({ ...row, id: row.id, title: row.title, meta: row.metadata || row.meta || '', period: row.period || 'today', position: Number(row.position) || 0, done: Number(row.completed) === 1, completed: Number(row.completed) === 1 ? 1 : 0 })); save(); if (document.querySelector('.dash-grid')) enhanceDashboard(); }
async function syncRemotePreferences() { const preferences = await api('/preferences'); if (!preferences?.timerSettings) return; state.timerSettings = { ...state.timerSettings, ...preferences.timerSettings }; state.timerSettingsVersion = preferences.version || 2; if (preferences.dailyGoalMinutes !== undefined && Number.isFinite(Number(preferences.dailyGoalMinutes))) { state.dailyGoalMinutes = Math.min(1440, Math.max(0, Math.round(Number(preferences.dailyGoalMinutes)))); renderGoalCard(); } timerEngine?.setPreferences(timerEnginePreferences()); save(); }
async function restoreAuthenticatedSession() { const result = await api('/auth/me'); if (!result?.user) return false; state.user.id = result.user.id; state.user.name = result.user.name || state.user.name; state.user.initials = state.user.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase(); state.authenticated = true; await syncTaxonomy(); await syncLearningProfiles(); await syncRemoteProfile(); save(); return true; }
async function syncRemoteProfile() {
  if (!state.authenticated) return null;
  const data = await api('/profile');
  if (!data?.id) return null;
  state.user.gender = data.gender || state.user.gender || 'unspecified';
  state.user.age = data.age ?? state.user.age ?? null;
  state.user.matchingPreference = data.matchingPreference || 'any';
  if (data.avatarId) state.user.avatarId = data.avatarId;
  state.matchingPreference = state.user.gender === 'female' && state.user.matchingPreference === 'women-only' ? 'women-only' : 'any';
  save();
  return data;
}
function syncWomenOnlyFields() {
  const genderSelect = document.querySelector('#profile-gender');
  const selectedGender = genderSelect ? genderSelect.value : (state.user.gender || 'unspecified');
  const female = selectedGender === 'female';
  const field = document.querySelector('[data-women-only-field]');
  if (field) field.hidden = !female;
  const pref = document.querySelector('#profile-preference');
  if (pref && !female) pref.value = 'any';
}
function applyProfileFormValues() {
  const gender = document.querySelector('#profile-gender');
  if (gender) gender.value = state.user.gender || 'unspecified';
  syncWomenOnlyFields();
}
document.addEventListener('change', (event) => { if (event.target?.id === 'profile-gender') syncWomenOnlyFields(); });
let heatSelectedDate = '';
const HEAT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HEAT_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const heatDay = (value) => new Date(`${value}T00:00:00Z`);
const heatKey = (date) => date.toISOString().slice(0, 10);
function heatHourLabel(hour) {
  const part = (value) => { const h = ((value % 24) + 24) % 24; return h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`; };
  const from = part(hour); const to = part(hour + 1);
  return from.slice(-2) === to.slice(-2) ? `${from.slice(0, -2).trim()}–${to}` : `${from}–${to}`;
}
function heatDuration(seconds) {
  const value = Number(seconds || 0); const total = Math.floor(value / 60); const h = Math.floor(total / 60); const m = total % 60;
  if (value > 0 && total < 1) return 'less than 1 min';
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m} min`;
}
function heatCardsHtml(heat) {
  if (!heat || !Array.isArray(heat.perDay) || !heat.today) return '';
  const weeks = Math.min(53, Math.max(1, Number(heat.weeks) || 20));
  const todayKey = String(heat.today);
  const today = heatDay(todayKey);
  const perDay = new Map(heat.perDay.map((day) => [day.date, day]));
  const sinceMonday = (today.getUTCDay() + 6) % 7;
  const firstMonday = new Date(today.getTime() - (sinceMonday + 7 * (weeks - 1)) * 86400000);
  let months = ''; let lastMonth = -1;
  for (let col = 0; col < weeks; col += 1) {
    const month = new Date(firstMonday.getTime() + (col * 7 + 3) * 86400000).getUTCMonth();
    if (month !== lastMonth) { months += `<span style="--hm-col:${col}">${HEAT_MONTHS[month]}</span>`; lastMonth = month; }
  }
  let cells = ''; let activeDays = 0;
  for (let col = 0; col < weeks; col += 1) {
    for (let row = 0; row < 7; row += 1) {
      const date = new Date(firstMonday.getTime() + (col * 7 + row) * 86400000);
      const key = heatKey(date);
      if (key > todayKey) { cells += '<span class="heat-cell heat-future" aria-hidden="true"></span>'; continue; }
      const seconds = Number(perDay.get(key)?.focusSeconds || 0);
      const mins = Math.floor(seconds / 60);
      const level = seconds <= 0 ? 0 : mins < 30 ? 1 : mins < 60 ? 2 : mins < 120 ? 3 : 4;
      const text = seconds <= 0 ? 'no focus recorded' : mins < 1 ? 'less than 1 minute of focus' : `${mins} ${mins === 1 ? 'minute' : 'minutes'} of focus`;
      if (seconds > 0) activeDays += 1;
      const isToday = key === todayKey;
      const isChosen = key === heatSelectedDate;
      const label = `${HEAT_WEEKDAYS[row]}, ${date.getUTCDate()} ${HEAT_MONTHS[date.getUTCMonth()]}${isToday ? ' (today)' : ''}: ${text}`;
      cells += `<button type="button" class="heat-cell l${level}${isToday ? ' today' : ''}${isChosen ? ' selected' : ''}" data-heat-date="${key}" data-heat-text="${text}" aria-label="${label}" aria-pressed="${isChosen ? 'true' : 'false'}"></button>`;
    }
  }
  const hours = Array.isArray(heat.perHour) ? heat.perHour : [];
  const best = heat.bestHour && Number(heat.bestHour.focusSeconds) > 0 ? heat.bestHour : null;
  let bestHtml;
  if (best) {
    const max = Math.max(1, ...hours.map((row) => Number(row.focusSeconds || 0)));
    const bars = hours.map((row) => `<i${Number(row.hour) === Number(best.hour) ? ' class="peak"' : ''} style="height:${Math.max(3, Math.round(Number(row.focusSeconds || 0) / max * 100))}%"></i>`).join('');
    const range = heatHourLabel(Number(best.hour));
    bestHtml = `<div class="best-hour-main"><strong>${range}</strong><span>Your strongest focus hour</span></div><div class="hour-strip" role="img" aria-label="Focus time by hour of day. The tallest bar is ${esc(range)}.">${bars}</div><div class="hour-labels"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div><p class="best-hour-note">You focused ${heatDuration(best.focusSeconds)} in this hour over the last ${Number(heat.hourDays) || 28} days.</p>`;
  } else {
    bestHtml = emptyState('◷', 'No focus time in the last 4 weeks', 'Your strongest focus hour will show here after a few sessions.', true);
  }
  return `<div class="stats-charts stats-heat-row" data-heat-row><section class="card stats-chart-card stats-heat-card"><div class="card-head"><div><h3>Study heatmap · last ${weeks} weeks</h3><p>Each column is one week (Mon to Sun) · each square is one day</p></div><b style="color:var(--blue)">${activeDays} active ${activeDays === 1 ? 'day' : 'days'}</b></div><div class="hm"><div class="hm-months" aria-hidden="true">${months}</div><div class="hm-main"><div class="hm-days" aria-hidden="true"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span>Sun</span></div><div class="heatmap" role="group" aria-label="Study heatmap for the last ${weeks} weeks. Each column is one week, each square is one day.">${cells}</div></div></div><div class="heatmap-foot"><div class="heatmap-legend"><span>Less</span><i class="heat-cell l0"></i><i class="heat-cell l1"></i><i class="heat-cell l2"></i><i class="heat-cell l3"></i><i class="heat-cell l4"></i><span>More</span><span class="heat-today-key"><i class="heat-cell today"></i>Today</span></div><p class="heatmap-info" data-heat-info aria-live="polite"></p></div></section><section class="card stats-chart-card stats-best-hour-card"><div class="card-head"><div><h3>Best hour</h3><p>From your recorded focus sessions</p></div></div>${bestHtml}</section></div>`;
}
function wireHeatGrid(grid, heat) {
  const row = grid.querySelector('[data-heat-row]');
  if (!row || !heat) return;
  const info = row.querySelector('[data-heat-info]');
  const cells = [...row.querySelectorAll('button.heat-cell[data-heat-date]')];
  if (!info || !cells.length) return;
  const defaultText = 'Hover or tap a square to see its date and minutes.';
  const labelFor = (btn) => { const date = heatDay(btn.dataset.heatDate); return `${HEAT_WEEKDAYS[(date.getUTCDay() + 6) % 7]}, ${date.getUTCDate()} ${HEAT_MONTHS[date.getUTCMonth()]} · ${btn.dataset.heatText}`; };
  const mark = (btn) => { info.textContent = labelFor(btn); info.classList.add('active'); cells.forEach((cell) => { cell.classList.toggle('selected', cell === btn); cell.setAttribute('aria-pressed', cell.dataset.heatDate === heatSelectedDate ? 'true' : 'false'); }); };
  const restore = () => {
    const chosen = heatSelectedDate ? cells.find((cell) => cell.dataset.heatDate === heatSelectedDate) : null;
    if (chosen) { mark(chosen); return; }
    info.textContent = defaultText; info.classList.remove('active');
    cells.forEach((cell) => { cell.classList.remove('selected'); cell.setAttribute('aria-pressed', 'false'); });
  };
  const canHover = window.matchMedia?.('(hover: hover)').matches;
  cells.forEach((btn) => {
    if (canHover) {
      btn.addEventListener('mouseenter', () => mark(btn));
      btn.addEventListener('mouseleave', restore);
    }
    btn.addEventListener('focus', () => mark(btn));
    btn.addEventListener('blur', restore);
    btn.addEventListener('click', () => { heatSelectedDate = heatSelectedDate === btn.dataset.heatDate ? '' : btn.dataset.heatDate; if (heatSelectedDate) mark(btn); else restore(); });
  });
  restore();
}
let statsPeriod = 'today';
function statsSummaryLine(text) { let line = document.querySelector('#stats-summary-line'); if (!line) { line = document.createElement('p'); line.id = 'stats-summary-line'; line.className = 'stats-summary-line'; document.querySelector('.welcome-row')?.append(line); } line.textContent = text; }
async function syncRemoteStats() {
  const grid = document.querySelector('.stats-grid'); if (!grid) return;
  const content = document.querySelector('.app-content'); if (!content) return;
  let selector = document.querySelector('#stats-period');
  if (!selector) {
    const row = content.querySelector('.welcome-row');
    selector = document.createElement('select'); selector.id = 'stats-period'; selector.className = 'select task-period'; selector.setAttribute('aria-label', 'Statistics period');
    selector.innerHTML = '<option value="today">Today</option><option value="week">This week</option><option value="month">This month</option>';
    selector.value = statsPeriod; row?.append(selector);
    selector.addEventListener('change', () => { statsPeriod = selector.value; syncRemoteStats(); });
  }
  const [data, weekData, heatData] = await Promise.all([api(`/focus-stats?period=${encodeURIComponent(statsPeriod)}`), api('/focus-stats?period=last7'), api('/focus-heatmap?weeks=20&hourDays=28')]);
  grid.removeAttribute('aria-busy');
  if (!data) {
    if (grid.querySelector('[data-stats-loading]')) {
      grid.innerHTML = `<section class="card stats-empty" data-stats-error><div class="stats-empty-icon" aria-hidden="true">◷</div><h3>Could not load statistics</h3><p>Check your connection and try again.</p><button class="btn btn-blue" type="button" data-stats-retry>Try again</button></section>`;
      grid.querySelector('[data-stats-retry]')?.addEventListener('click', () => { grid.setAttribute('aria-busy', 'true'); grid.innerHTML = statsSkeleton(); void syncRemoteStats(); });
    }
    return;
  }
  const periodLabel = statsPeriod === 'today' ? 'today' : statsPeriod === 'week' ? 'this week' : 'this month';
  const periodTitle = statsPeriod === 'today' ? 'Today' : statsPeriod === 'week' ? 'This week' : 'This month';
  const focusSeconds = Number(data.focusSeconds || 0);
  const focusMin = Math.floor(focusSeconds / 60);
  const breakMin = Math.floor(Number(data.breakSeconds || 0) / 60);
  const completedSessions = Number(data.completedFocusSessions || 0);
  const totalTasks = Number(data.taskTotals?.total || 0);
  const doneTasks = Number(data.taskTotals?.completed || 0);
  const pct = totalTasks ? Math.round(doneTasks / totalTasks * 100) : 0;
  const taskRows = Array.isArray(data.taskDistribution) ? data.taskDistribution : [];
  const days = (Array.isArray(weekData?.perDay) ? weekData.perDay : []).slice(-7);
  const maxSeconds = Math.max(1, ...days.map((day) => Number(day.focusSeconds || 0)));
  const weekSeconds = days.reduce((sum, day) => sum + Number(day.focusSeconds || 0), 0);
  const weekMin = Math.floor(weekSeconds / 60);
  const weekLabel = weekMin > 0 ? `${weekMin} min` : weekSeconds > 0 ? '<1 min' : '0 min';
  const focusShort = focusSeconds > 0 && focusMin === 0 ? '<1 min' : `${focusMin} min`;
  const focusMetric = focusSeconds > 0 && focusMin === 0 ? '<1m' : `${focusMin}m`;
  const heatActive = Array.isArray(heatData?.perDay) && heatData.perDay.some((day) => Number(day.focusSeconds) > 0);
  const isEmpty = focusSeconds === 0 && Number(data.breakSeconds || 0) === 0 && completedSessions === 0 && totalTasks === 0 && weekSeconds === 0 && !heatActive;
  if (isEmpty) {
    statsSummaryLine('Your focus time and completed tasks will appear here after your first session.');
    grid.className = 'stats-grid stats-rich';
    grid.innerHTML = `<section class="card stats-empty"><div class="stats-empty-icon" aria-hidden="true">◷</div><h3>Nothing to show yet</h3><p>This page stays quiet until you start. Your focus time and completed tasks will appear here after your first session.</p><button class="btn btn-blue" type="button" data-stats-start>Start a focus block</button></section>`;
    grid.querySelector('[data-stats-start]')?.addEventListener('click', () => action('start-focus'));
    return;
  }
  if (focusSeconds > 0) { const focusText = focusMin > 0 ? `${focusMin} ${focusMin === 1 ? 'minute' : 'minutes'}` : 'less than a minute'; statsSummaryLine(completedSessions > 0 ? `You focused ${focusText} ${periodLabel} across ${completedSessions} ${completedSessions === 1 ? 'session' : 'sessions'}.` : `You focused ${focusText} ${periodLabel}.`); }
  else if (totalTasks > 0) statsSummaryLine(`No focus time recorded ${periodLabel} yet. You completed ${doneTasks} of ${totalTasks} ${totalTasks === 1 ? 'task' : 'tasks'}.`);
  else if (breakMin > 0) statsSummaryLine(`You took ${breakMin} ${breakMin === 1 ? 'minute' : 'minutes'} of break time ${periodLabel}. No focus time yet.`);
  else if (heatActive) statsSummaryLine(`No focus time recorded ${periodLabel} yet. The heatmap shows focus from earlier days.`);
  else statsSummaryLine(`No focus time recorded ${periodLabel} yet.`);
  const todayKey = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const chartHtml = days.map((day) => {
    const seconds = Number(day.focusSeconds || 0);
    const mins = Math.floor(seconds / 60);
    const height = seconds > 0 ? Math.max(6, Math.round(seconds / maxSeconds * 132)) : 4;
    const date = new Date(`${day.date}T00:00:00Z`);
    const label = dayLabels[date.getUTCDay()] || '';
    const valueLabel = seconds > 0 && mins === 0 ? '<1' : (mins || '');
    const spoken = seconds > 0 && mins === 0 ? 'less than a minute' : `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
    return `<div class="stats-bar-col${day.date === todayKey ? ' today' : ''}" title="${spoken} on ${esc(day.date)}"><span class="stats-bar-val">${valueLabel}</span><div class="stats-bar-track"><i style="height:${height}px"></i></div><span class="stats-bar-day">${label}</span><span class="stats-bar-date">${esc(String(day.date).slice(8, 10))}</span></div>`;
  }).join('');
  const heatHtml = heatCardsHtml(heatData);
  const circumference = 2 * Math.PI * 50;
  const dash = (pct / 100 * circumference).toFixed(1);
  grid.className = 'stats-grid stats-rich';
  grid.innerHTML = `<div class="stats-charts"><section class="card stats-chart-card"><div class="card-head"><div><h3>Focus by day</h3><p>Last 7 days · recorded timer time</p></div><b style="color:var(--blue)">${weekLabel}</b></div><div class="stats-bars" role="img" aria-label="Focus minutes for the last 7 days">${chartHtml || '<p class="muted">No daily activity yet.</p>'}</div></section><section class="card stats-chart-card"><div class="card-head"><div><h3>Task completion</h3><p>Marked by you · ${periodLabel}</p></div></div><div class="ring-layout"><div class="ring-wrap"><svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle class="ring-track" cx="60" cy="60" r="50"/><circle class="ring-value" cx="60" cy="60" r="50" stroke-dasharray="${dash} ${circumference.toFixed(1)}" transform="rotate(-90 60 60)"/></svg><div class="ring-center"><strong>${pct}%</strong><span>${doneTasks} of ${totalTasks} ${totalTasks === 1 ? 'task' : 'tasks'}</span></div></div><div class="ring-legend"><div><i class="ring-dot done"></i><span>Completed</span><b>${doneTasks}</b></div><div><i class="ring-dot open"></i><span>Open</span><b>${Math.max(0, totalTasks - doneTasks)}</b></div><p class="muted">Task completion is self-reported. Timer time stays separate.</p></div></div></section></div>${heatHtml}<section class="card"><div class="card-head"><div><h3>${periodTitle} · actual activity</h3><p>${esc(data.timeZone || 'Asia/Kolkata')} · ${esc(data.startDate || '')} to ${esc(data.endDate || '')}</p></div><b style="color:var(--blue)">${focusShort}</b></div><div class="stats-summary"><div class="metric-card"><span class="muted">Active focus</span><strong>${focusMetric}</strong></div><div class="metric-card"><span class="muted">Completed sessions</span><strong>${completedSessions}</strong></div><div class="metric-card"><span class="muted">Pomodoro focus</span><strong>${Math.floor(Number(data.pomodoroSeconds || 0) / 60)}m</strong></div><div class="metric-card"><span class="muted">Break time</span><strong>${breakMin}m</strong></div></div></section><section class="card"><div class="card-head"><div><h3>Tasks and attribution</h3><p>Only sessions with a real task ID are attributed.</p></div><span class="pill">${doneTasks} / ${totalTasks} complete</span></div><div class="goal-list">${taskRows.length ? taskRows.map((row) => `<div class="goal"><span class="action-symbol">◷</span><span><b class="goal-title">${esc(row.title || 'Unassigned')}</b><br><small class="muted">${Math.floor(Number(row.activeSeconds || 0) / 60)} minutes · ${Number(row.sessions || 0)} sessions</small></span></div>`).join('') : emptyState('◷', 'No linked sessions yet', 'Focus sessions with a task will show here.', true)}</div><div class="progress-row"><span>Task completion</span><b>${pct}%</b></div></section>`;
  wireHeatGrid(grid, heatData);
}
const friendSocial = () => (state.social ||= { friends: [], incoming: [], outgoing: [] });
async function syncPresence() {
  if (!state.authenticated) return;
  await api('/presence', { method: 'POST' });
}
function friendPresenceInfo(friend) {
  const social = friendSocial();
  const offset = Number.isFinite(social.clockOffsetMs) ? social.clockOffsetMs : 0;
  const nowMs = Date.now() + offset;
  if (friend?.online) return { online: true, label: 'Online' };
  const seenMs = friend?.lastSeenAt ? Date.parse(friend.lastSeenAt) : 0;
  if (!seenMs) return { online: false, label: 'Offline' };
  const minutes = Math.max(0, Math.floor((nowMs - seenMs) / 60_000));
  if (minutes < 1) return { online: false, label: 'Last seen just now' };
  if (minutes < 60) return { online: false, label: `Last seen ${minutes} min ago` };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { online: false, label: `Last seen ${hours === 1 ? '1 hour' : `${hours} hours`} ago` };
  const days = Math.floor(hours / 24);
  if (days < 7) return { online: false, label: `Last seen ${days === 1 ? '1 day' : `${days} days`} ago` };
  const date = new Date(seenMs);
  return { online: false, label: `Last seen on ${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` };
}
async function syncSocial() {
  if (!state.authenticated) { renderFriendDock(); return; }
  const data = await api('/friends/overview');
  if (!data || !Array.isArray(data.friends)) return;
  const serverMs = data.serverTime ? Date.parse(data.serverTime) : NaN;
  state.social = { friends: data.friends, incoming: Array.isArray(data.incoming) ? data.incoming : [], outgoing: Array.isArray(data.outgoing) ? data.outgoing : [], clockOffsetMs: Number.isFinite(serverMs) ? serverMs - Date.now() : 0 };
  save();
  refreshFriendViews();
}
function refreshFriendViews() {
  const memberList = document.querySelector('[data-room-members]');
  if (memberList && state.pod) {
    memberList.innerHTML = renderRoomMembers(state.pod.members);
    if (state.room && state.pod.id && !String(state.pod.id).startsWith('local-')) void syncPodDetails();
  }
  renderFriendDock();
}
function unreadFriendCount() { return (friendSocial().friends || []).reduce((sum, friend) => sum + Number(friend.unread || 0), 0); }
function friendInitials(name) { return String(name || '?').trim().charAt(0).toUpperCase() || '?'; }
function friendMessagesHtml(chat) { const rows = chat?.messages || []; return rows.length ? rows.map((message) => `<div class="friend-bubble${message.mine ? ' me' : ''}">${esc(message.text)}</div>`).join('') : `<div class="friend-chat-empty">${emptyState('◌', 'No messages yet', 'Say hello to start the chat.', true)}</div>`; }
function friendMessagesSignature(chat) { return (chat?.messages || []).map((message) => message.id).join(','); }
function renderFriendDock() {
  let dock = document.querySelector('#friend-dock');
  if (!dock) { dock = document.createElement('div'); dock.id = 'friend-dock'; dock.className = 'friend-dock'; document.body.append(dock); }
  if (!state.authenticated || !document.querySelector('.app-layout')) { dock.innerHTML = ''; return; }
  const social = friendSocial();
  const unread = unreadFriendCount();
  const pending = (social.incoming || []).length;
  const chat = state.friendChat;
  if (chat?.id) {
    const signature = friendMessagesSignature(chat);
    const windowEl = dock.querySelector('.friend-chat-window');
    if (windowEl && windowEl.dataset.friendId === String(chat.id)) {
      const friendInfo = (social.friends || []).find((item) => String(item.id) === String(chat.id));
      const presence = friendPresenceInfo(friendInfo);
      const statusEl = windowEl.querySelector('.friend-chat-status');
      if (statusEl) { statusEl.textContent = presence.label; statusEl.classList.toggle('online', presence.online); }
      const list = windowEl.querySelector('.friend-chat-messages');
      if (list && list.dataset.signature !== signature) { list.innerHTML = friendMessagesHtml(chat); list.dataset.signature = signature; list.scrollTop = list.scrollHeight; }
      return;
    }
    const chatFriend = (social.friends || []).find((item) => String(item.id) === String(chat.id));
    const chatPresence = friendPresenceInfo(chatFriend);
    dock.innerHTML = `<section class="friend-chat-window" data-friend-window data-friend-id="${esc(chat.id)}" aria-label="Chat with ${esc(chat.name)}"><header><div><strong>${esc(chat.name)}</strong><small class="friend-chat-status${chatPresence.online ? ' online' : ''}">${esc(chatPresence.label)}</small></div><button type="button" class="icon-btn" data-close-friend-chat aria-label="Close chat">✕</button></header><div class="friend-chat-messages" data-signature="${esc(signature)}">${friendMessagesHtml(chat)}</div><form id="friend-chat-form" class="friend-chat-form"><input id="friend-chat-input" class="input" maxlength="2000" placeholder="Write a message…" autocomplete="off" aria-label="Message ${esc(chat.name)}"><button class="btn btn-blue">Send</button></form></section>`;
    const list = dock.querySelector('.friend-chat-messages');
    if (list) list.scrollTop = list.scrollHeight;
    return;
  }
  if (state.friendPanelOpen) {
    const incoming = (social.incoming || []).map((item) => `<div class="friend-row"><span class="friend-avatar">${esc(friendInitials(item.name))}</span><span class="friend-main"><strong>${esc(item.name)}</strong><small>wants to be friends</small></span><button type="button" class="btn btn-blue friend-mini" data-friend-accept="${esc(item.invitationId)}">Accept</button><button type="button" class="btn btn-ghost friend-mini" data-friend-decline="${esc(item.invitationId)}">Decline</button></div>`).join('');
    const friends = (social.friends || []).map((friend) => {
      const presence = friendPresenceInfo(friend);
      return `<button type="button" class="friend-row friend-row-button" data-friend-chat="${esc(friend.id)}"><span class="friend-avatar"><i class="presence-dot${presence.online ? ' online' : ''}" aria-hidden="true"></i>${esc(friendInitials(friend.name))}</span><span class="friend-main"><strong>${esc(friend.name)}</strong><small class="friend-status${presence.online ? ' online' : ''}">${esc(presence.label)}</small><small class="friend-preview">${friend.lastMessage ? esc(`${friend.lastMessageMine ? 'You: ' : ''}${friend.lastMessage}`.slice(0, 60)) : 'No messages yet'}</small></span>${Number(friend.unread || 0) > 0 ? `<span class="friend-unread">${Number(friend.unread)}</span>` : ''}</button>`;
    }).join('');
    const outgoing = (social.outgoing || []).map((item) => `<div class="friend-row"><span class="friend-avatar">${esc(friendInitials(item.name))}</span><span class="friend-main"><strong>${esc(item.name)}</strong><small>Request sent</small></span></div>`).join('');
    dock.innerHTML = `<section class="friend-panel" aria-label="Friends"><header><div><strong>Friends</strong><small>${(social.friends || []).length} ${(social.friends || []).length === 1 ? 'friend' : 'friends'}</small></div><button type="button" class="icon-btn" data-close-friends aria-label="Close friends">✕</button></header><div class="friend-panel-body">${incoming ? `<div class="friend-section-label">Requests</div>${incoming}` : ''}<div class="friend-section-label">Your friends</div>${friends || `<div class="friend-empty">${emptyState('✦', 'No friends yet', 'Open a study room and choose Add friend next to a pod member.', true)}</div>`}${outgoing ? `<div class="friend-section-label">Sent requests</div>${outgoing}` : ''}</div></section>`;
    return;
  }
  dock.innerHTML = `<button type="button" class="friend-fab" data-open-friends aria-label="Friends and chat">Friends${unread > 0 ? `<span class="friend-badge">${unread}</span>` : pending > 0 ? `<span class="friend-badge">${pending}</span>` : ''}</button>`;
}
async function openFriendChat(friendId) {
  const friend = (friendSocial().friends || []).find((item) => String(item.id) === String(friendId));
  state.friendChat = { id: String(friendId), name: friend?.name || 'Friend', messages: [] };
  state.friendPanelOpen = false;
  renderFriendDock();
  await syncFriendMessages();
  await syncSocial();
}
async function syncFriendMessages() {
  const chat = state.friendChat;
  if (!chat?.id) return;
  const rows = await api(`/friends/${encodeURIComponent(chat.id)}/messages`);
  if (!Array.isArray(rows) || state.friendChat?.id !== chat.id) return;
  state.friendChat.messages = rows.map((row) => ({ id: row.id, mine: Boolean(row.mine), text: row.text, createdAt: row.createdAt }));
  renderFriendDock();
}
async function sendFriendMessage(event) {
  event.preventDefault();
  const chat = state.friendChat;
  const input = document.querySelector('#friend-chat-input');
  const text = input?.value.trim();
  if (!chat?.id || !text) return;
  const saved = await api(`/friends/${encodeURIComponent(chat.id)}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
  if (!saved?.id) { toast('Message could not be sent. Try again.', 'warning'); return; }
  if (state.friendChat?.id === chat.id) {
    state.friendChat.messages = [...(state.friendChat.messages || []), { id: saved.id, mine: true, text: saved.text, createdAt: saved.createdAt }];
    if (input) input.value = '';
    renderFriendDock();
    document.querySelector('#friend-chat-input')?.focus();
  }
}
let myPodsLoaded = false;
const podsSkeletonHtml = '<div class="sk-pod-rows" data-pods-loading aria-hidden="true"><span class="skeleton sk-pod-row"></span><span class="skeleton sk-pod-row"></span></div>';
function renderMyPodsCard() {
  const card = document.querySelector('[data-my-pods]');
  if (!card) return;
  const pods = state.myPods || [];
  if (!state.authenticated) { card.hidden = true; card.innerHTML = ''; return; }
  card.hidden = false;
  const rows = pods.map((pod) => `<button type="button" class="my-pod-row" data-open-pod="${esc(pod.id)}"><span class="my-pod-icon" aria-hidden="true">◌</span><span class="my-pod-main"><strong>${esc(pod.mode || 'Study pod')} · ${esc(pod.language || 'English')}</strong><small>${esc(pod.lastMessage ? `Latest: ${pod.lastMessage}` : 'No messages yet')} · ${Number(pod.memberCount || 0)} of ${Number(pod.capacity || 6)} seats</small></span><b aria-hidden="true">›</b></button>`).join('');
  card.innerHTML = `<div class="card-head"><div><h3>My pods</h3><p>Your groups stay here. Open one to continue together.</p></div><button class="btn btn-ghost" type="button" data-go-view="match">Find a pod →</button></div>${!myPodsLoaded && !pods.length ? podsSkeletonHtml : rows || emptyState('✦', 'No pods yet', 'Match to join a group, or enter an invite code.')}`;
}
async function syncMyPods() {
  if (!state.authenticated) { renderMyPodsCard(); return; }
  const rows = await api('/pods');
  if (Array.isArray(rows)) { state.myPods = rows; save(); }
  myPodsLoaded = true;
  renderMyPodsCard();
  renderPodActivity();
  renderPodStatusMetric();
}
async function openMyPod(podId) {
  const pod = await api(`/pods/${encodeURIComponent(podId)}`);
  if (!pod?.id) { toast('That pod is not available now.', 'warning'); await syncMyPods(); return; }
  applyPodDetails(pod);
  state.matched = true;
  state.room = true;
  save();
  mountApp('room');
  toast('Pod room opened.');
}
async function joinByInviteCode() {
  const input = document.querySelector('#invite-code-input');
  const code = (input?.value || '').trim().toUpperCase();
  const button = document.querySelector('#invite-join-form button[type="submit"]');
  if (button?.disabled) return;
  if (!code) { toast('Enter an invite code first.', 'warning'); input?.focus(); return; }
  const setBusy = (busy) => { if (!button) return; button.disabled = busy; button.textContent = busy ? 'Joining…' : 'Join pod'; };
  setBusy(true);
  try {
    const response = await fetch(`${window.PUNKPOD_API_URL || '/api/v1'}/pods/join`, { method: 'POST', credentials: 'include', headers: requestHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ invitationCode: code }) });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.id) {
      setBusy(false);
      const errors = { 'pod is full': 'That pod is full.', 'invite code not found': 'No pod uses that invite code.', 'temporarily restricted from this room': 'You are temporarily restricted from this room.', 'women-only pod': 'This pod is for women members only.' };
      toast(errors[body?.error] || 'Could not join with that code.', 'warning');
      return;
    }
    applyPodDetails(body);
    state.matched = true;
    state.room = true;
    save();
    mountApp('room');
    toast('Joined the pod with that invite code.');
  } catch { setBusy(false); toast('Could not join with that code. Check your connection.', 'warning'); }
}
document.addEventListener('submit', (event) => {
  if (event.target?.id !== 'invite-join-form') return;
  event.preventDefault();
  void joinByInviteCode();
});
document.addEventListener('input', (event) => {
  if (event.target?.id === 'invite-code-input') event.target.value = event.target.value.toUpperCase();
});
document.addEventListener('click', async (event) => {
  const target = event.target;
  const goView = target.closest?.('[data-go-view]');
  if (goView) { mountApp(goView.dataset.goView); return; }
  if (target.closest?.('[data-open-friends]')) { state.friendPanelOpen = true; renderFriendDock(); void syncSocial(); return; }
  if (target.closest?.('[data-close-friends]')) { state.friendPanelOpen = false; renderFriendDock(); return; }
  if (target.closest?.('[data-close-friend-chat]')) { state.friendChat = null; renderFriendDock(); return; }
  const chatButton = target.closest?.('[data-friend-chat]');
  if (chatButton) { await openFriendChat(chatButton.dataset.friendChat); return; }
  const requestButton = target.closest?.('[data-friend-request]');
  if (requestButton) {
    const saved = await api('/friends/invitations', { method: 'POST', body: JSON.stringify({ toUserId: requestButton.dataset.friendRequest, podId: state.pod?.id }) });
    toast(saved?.existing ? 'Friend request is already pending.' : saved?.id ? 'Friend request sent.' : 'Could not send the friend request.', saved?.id ? 'info' : 'warning');
    await syncSocial();
    return;
  }
  const acceptButton = target.closest?.('[data-friend-accept]');
  if (acceptButton) {
    const saved = await api(`/friends/invitations/${encodeURIComponent(acceptButton.dataset.friendAccept)}`, { method: 'PATCH', body: JSON.stringify({ status: 'accepted' }) });
    toast(saved?.status === 'accepted' ? 'You are now friends.' : 'Could not accept the request.', saved ? 'info' : 'warning');
    await syncSocial();
    return;
  }
  const declineButton = target.closest?.('[data-friend-decline]');
  if (declineButton) {
    const saved = await api(`/friends/invitations/${encodeURIComponent(declineButton.dataset.friendDecline)}`, { method: 'PATCH', body: JSON.stringify({ status: 'declined' }) });
    if (saved) toast('Friend request declined.');
    await syncSocial();
    return;
  }
  const podButton = target.closest?.('[data-open-pod]');
  if (podButton) { await openMyPod(podButton.dataset.openPod); return; }
});
document.addEventListener('submit', (event) => { if (event.target?.id === 'friend-chat-form') void sendFriendMessage(event); });
setInterval(syncPomodoroVisual, 250);
setInterval(syncStudyStreak, 250);
setInterval(syncRemoteTasks, 15_000);
setInterval(syncRemoteStats, 15_000);
setInterval(syncSocial, 15_000);
setInterval(syncPresence, 20_000);
setInterval(() => { if (state.friendChat?.id) syncFriendMessages(); }, 4_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.authenticated) { syncPresence(); syncSocial(); } });
window.addEventListener('focus', () => { if (state.authenticated) syncPresence(); });
setInterval(() => { if (document.querySelector('[data-my-pods]')) syncMyPods(); }, 20_000);
document.addEventListener('click', (event) => { if (event.target.closest?.('[data-action="theme"]')) toggleTheme(); });
mountLanding();
setTimeout(async () => { const restored = await restoreAuthenticatedSession(); if (restored && document.querySelector('.topbar')) mountApp('dashboard'); await syncRemotePreferences(); await syncRemoteTasks(); syncRemoteStats(); syncSocial(); syncPresence(); if (restored && learningProfileNeedsOnboarding()) setTimeout(() => openLearningWizard({ afterSave: 'dashboard' }), 80); }, 250);


