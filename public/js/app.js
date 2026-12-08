(function () {
  'use strict';

  // ---------- helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  let session = { token: null, user: null };
  try {
    session.token = localStorage.getItem('oem_token');
    session.user = JSON.parse(localStorage.getItem('oem_user') || 'null');
  } catch (e) { /* storage unavailable */ }

  function saveSession(token, user) {
    session = { token, user };
    try {
      if (token) { localStorage.setItem('oem_token', token); localStorage.setItem('oem_user', JSON.stringify(user)); }
      else { localStorage.removeItem('oem_token'); localStorage.removeItem('oem_user'); }
    } catch (e) { /* ignore */ }
  }

  async function api(method, url, body) {
    const opts = { method, headers: {} };
    if (session.token) opts.headers.Authorization = 'Bearer ' + session.token;
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    let res;
    try { res = await fetch(url, opts); } catch (e) { throw new Error('Cannot reach the server. Check your connection.'); }
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (res.status === 401 && session.token && !url.startsWith('/api/auth/login')) {
      saveSession(null, null);
      showAuth();
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!res.ok) throw new Error(data.error || 'Request failed (' + res.status + ')');
    return data;
  }

  let toastTimer;
  function toast(msg, kind) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'toast'; }, 3200);
  }

  function fmtDate(d) {
    const dt = new Date(d + 'T00:00:00');
    return dt.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  }
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const isStaff = () => session.user && (session.user.role === 'admin' || session.user.role === 'teacher');
  const isAdmin = () => session.user && session.user.role === 'admin';

  // ---------- modal ----------
  function openModal(title, html, onMount) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    $('#modal').classList.remove('hidden');
    const first = $('#modal-body input, #modal-body select, #modal-body textarea');
    if (first) first.focus();
    if (onMount) onMount($('#modal-body'));
  }
  function closeModal() { $('#modal').classList.add('hidden'); $('#modal-body').innerHTML = ''; }
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  function markInvalid(form, names) {
    $$('.invalid', form).forEach((el) => el.classList.remove('invalid'));
    names.forEach((n) => { const el = form.elements[n]; if (el) el.classList.add('invalid'); });
  }

  // ---------- auth views ----------
  function showAuth() {
    $('#app-view').classList.add('hidden');
    $('#auth-view').classList.remove('hidden');
  }
  function showApp() {
    $('#auth-view').classList.add('hidden');
    $('#app-view').classList.remove('hidden');
    buildNav();
    $('#who').innerHTML = '<strong>' + esc(session.user.name) + '</strong>' + esc(session.user.role.charAt(0).toUpperCase() + session.user.role.slice(1));
    route();
    refreshBell();
  }

  $$('.tab').forEach((t) => t.addEventListener('click', () => {
    $$('.tab').forEach((x) => x.classList.toggle('active', x === t));
    $('#login-form').classList.toggle('hidden', t.dataset.tab !== 'login');
    $('#register-form').classList.toggle('hidden', t.dataset.tab !== 'register');
  }));
  $$('.demo-fill').forEach((b) => b.addEventListener('click', () => {
    const f = $('#login-form'); f.elements.email.value = b.dataset.email; f.elements.password.value = b.dataset.pass;
  }));

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const err = $('#login-error'); err.textContent = '';
    const bad = [];
    if (!EMAIL_RE.test(f.elements.email.value.trim())) bad.push('email');
    if (!f.elements.password.value) bad.push('password');
    markInvalid(f, bad);
    if (bad.length) { err.textContent = 'Enter a valid email and your password.'; return; }
    try {
      const r = await api('POST', '/api/auth/login', { email: f.elements.email.value, password: f.elements.password.value });
      saveSession(r.token, r.user); f.reset(); location.hash = '#/dashboard'; showApp();
    } catch (ex) { err.textContent = ex.message; }
  });

  $('#register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const err = $('#register-error'); err.textContent = '';
    const bad = []; const msgs = [];
    if (f.elements.name.value.trim().length < 2) { bad.push('name'); msgs.push('Name must be at least 2 characters.'); }
    if (!EMAIL_RE.test(f.elements.email.value.trim())) { bad.push('email'); msgs.push('Enter a valid email.'); }
    const p = f.elements.password.value;
    if (p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) { bad.push('password'); msgs.push('Password needs 8+ characters with letters and numbers.'); }
    markInvalid(f, bad);
    if (bad.length) { err.textContent = msgs.join(' '); return; }
    try {
      const r = await api('POST', '/api/auth/register', { name: f.elements.name.value, email: f.elements.email.value, password: p });
      saveSession(r.token, r.user); f.reset(); location.hash = '#/dashboard'; showApp(); toast('Welcome! Account created.', 'success');
    } catch (ex) { err.textContent = ex.message; }
  });

  $('#logout-btn').addEventListener('click', () => { saveSession(null, null); location.hash = ''; showAuth(); });

  // ---------- navigation ----------
  const NAV = [
    { id: 'dashboard', label: 'Dashboard', icon: '&#127968;', roles: ['admin', 'teacher', 'student'] },
    { id: 'courses', label: 'Courses', icon: '&#128218;', roles: ['admin', 'teacher', 'student'] },
    { id: 'resources', label: 'Resources', icon: '&#128193;', roles: ['admin', 'teacher', 'student'] },
    { id: 'schedule', label: 'Class Schedule', icon: '&#128197;', roles: ['admin', 'teacher', 'student'] },
    { id: 'users', label: 'Users', icon: '&#128101;', roles: ['admin'] },
    { id: 'notifications', label: 'Notifications', icon: '&#128276;', roles: ['admin', 'teacher', 'student'] },
  ];
  function buildNav() {
    $('#nav').innerHTML = NAV.filter((n) => n.roles.includes(session.user.role))
      .map((n) => '<a href="#/' + n.id + '" data-id="' + n.id + '"><span aria-hidden="true">' + n.icon + '</span>' + esc(n.label) + '</a>').join('');
  }
  $('#menu-btn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  $('#nav').addEventListener('click', () => $('#sidebar').classList.remove('open'));
  $('#bell-btn').addEventListener('click', () => { location.hash = '#/notifications'; });

  async function refreshBell() {
    try {
      const s = await api('GET', '/api/notifications/stats');
      const b = $('#bell-count'); b.textContent = s.unread; b.classList.toggle('hidden', !s.unread);
    } catch (e) { /* ignore */ }
  }

  const pages = { dashboard: pgDashboard, courses: pgCourses, resources: pgResources, schedule: pgSchedule, users: pgUsers, notifications: pgNotifications };
  async function route() {
    if (!session.token) return showAuth();
    const id = (location.hash.replace('#/', '') || 'dashboard').split('?')[0];
    const allowed = NAV.find((n) => n.id === id && n.roles.includes(session.user.role));
    const page = allowed ? id : 'dashboard';
    $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.id === page));
    $('#page-title').textContent = NAV.find((n) => n.id === page).label;
    $('#page').innerHTML = '<p class="muted">Loading&hellip;</p>';
    try { await pages[page](); } catch (ex) { $('#page').innerHTML = '<div class="empty">' + esc(ex.message) + '</div>'; }
  }
  window.addEventListener('hashchange', () => { if (session.token) route(); });

  // ---------- Dashboard ----------
  async function pgDashboard() {
    const [stats, classes] = await Promise.all([
      api('GET', '/api/notifications/stats'),
      api('GET', '/api/schedule?from=' + todayStr()),
    ]);
    const labels = { users: 'Users', courses: session.user.role === 'student' ? 'My courses' : 'Courses', resources: 'Resources', classes: 'Classes', students: 'Students', unread: 'Unread alerts' };
    const statHtml = Object.keys(stats).map((k) => '<div class="stat"><div class="n">' + esc(stats[k]) + '</div><div class="l">' + esc(labels[k] || k) + '</div></div>').join('');
    const up = classes.slice(0, 5).map((k) =>
      '<div class="slot' + (k.class_date === todayStr() ? ' today' : '') + '"><div class="time">' + esc(k.class_date) + '<br>' + esc(k.start_time) + '-' + esc(k.end_time) + '</div>' +
      '<div><strong>' + esc(k.title) + '</strong><div class="muted">' + esc(k.course_code) + ' &middot; ' + esc(k.teacher_name) + '</div></div>' +
      (k.meeting_link ? '<a class="btn small" target="_blank" rel="noopener noreferrer" href="' + esc(k.meeting_link) + '">Join</a>' : '<span></span>') + '</div>').join('');
    $('#page').innerHTML = '<p class="muted">Welcome back, <strong>' + esc(session.user.name) + '</strong>.</p><br><div class="stats">' + statHtml + '</div>' +
      '<section class="section"><h3>Upcoming classes</h3>' +
      (up ? '<div class="day">' + up + '</div>' : '<div class="empty">No upcoming classes scheduled.</div>') + '</section>';
  }

  // ---------- Courses ----------
  async function pgCourses() {
    const courses = await api('GET', '/api/courses');
    const staff = isStaff();
    const header = '<div class="toolbar"><input class="grow" id="course-search" type="search" placeholder="Search courses..." aria-label="Search courses">' +
      (staff ? '<button class="btn primary" data-action="new-course">+ New course</button>' : '') + '</div>';
    $('#page').innerHTML = header + '<div id="course-list"></div>';
    const draw = () => {
      const q = $('#course-search').value.toLowerCase();
      const list = courses.filter((c) => (c.code + c.title + c.description).toLowerCase().includes(q));
      $('#course-list').innerHTML = list.length ? '<div class="cards">' + list.map((c) =>
        '<article class="card"><div><span class="pill">' + esc(c.code) + '</span></div><h3>' + esc(c.title) + '</h3>' +
        '<p class="muted">' + esc(c.description || 'No description.') + '</p>' +
        '<div class="muted">Teacher: ' + esc(c.teacher_name) + ' &middot; ' + esc(c.student_count) + ' student(s)</div>' +
        '<div class="actions">' +
        (session.user.role === 'student' ? (c.enrolled
          ? '<span class="pill ok">Enrolled</span><button class="btn small" data-action="unenroll" data-id="' + c.id + '">Leave</button>'
          : '<button class="btn primary small" data-action="enroll" data-id="' + c.id + '">Enrol</button>') : '') +
        (staff ? '<button class="btn small" data-action="roster" data-id="' + c.id + '" data-title="' + esc(c.title) + '">Students</button><button class="btn small" data-action="edit-course" data-id="' + c.id + '">Edit</button><button class="btn small danger" data-action="del-course" data-id="' + c.id + '">Delete</button>' : '') +
        '</div></article>').join('') + '</div>' : '<div class="empty">No courses found.</div>';
    };
    draw();
    $('#course-search').addEventListener('input', draw);
    $('#page').onclick = async (e) => {
      const b = e.target.closest('[data-action]'); if (!b) return;
      const id = b.dataset.id; const a = b.dataset.action;
      try {
        if (a === 'enroll') { await api('POST', '/api/courses/' + id + '/enroll'); toast('Enrolled successfully', 'success'); pgCourses(); }
        else if (a === 'unenroll') { if (confirm('Leave this course?')) { await api('DELETE', '/api/courses/' + id + '/enroll'); toast('You left the course'); pgCourses(); } }
        else if (a === 'new-course') courseForm(null);
        else if (a === 'edit-course') courseForm(courses.find((c) => String(c.id) === id));
        else if (a === 'del-course') { if (confirm('Delete this course with all its resources and classes?')) { await api('DELETE', '/api/courses/' + id); toast('Course deleted', 'success'); pgCourses(); } }
        else if (a === 'roster') {
          const st = await api('GET', '/api/courses/' + id + '/students');
          openModal('Students - ' + b.dataset.title, st.length ? '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th></tr></thead><tbody>' +
            st.map((s) => '<tr><td>' + esc(s.name) + '</td><td>' + esc(s.email) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted">No students enrolled yet.</p>');
        }
      } catch (ex) { toast(ex.message, 'error'); }
    };
  }

  async function courseForm(course) {
    let teachers = [];
    if (isAdmin() && !course) teachers = await api('GET', '/api/users/teachers');
    const html = '<form class="form" id="course-form" novalidate>' +
      (course ? '' : '<label>Course code<input name="code" placeholder="CS101" maxlength="12" required></label>') +
      '<label>Title<input name="title" value="' + esc(course ? course.title : '') + '" required></label>' +
      '<label>Description<textarea name="description">' + esc(course ? course.description : '') + '</textarea></label>' +
      (isAdmin() && !course ? '<label>Teacher<select name="teacher_id">' + teachers.map((t) => '<option value="' + t.id + '">' + esc(t.name) + '</option>').join('') + '</select></label>' : '') +
      '<p class="form-error" id="cf-err"></p><button class="btn primary" type="submit">' + (course ? 'Save changes' : 'Create course') + '</button></form>';
    openModal(course ? 'Edit course' : 'New course', html, (root) => {
      $('#course-form', root).addEventListener('submit', async (e) => {
        e.preventDefault(); const f = e.target; const err = $('#cf-err'); err.textContent = '';
        const body = { title: f.elements.title.value, description: f.elements.description.value };
        const bad = [];
        if (f.elements.title.value.trim().length < 3) bad.push('title');
        if (!course) { body.code = f.elements.code.value; if (!/^[A-Za-z0-9-]{3,12}$/.test(body.code.trim())) bad.push('code'); if (f.elements.teacher_id) body.teacher_id = f.elements.teacher_id.value; }
        markInvalid(f, bad);
        if (bad.length) { err.textContent = 'Please fix the highlighted fields (code 3-12 letters/digits; title 3+ characters).'; return; }
        try {
          await api(course ? 'PUT' : 'POST', '/api/courses' + (course ? '/' + course.id : ''), body);
          closeModal(); toast(course ? 'Course updated' : 'Course created', 'success'); pgCourses();
        } catch (ex) { err.textContent = ex.message; }
      });
    });
  }

  // ---------- Resources ----------
  async function pgResources() {
    const courses = await api('GET', '/api/courses');
    const mine = session.user.role === 'student' ? courses.filter((c) => c.enrolled) : courses;
    $('#page').innerHTML = '<div class="toolbar"><input class="grow" id="res-q" type="search" placeholder="Search resources..." aria-label="Search resources">' +
      '<select id="res-course" aria-label="Filter by course"><option value="">All courses</option>' + mine.map((c) => '<option value="' + c.id + '">' + esc(c.code) + '</option>').join('') + '</select>' +
      (isStaff() ? '<button class="btn primary" data-action="new-res">+ Add resource</button>' : '') + '</div><div id="res-list"></div>';
    let list = [];
    const load = async () => {
      const q = encodeURIComponent($('#res-q').value.trim()); const cid = $('#res-course').value;
      list = await api('GET', '/api/resources?q=' + q + (cid ? '&course_id=' + cid : ''));
      $('#res-list').innerHTML = list.length ? '<div class="table-wrap"><table><thead><tr><th>Title</th><th>Course</th><th>Type</th><th>Added</th><th></th></tr></thead><tbody>' +
        list.map((r) => '<tr><td><strong>' + esc(r.title) + '</strong><div class="muted">' + esc(r.description) + '</div></td><td>' + esc(r.course_code) + '</td><td><span class="pill ' + esc(r.type) + '">' + esc(r.type) + '</span></td><td>' + esc((r.created_at || '').slice(0, 10)) + '<div class="muted">' + esc(r.uploaded_by_name) + '</div></td>' +
          '<td><div class="actions"><a class="btn small" target="_blank" rel="noopener noreferrer" href="' + esc(r.url) + '">Open</a>' +
          (isStaff() ? '<button class="btn small" data-action="edit-res" data-id="' + r.id + '">Edit</button><button class="btn small danger" data-action="del-res" data-id="' + r.id + '">Delete</button>' : '') +
          '</div></td></tr>').join('') + '</tbody></table></div>' : '<div class="empty">No resources found.</div>';
    };
    await load();
    let t; $('#res-q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => load().catch((x) => toast(x.message, 'error')), 250); });
    $('#res-course').addEventListener('change', () => load().catch((x) => toast(x.message, 'error')));
    $('#page').onclick = async (e) => {
      const b = e.target.closest('[data-action]'); if (!b) return;
      try {
        if (b.dataset.action === 'new-res') resForm(null, courses);
        else if (b.dataset.action === 'edit-res') resForm(list.find((r) => String(r.id) === b.dataset.id), courses);
        else if (b.dataset.action === 'del-res' && confirm('Delete this resource?')) { await api('DELETE', '/api/resources/' + b.dataset.id); toast('Resource deleted', 'success'); await load(); }
      } catch (ex) { toast(ex.message, 'error'); }
    };
  }

  function resForm(r, courses) {
    const types = ['document', 'video', 'link', 'assignment'];
    const html = '<form class="form" id="res-form" novalidate>' +
      (r ? '' : '<label>Course<select name="course_id">' + courses.map((c) => '<option value="' + c.id + '">' + esc(c.code + ' - ' + c.title) + '</option>').join('') + '</select></label>') +
      '<label>Title<input name="title" value="' + esc(r ? r.title : '') + '" required></label>' +
      '<div class="row2"><label>Type<select name="type">' + types.map((t) => '<option' + (r && r.type === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      '<label>URL<input name="url" type="url" placeholder="https://..." value="' + esc(r ? r.url : '') + '" required></label></div>' +
      '<label>Description<textarea name="description">' + esc(r ? r.description : '') + '</textarea></label>' +
      '<p class="form-error" id="rf-err"></p><button class="btn primary" type="submit">' + (r ? 'Save changes' : 'Add resource') + '</button></form>';
    if (!r && !courses.length) { toast('Create a course first', 'error'); return; }
    openModal(r ? 'Edit resource' : 'Add resource', html, (root) => {
      $('#res-form', root).addEventListener('submit', async (e) => {
        e.preventDefault(); const f = e.target; const err = $('#rf-err'); err.textContent = '';
        const body = { title: f.elements.title.value, type: f.elements.type.value, url: f.elements.url.value, description: f.elements.description.value };
        if (!r) body.course_id = f.elements.course_id.value;
        const bad = [];
        if (body.title.trim().length < 3) bad.push('title');
        if (!/^https?:\/\/\S+\.\S+/i.test(body.url.trim())) bad.push('url');
        markInvalid(f, bad);
        if (bad.length) { err.textContent = 'Title needs 3+ characters and the URL must start with http:// or https://'; return; }
        try {
          const res = await api(r ? 'PUT' : 'POST', '/api/resources' + (r ? '/' + r.id : ''), body);
          closeModal(); toast(r ? 'Resource updated' : 'Resource added' + (res.notified ? ' - ' + res.notified + ' student(s) notified' : ''), 'success'); pgResources();
        } catch (ex) { err.textContent = ex.message; }
      });
    });
  }

  // ---------- Schedule ----------
  async function pgSchedule() {
    const [classes, courses] = await Promise.all([api('GET', '/api/schedule'), api('GET', '/api/courses')]);
    const byDay = {};
    classes.forEach((k) => { (byDay[k.class_date] = byDay[k.class_date] || []).push(k); });
    const days = Object.keys(byDay).sort();
    $('#page').innerHTML = '<div class="toolbar"><span class="muted grow">Your timetable, ordered by date and time.</span>' +
      (isStaff() ? '<button class="btn primary" data-action="new-class">+ Schedule class</button>' : '') + '</div>' +
      (days.length ? days.map((d) => '<section class="day"><div class="day-head"><span>' + esc(fmtDate(d)) + '</span>' + (d === todayStr() ? '<span class="pill ok">Today</span>' : '') + '</div>' +
        byDay[d].map((k) => '<div class="slot' + (d === todayStr() ? ' today' : '') + '"><div class="time">' + esc(k.start_time) + ' - ' + esc(k.end_time) + '</div>' +
          '<div><strong>' + esc(k.title) + '</strong><div class="muted">' + esc(k.course_code) + ' - ' + esc(k.course_title) + ' &middot; ' + esc(k.teacher_name) + '</div></div>' +
          '<div class="actions">' + (k.meeting_link ? '<a class="btn small" target="_blank" rel="noopener noreferrer" href="' + esc(k.meeting_link) + '">Join</a>' : '') +
          (isStaff() ? '<button class="btn small" data-action="edit-class" data-id="' + k.id + '">Edit</button><button class="btn small danger" data-action="del-class" data-id="' + k.id + '">Cancel</button>' : '') + '</div></div>').join('') + '</section>').join('')
        : '<div class="empty">No classes scheduled yet.</div>');
    $('#page').onclick = async (e) => {
      const b = e.target.closest('[data-action]'); if (!b) return;
      try {
        if (b.dataset.action === 'new-class') classForm(null, courses);
        else if (b.dataset.action === 'edit-class') classForm(classes.find((k) => String(k.id) === b.dataset.id), courses);
        else if (b.dataset.action === 'del-class' && confirm('Cancel this class? Students will be notified.')) { await api('DELETE', '/api/schedule/' + b.dataset.id); toast('Class cancelled', 'success'); pgSchedule(); }
      } catch (ex) { toast(ex.message, 'error'); }
    };
  }

  function classForm(k, courses) {
    if (!k && !courses.length) { toast('Create a course first', 'error'); return; }
    const html = '<form class="form" id="class-form" novalidate>' +
      (k ? '' : '<label>Course<select name="course_id">' + courses.map((c) => '<option value="' + c.id + '">' + esc(c.code + ' - ' + c.title) + '</option>').join('') + '</select></label>') +
      '<label>Class title<input name="title" value="' + esc(k ? k.title : '') + '" required></label>' +
      '<label>Date<input type="date" name="class_date" value="' + esc(k ? k.class_date : todayStr()) + '" required></label>' +
      '<div class="row2"><label>Start<input type="time" name="start_time" value="' + esc(k ? k.start_time : '09:00') + '" required></label>' +
      '<label>End<input type="time" name="end_time" value="' + esc(k ? k.end_time : '10:00') + '" required></label></div>' +
      '<label>Meeting link (optional)<input type="url" name="meeting_link" placeholder="https://..." value="' + esc(k ? k.meeting_link : '') + '"></label>' +
      '<p class="form-error" id="kf-err"></p><button class="btn primary" type="submit">' + (k ? 'Save changes' : 'Schedule class') + '</button></form>';
    openModal(k ? 'Edit class' : 'Schedule class', html, (root) => {
      $('#class-form', root).addEventListener('submit', async (e) => {
        e.preventDefault(); const f = e.target; const err = $('#kf-err'); err.textContent = '';
        const body = { title: f.elements.title.value, class_date: f.elements.class_date.value, start_time: f.elements.start_time.value, end_time: f.elements.end_time.value, meeting_link: f.elements.meeting_link.value };
        if (!k) body.course_id = f.elements.course_id.value;
        const bad = [];
        if (body.title.trim().length < 3) bad.push('title');
        if (!body.class_date) bad.push('class_date');
        if (!body.start_time) bad.push('start_time');
        if (!body.end_time || body.end_time <= body.start_time) bad.push('end_time');
        markInvalid(f, bad);
        if (bad.length) { err.textContent = 'Check the highlighted fields. End time must be after start time.'; return; }
        try {
          await api(k ? 'PUT' : 'POST', '/api/schedule' + (k ? '/' + k.id : ''), body);
          closeModal(); toast(k ? 'Class updated' : 'Class scheduled - students notified', 'success'); pgSchedule();
        } catch (ex) { err.textContent = ex.message; }
      });
    });
  }

  // ---------- Users (admin) ----------
  async function pgUsers() {
    const users = await api('GET', '/api/users');
    $('#page').innerHTML = '<div class="toolbar"><span class="muted grow">' + users.length + ' account(s)</span><button class="btn primary" data-action="new-user">+ Add user</button></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th></th></tr></thead><tbody>' +
      users.map((u) => '<tr><td>' + esc(u.name) + '</td><td>' + esc(u.email) + '</td><td><span class="pill">' + esc(u.role) + '</span></td><td>' + esc(u.created_at.slice(0, 10)) + '</td><td><div class="actions">' +
        '<button class="btn small" data-action="role" data-id="' + u.id + '">Change role</button>' +
        (u.id !== session.user.id ? '<button class="btn small danger" data-action="del-user" data-id="' + u.id + '">Delete</button>' : '') + '</div></td></tr>').join('') + '</tbody></table></div>';
    $('#page').onclick = async (e) => {
      const b = e.target.closest('[data-action]'); if (!b) return;
      try {
        if (b.dataset.action === 'new-user') userForm();
        else if (b.dataset.action === 'role') {
          const u = users.find((x) => String(x.id) === b.dataset.id);
          openModal('Change role - ' + u.name, '<form class="form" id="role-form"><label>Role<select name="role">' + ['student', 'teacher', 'admin'].map((r) => '<option' + (u.role === r ? ' selected' : '') + '>' + r + '</option>').join('') + '</select></label><p class="form-error" id="rl-err"></p><button class="btn primary" type="submit">Save</button></form>', (root) => {
            $('#role-form', root).addEventListener('submit', async (ev) => {
              ev.preventDefault();
              try { await api('PUT', '/api/users/' + u.id, { role: ev.target.elements.role.value }); closeModal(); toast('Role updated', 'success'); pgUsers(); } catch (ex) { $('#rl-err').textContent = ex.message; }
            });
          });
        } else if (b.dataset.action === 'del-user' && confirm('Delete this user?')) { await api('DELETE', '/api/users/' + b.dataset.id); toast('User deleted', 'success'); pgUsers(); }
      } catch (ex) { toast(ex.message, 'error'); }
    };
  }

  function userForm() {
    openModal('Add user', '<form class="form" id="user-form" novalidate><label>Full name<input name="name" required></label><label>Email<input name="email" type="email" required></label>' +
      '<label>Password<input name="password" type="password" autocomplete="new-password" required></label><label>Role<select name="role"><option>student</option><option>teacher</option><option>admin</option></select></label>' +
      '<p class="form-error" id="uf-err"></p><button class="btn primary" type="submit">Create user</button></form>', (root) => {
      $('#user-form', root).addEventListener('submit', async (e) => {
        e.preventDefault(); const f = e.target; const err = $('#uf-err'); err.textContent = '';
        const p = f.elements.password.value; const bad = [];
        if (f.elements.name.value.trim().length < 2) bad.push('name');
        if (!EMAIL_RE.test(f.elements.email.value.trim())) bad.push('email');
        if (p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) bad.push('password');
        markInvalid(f, bad);
        if (bad.length) { err.textContent = 'Check the highlighted fields (password: 8+ characters, letters and numbers).'; return; }
        try {
          await api('POST', '/api/users', { name: f.elements.name.value, email: f.elements.email.value, password: p, role: f.elements.role.value });
          closeModal(); toast('User created', 'success'); pgUsers();
        } catch (ex) { err.textContent = ex.message; }
      });
    });
  }

  // ---------- Notifications ----------
  async function pgNotifications() {
    const list = await api('GET', '/api/notifications');
    $('#page').innerHTML = '<div class="toolbar"><span class="muted grow">Latest updates about your courses and classes.</span><button class="btn" data-action="read-all">Mark all as read</button></div>' +
      (list.length ? '<div class="notes">' + list.map((n) => '<div class="note' + (n.is_read ? '' : ' unread') + '">' + esc(n.message) + '<time>' + esc(n.created_at) + ' UTC</time></div>').join('') + '</div>' : '<div class="empty">No notifications yet.</div>');
    $('#page').onclick = async (e) => {
      if (e.target.closest('[data-action="read-all"]')) { await api('POST', '/api/notifications/read-all'); refreshBell(); pgNotifications(); }
    };
  }

  // ---------- boot ----------
  if (session.token && session.user) showApp(); else showAuth();
})();
