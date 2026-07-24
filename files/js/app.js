

const DB_KEYS = {
  USERS: 'alimcheck_users',
  SESSION: 'alimcheck_session',
  FAMILY: 'alimcheck_family_', // + email
  SEEDED: 'alimcheck_seeded_'  // + email
};

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
}

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function formatDateLong(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

function timeToMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function formatTime12(t) {
  const [h, m] = t.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  let hh = h % 12;
  if (hh === 0) hh = 12;
  return `${hh}:${String(m).padStart(2, '0')} ${period}`;
}

function generateFamilyCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = (n) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${seg(4)}-${seg(4)}-${seg(4)}`;
}

/* ---------------- Usuarios / sesión ---------------- */

function getUsers() {
  return readJSON(DB_KEYS.USERS, []);
}

function saveUsers(users) {
  writeJSON(DB_KEYS.USERS, users);
}

function findUserByEmail(email) {
  return getUsers().find(u => u.email.toLowerCase() === email.toLowerCase());
}

function registerUser({ name, email, password }) {
  const users = getUsers();
  if (findUserByEmail(email)) {
    return { ok: false, error: 'Ya existe una cuenta con ese correo electrónico.' };
  }
  const user = {
    id: uid('user'),
    name,
    email,
    password, // demo only — nunca hagas esto en producción real
    phone: '',
    birthdate: '',
    timezone: '(GMT-05:00) Bogotá',
    theme: 'Claro',
    notifications: true,
    twoFactor: false,
    createdAt: new Date().toISOString()
  };
  users.push(user);
  saveUsers(users);
  return { ok: true, user };
}

function loginUser({ email, password }) {
  const user = findUserByEmail(email);
  if (!user) return { ok: false, error: 'No encontramos una cuenta con ese correo.' };
  if (user.password !== password) return { ok: false, error: 'Contraseña incorrecta.' };
  setSession(user.email);
  return { ok: true, user };
}

function setSession(email) {
  writeJSON(DB_KEYS.SESSION, { email, at: Date.now() });
}

function getSession() {
  return readJSON(DB_KEYS.SESSION, null);
}

function clearSession() {
  localStorage.removeItem(DB_KEYS.SESSION);
}

function getCurrentUser() {
  const session = getSession();
  if (!session) return null;
  return findUserByEmail(session.email) || null;
}

function updateCurrentUser(patch) {
  const users = getUsers();
  const session = getSession();
  if (!session) return null;
  const idx = users.findIndex(u => u.email.toLowerCase() === session.email.toLowerCase());
  if (idx === -1) return null;
  users[idx] = { ...users[idx], ...patch };
  saveUsers(users);
  return users[idx];
}

function requireAuth() {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = 'index.html';
    return null;
  }
  seedDemoDataIfNeeded(user.email);
  return user;
}

function logout() {
  clearSession();
  window.location.href = 'index.html';
}

function familyKey(email) {
  return DB_KEYS.FAMILY + email.toLowerCase();
}

function getFamily(email) {
  return readJSON(familyKey(email), []);
}

function saveFamily(email, family) {
  writeJSON(familyKey(email), family);
}

function addFamilyMember(email, member) {
  const family = getFamily(email);
  family.push(member);
  saveFamily(email, family);
  return member;
}

function updateFamilyMember(email, memberId, patch) {
  const family = getFamily(email);
  const idx = family.findIndex(m => m.id === memberId);
  if (idx === -1) return null;
  family[idx] = { ...family[idx], ...patch };
  saveFamily(email, family);
  return family[idx];
}

function deleteFamilyMember(email, memberId) {
  const family = getFamily(email).filter(m => m.id !== memberId);
  saveFamily(email, family);
}

function getMember(email, memberId) {
  return getFamily(email).find(m => m.id === memberId) || null;
}

function addMedication(email, memberId, med) {
  const family = getFamily(email);
  const member = family.find(m => m.id === memberId);
  if (!member) return null;
  member.medications = member.medications || [];
  member.medications.push(med);
  saveFamily(email, family);
  return med;
}

function updateMedication(email, memberId, medId, patch) {
  const family = getFamily(email);
  const member = family.find(m => m.id === memberId);
  if (!member) return null;
  const med = (member.medications || []).find(m => m.id === medId);
  if (!med) return null;
  Object.assign(med, patch);
  saveFamily(email, family);
  return med;
}

function deleteMedication(email, memberId, medId) {
  const family = getFamily(email);
  const member = family.find(m => m.id === memberId);
  if (!member) return;
  member.medications = (member.medications || []).filter(m => m.id !== medId);
  saveFamily(email, family);
}

function toggleDoseTaken(email, memberId, medId) {
  const family = getFamily(email);
  const member = family.find(m => m.id === memberId);
  if (!member) return null;
  const med = (member.medications || []).find(m => m.id === medId);
  if (!med) return null;
  med.log = med.log || {};
  const key = todayKey();
  if (med.log[key]) {
    delete med.log[key];
  } else {
    med.log[key] = new Date().toTimeString().slice(0, 5);
  }
  saveFamily(email, family);
  return med;
}

function computeMemberStats(member) {
  const meds = member.medications || [];
  const key = todayKey();
  const total = meds.length;
  let taken = 0;
  let lastTakenTime = null;
  let nextDose = null;

  meds.forEach(med => {
    if (med.log && med.log[key]) {
      taken++;
      const t = med.log[key];
      if (!lastTakenTime || timeToMinutes(t) > timeToMinutes(lastTakenTime)) {
        lastTakenTime = t;
      }
    } else {
      if (!nextDose || timeToMinutes(med.time) < timeToMinutes(nextDose.time)) {
        nextDose = med;
      }
    }
  });

  const pending = total - taken;
  let status = 'ok';
  if (total === 0) status = 'none';
  else if (pending === 0) status = 'ok';
  else status = 'pending';

  return { total, taken, pending, nextDose, lastTakenTime, status };
}

/* ---------------- Datos de demostración ---------------- */
function seedDemoDataIfNeeded(email) {
  const seedFlag = DB_KEYS.SEEDED + email.toLowerCase();
  if (localStorage.getItem(seedFlag)) return;
  const existing = getFamily(email);
  if (existing.length === 0) {
    const family = [
      {
        id: uid('fam'),
        name: 'María Gómez',
        relation: 'Mamá',
        emoji: '👵',
        medications: [
          { id: uid('med'), name: 'Metformina', dose: '850 mg', time: '08:00', log: { [todayKey()]: '08:02' } },
          { id: uid('med'), name: 'Enalapril', dose: '10 mg', time: '14:00', log: { [todayKey()]: '14:05' } },
          { id: uid('med'), name: 'Atorvastatina', dose: '20 mg', time: '20:00', log: {} }
        ]
      },
      {
        id: uid('fam'),
        name: 'Juan Pérez',
        relation: 'Papá',
        emoji: '👴',
        medications: [
          { id: uid('med'), name: 'Losartán', dose: '50 mg', time: '08:00', log: { [todayKey()]: '08:00' } },
          { id: uid('med'), name: 'Aspirina', dose: '100 mg', time: '14:00', log: {} },
          { id: uid('med'), name: 'Omeprazol', dose: '20 mg', time: '20:00', log: {} }
        ]
      }
    ];
    saveFamily(email, family);
  }
  localStorage.setItem(seedFlag, '1');
}


function showToast(message, type = 'default') {
  let toast = document.getElementById('global-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'global-toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.className = 'toast';
  }, 2600);
}


function initTopbar(user) {
  const nameEl = document.getElementById('tb-user-name');
  const avatarEls = document.querySelectorAll('.js-user-avatar');
  if (nameEl) nameEl.textContent = user.name;
  avatarEls.forEach(el => { el.textContent = initials(user.name); });

  const chip = document.getElementById('tb-user-chip');
  const dropdown = document.getElementById('tb-dropdown');
  if (chip && dropdown) {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => dropdown.classList.remove('open'));
  }

  const logoutBtn = document.getElementById('tb-logout');
  if (logoutBtn) logoutBtn.addEventListener('click', logout);

  const bell = document.getElementById('tb-bell');
  if (bell) {
    bell.addEventListener('click', () => {
      showToast('No tienes notificaciones nuevas por ahora.');
    });
  }
}


document.addEventListener('DOMContentLoaded', () => {
  // Cierra cualquier modal abierto al presionar Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
    }
  });
});
