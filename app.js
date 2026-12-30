// ===== À MODIFIER : URL du déploiement Apps Script (elle se termine par /exec) =====
const API_URL = 'https://script.google.com/macros/s/AKfycbzqXoiiKYrorFmvVfvPGZ4gXwxfQOvx5kT2LA1Tf9GK_R0HeWan7ke5PjthjtwFLi5B/exec';
const TUILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM = '© OpenStreetMap';

let token = localStorage.getItem('topos_token');
let config = { dureeDefaut: 8, dureeMax: 30 };
let admin = false, topos = [], vue = 'liste', sel = null, carte = null, calque = null;
const $ = id => document.getElementById(id);

// ---------- Outils ----------
function el(tag, props = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'textContent') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat().filter(Boolean));
  return e;
}
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const jour = d => d.toLocaleDateString('sv-SE');
const plusJ = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fr = s => String(s).includes('-') ? String(s).split('-').reverse().join('/') : s;
const tri = (a, b) => a.localeCompare(b, 'fr');

function toast(msg, erreur) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'show' + (erreur ? ' err' : '');
  clearTimeout(toast.minuteur);
  toast.minuteur = setTimeout(() => { t.className = ''; }, 4500);
}

// ---------- API ----------
async function api(action, data = {}) {
  const r = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token, ...data })
  });
  const j = await r.json();
  if (!j.success && j.error === 'SESSION_EXPIREE') {
    deconnecter('Ta session a expiré, reconnecte-toi.');
    throw new Error('SESSION_EXPIREE');
  }
  if (!j.success) throw new Error(j.error || 'Erreur inconnue.');
  return j;
}

async function agir(fn, ok) {
  try { await fn(); if (ok) toast(ok); await charger(); }
  catch (e) { if (e.message !== 'SESSION_EXPIREE') toast(e.message, true); }
}

// ---------- Cartes : recherche de lieu et sélecteur ----------
function rechercheLieu(m) {
  const q = el('input', { type: 'search', placeholder: 'Rechercher un lieu', 'aria-label': 'Rechercher un lieu' });
  const aller = async () => {
    if (!q.value.trim()) return;
    try {
      const r = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fr&q=' +
        encodeURIComponent(q.value))).json();
      if (!r.length) return toast('Lieu introuvable.', true);
      const b = r[0].boundingbox.map(Number); // sud, nord, ouest, est
      m.fitBounds([[b[0], b[2]], [b[1], b[3]]], { maxZoom: 13 });
    } catch (e) { toast('Recherche impossible pour le moment.', true); }
  };
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aller(); } });
  const d = el('div', { class: 'recherche' }, q,
    el('button', { type: 'button', class: 'btn petit', textContent: 'OK', onclick: aller }));
  L.DomEvent.disableClickPropagation(d);
  return d;
}

// Mini-carte : un clic place le repère et enregistre « lat, lng » dans le champ caché
function selecteurLieu(zone, saisie) {
  const depart = saisie.value ? saisie.value.split(',').map(Number) : null;
  const m = L.map(zone).setView(depart || [46.6, 2.4], depart ? 11 : 5);
  L.tileLayer(TUILES, { maxZoom: 18, attribution: OSM }).addTo(m);
  let repere = null;
  const poser = p => {
    saisie.value = p.lat.toFixed(5) + ', ' + p.lng.toFixed(5);
    if (repere) repere.setLatLng(p);
    else repere = L.circleMarker(p, { radius: 9, weight: 3, color: '#fff', fillColor: '#124492', fillOpacity: 1 }).addTo(m);
  };
  if (depart) poser({ lat: depart[0], lng: depart[1] });
  m.on('click', e => poser(e.latlng));
  zone.append(rechercheLieu(m));
  setTimeout(() => m.invalidateSize(), 50);
}

// ---------- Fenêtre de saisie générique ----------
function formulaire(titre, champs, valider, ok, libelle = 'Valider', aide = '') {
  const dlg = $('dlg');
  const apres = [];
  const rendu = champs.map(c => {
    if (c.type === 'lieu') {
      const zone = el('div', { class: 'carte-lieu' });
      const saisie = el('input', { name: c.name, type: 'hidden', value: c.value || '' });
      apres.push(() => selecteurLieu(zone, saisie));
      return el('div', { class: 'lieu' }, c.label, zone, saisie);
    }
    return el('label', {}, c.label,
      c.type === 'textarea'
        ? el('textarea', { name: c.name, rows: 4, maxlength: c.maxlength, required: c.required, value: c.value || '' })
        : el('input', { name: c.name, type: c.type || 'text', required: c.required, min: c.min, max: c.max,
            maxlength: c.maxlength, list: c.list, value: c.type === 'checkbox' ? null : (c.value || '') }));
  });
  const form = el('form', {},
    el('h2', { textContent: titre }),
    aide && el('p', { class: 'doux', textContent: aide }),
    rendu,
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn sec', textContent: 'Annuler', onclick: () => dlg.close() }),
      el('button', { class: 'btn', textContent: libelle })));
  form.addEventListener('submit', e => {
    e.preventDefault();
    const d = {};
    champs.forEach(c => {
      const f = form.elements[c.name];
      d[c.name] = c.type === 'checkbox' ? f.checked : f.value;
    });
    dlg.close();
    agir(() => valider(d), ok);
  });
  dlg.replaceChildren(form);
  dlg.showModal();
  apres.forEach(f => f());
}

// ---------- Actions ----------
function emprunter(t) {
  const auj = new Date();
  formulaire('Emprunter « ' + t.titre + ' »',
    [{ name: 'dateRetour', label: 'Retour prévu le', type: 'date', required: true,
       value: jour(plusJ(auj, config.dureeDefaut)), min: jour(auj), max: jour(plusJ(auj, config.dureeMax)) }],
    d => api('emprunter', { id: t.id, ...d }), 'Topo emprunté.', 'Emprunter',
    'Durée maximale : ' + config.dureeMax + ' jours.');
}

function prolonger(t) {
  formulaire('Prolonger « ' + t.titre + ' »',
    [{ name: 'dateRetour', label: 'Nouveau retour prévu le', type: 'date', required: true,
       value: t.retourPrevu, min: jour(new Date()) }],
    d => api('prolonger', { id: t.id, ...d }), 'Retour prévu mis à jour.', 'Prolonger',
    'Impossible si quelqu’un a réservé le topo.');
}

function contacter(t) {
  formulaire('Écrire à ' + t.proprietaire,
    [{ name: 'message', label: 'Ton message', type: 'textarea', required: true, maxlength: 1000 }],
    d => api('contacter', { id: t.id, ...d }), 'Message envoyé.', 'Envoyer le message',
    'À propos de « ' + t.titre + ' ». Ton adresse e-mail lui sera communiquée pour qu’il puisse te répondre.');
}

function modifier(t) {
  const champs = [
    { name: 'edition', label: 'Édition', value: t.edition, maxlength: 80 },
    { name: 'datePublication', label: 'Année de publication', value: t.datePublication, maxlength: 10 },
    { name: 'notes', label: 'Notes', type: 'textarea', value: t.notes, maxlength: 300 }
  ];
  if (!t.position || admin) {
    champs.push({ name: 'position', label: 'Lieu du topo : clique sur la carte pour le placer', type: 'lieu', value: t.position });
  }
  formulaire('Modifier « ' + t.titre + ' »', champs,
    d => api('modifier', { id: t.id, ...d }), 'Topo modifié.', 'Enregistrer');
}

function retirer(t) {
  if (confirm('Retirer « ' + t.titre + ' » de la liste ?')) agir(() => api('retirer', { id: t.id }), 'Topo retiré.');
}

function rendre(t) {
  if (confirm('Marquer « ' + t.titre + ' » comme rendu ?')) agir(() => api('rendre', { id: t.id }), 'Topo rendu.');
}

function ajouter() {
  const champs = [
    { name: 'titre', label: 'Titre du topo', required: true, list: 'dlTitres', maxlength: 150 },
    { name: 'region', label: 'Région (facultatif)', list: 'dlRegions', maxlength: 80 },
    { name: 'departement', label: 'Département (facultatif : laisse vide si le topo couvre la région entière)', list: 'dlDeps', maxlength: 80 },
    { name: 'edition', label: 'Édition (ex : 3e édition)', maxlength: 80 },
    { name: 'datePublication', label: 'Année de publication', maxlength: 10 },
    { name: 'notes', label: 'Notes (état, pages manquantes…)', type: 'textarea', maxlength: 300 },
    { name: 'position', label: 'Lieu du topo : clique sur la carte ou cherche un lieu (facultatif)', type: 'lieu' }
  ];
  if (admin) champs.push({ name: 'pourClub', label: 'Ce topo appartient au club', type: 'checkbox' });
  formulaire('Ajouter un topo', champs, d => api('ajouter', d), 'Topo ajouté.', 'Ajouter',
    'Tu en es le propriétaire. Si ce topo existe déjà (même titre, région et département), ton exemplaire s’y ajoute et son lieu est conservé.');
}

async function gererAdmins() {
  let membres;
  try { membres = (await api('admins')).membres; } catch (e) { return toast(e.message, true); }
  const liste = el('div');
  const q = el('input', { type: 'search', placeholder: 'Rechercher un adhérent pour le nommer' });
  const dessiner = () => liste.replaceChildren(...membres
    .filter(m => m.admin || (q.value && norm(m.nom).includes(norm(q.value))))
    .slice(0, 30)
    .map(m => el('p', { class: 'actions' }, m.nom + (m.admin ? ' (admin)' : ''),
      m.fixe ? el('span', { class: 'doux', textContent: 'défini dans le code' })
        : el('button', { class: 'btn petit sec', textContent: m.admin ? 'Retirer' : 'Nommer admin',
            onclick: async () => {
              try { await api('definirAdmin', { id: m.id, admin: !m.admin }); m.admin = !m.admin; dessiner(); }
              catch (e) { toast(e.message, true); }
            } }))));
  q.addEventListener('input', dessiner);
  dessiner();
  const dlg = $('dlg');
  dlg.replaceChildren(el('h2', { textContent: 'Admins' }), q, liste,
    el('div', { class: 'actions' }, el('button', { class: 'btn', textContent: 'Fermer', onclick: () => dlg.close() })));
  dlg.showModal();
}

// ---------- Liste : Région > Département > Topo > Exemplaires ----------
function exemplaire(t) {
  const b = (txt, f, cls = '') => el('button', { class: 'btn petit ' + cls, textContent: txt, onclick: e => { e.stopPropagation(); f(); } });
  const classe = t.empruntParMoi || t.maPosition ? 'moi' : (t.disponible ? 'libre' : 'pris');
  const infos = [t.edition, t.datePublication && 'publié ' + fr(t.datePublication)].filter(Boolean).join(', ');
  const etat = t.disponible ? 'Disponible'
    : (t.empruntParMoi ? 'Emprunté par toi' : 'Emprunté par ' + t.emprunteur) + (t.retourPrevu ? ', retour prévu le ' + fr(t.retourPrevu) : '');
  const file = t.maPosition ? 'Tu es n°' + t.maPosition + ' dans la file d’attente.'
    : (t.nbReservations ? t.nbReservations + ' personne(s) en attente.' : '');
  return el('div', { class: 'ex ' + classe },
    el('p', { class: 'meta', textContent: 'Propriétaire : ' + t.proprietaire + (infos ? ', ' + infos : '') }),
    t.notes && el('p', { class: 'notes', textContent: t.notes }),
    el('p', { class: 'etat', textContent: etat }),
    file && el('p', { class: 'meta', textContent: file }),
    el('div', { class: 'actions' },
      t.peutEmprunter && b('Emprunter', () => emprunter(t)),
      t.peutReserver && b('Réserver', () => agir(() => api('reserver', { id: t.id }), 'Réservation enregistrée.')),
      t.maPosition > 0 && b('Annuler ma réservation', () => agir(() => api('annulerReservation', { id: t.id }), 'Réservation annulée.'), 'sec'),
      t.peutProlonger && b('Prolonger', () => prolonger(t), 'sec'),
      t.peutRendre && b('Marquer comme rendu', () => rendre(t)),
      !t.estProprietaire && b('Contacter', () => contacter(t), 'sec'),
      t.peutModifier && b('Modifier', () => modifier(t), 'sec'),
      t.peutRetirer && b('Retirer', () => retirer(t), 'sec danger')));
}

function bloc(exs) {
  const t = exs[0];
  return el('article', { class: 'topo' + (sel === t.idTopo ? ' choisi' : ''), 'data-topo': t.idTopo, onclick: () => centrer(t) },
    el('h4', { textContent: t.titre }), exs.map(exemplaire));
}

function filtres() {
  const q = norm($('q').value);
  return topos
    .filter(t => norm([t.titre, t.region, t.departement, t.proprietaire].join(' ')).includes(q))
    .filter(t => !$('fDispo').checked || t.disponible)
    .filter(t => !$('fMes').checked || t.estProprietaire || t.empruntParMoi || t.maPosition);
}

function afficherListe() {
  const liste = filtres();
  if (!liste.length) {
    $('liste').replaceChildren(el('p', { class: 'doux', textContent: topos.length
      ? 'Aucun topo ne correspond à ta recherche.'
      : 'Aucun topo pour l’instant. Ajoute le premier avec « Ajouter un topo ».' }));
    return;
  }
  const R = {};
  liste.forEach(t => {
    const reg = (R[t.region || 'Sans région'] = R[t.region || 'Sans région'] || {});
    const dep = (reg[t.departement || ''] = reg[t.departement || ''] || {});
    (dep[t.idTopo] = dep[t.idTopo] || []).push(t);
  });
  $('liste').replaceChildren(...Object.keys(R).sort(tri).map(reg =>
    el('section', {}, el('h2', { textContent: reg }),
      Object.keys(R[reg]).sort((a, b) => a === '' ? -1 : b === '' ? 1 : tri(a, b)).map(dep =>
        el('div', {}, el('h3', { textContent: dep || 'Région entière' }),
          Object.values(R[reg][dep]).sort((a, b) => tri(a[0].titre, b[0].titre)).map(bloc))))));
}

// ---------- Carte générale ----------
function afficherCarte(ajuster) {
  if (!carte) {
    carte = L.map('carte').setView([46.6, 2.4], 5);
    L.tileLayer(TUILES, { maxZoom: 18, attribution: OSM }).addTo(carte);
    calque = L.layerGroup().addTo(carte);
    $('colCarte').append(rechercheLieu(carte));
  }
  carte.invalidateSize();
  calque.clearLayers();
  const vus = {};
  filtres().forEach(t => {
    if (t.lat == null || t.lng == null) return;
    const v = vus[t.idTopo] = vus[t.idTopo] || { t, libre: false };
    if (t.disponible) v.libre = true;
  });
  const points = Object.values(vus).map(({ t, libre }) => {
    const choisi = sel === t.idTopo;
    L.circleMarker([t.lat, t.lng], { radius: choisi ? 12 : 8, weight: choisi ? 4 : 2, color: choisi ? '#124492' : '#fff',
      fillColor: libre ? '#1f7a4d' : '#c2561b', fillOpacity: 1 })
      .bindTooltip(t.titre).on('click', () => choisir(t)).addTo(calque);
    return [t.lat, t.lng];
  });
  if (ajuster && points.length) carte.fitBounds(points, { padding: [40, 40], maxZoom: 11 });
}

function afficher(ajuster) { afficherListe(); afficherCarte(ajuster); }

function montrer(v) {
  vue = v;
  $('mise').dataset.vue = v;
  $('vueListe').setAttribute('aria-pressed', v === 'liste');
  $('vueCarte').setAttribute('aria-pressed', v === 'carte');
  if (carte) setTimeout(() => carte.invalidateSize(), 0);
}

function surligner() {
  document.querySelectorAll('.topo.choisi').forEach(e => e.classList.remove('choisi'));
  const e = document.querySelector('[data-topo="' + sel + '"]');
  if (e) e.classList.add('choisi');
  afficherCarte(false);
  return e;
}

// Clic sur un point de la carte : le topo s'affiche dans la liste
function choisir(t) {
  sel = t.idTopo;
  if (window.innerWidth < 900) montrer('liste');
  const e = surligner();
  if (e) e.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Clic sur un topo de la liste : la carte se centre dessus
function centrer(t) {
  sel = t.idTopo;
  surligner();
  if (carte && t.lat != null && window.innerWidth >= 900) carte.flyTo([t.lat, t.lng], Math.max(carte.getZoom(), 10));
}

function remplirListes() {
  const uniques = champ => [...new Set(topos.map(t => t[champ]).filter(Boolean))].sort(tri);
  [['dlTitres', 'titre'], ['dlRegions', 'region'], ['dlDeps', 'departement']].forEach(([id, champ]) =>
    $(id).replaceChildren(...uniques(champ).map(v => el('option', { value: v }))));
}

async function charger() {
  topos = (await api('topos')).topos;
  remplirListes();
  afficher(true);
}

// ---------- Connexion ----------
async function entrer(r) {
  config = r.config || config;
  admin = !!r.admin;
  $('who').textContent = 'Bonjour ' + r.prenom;
  $('btnAdmins').hidden = !admin;
  $('login').hidden = true;
  $('app').hidden = false;
  $('user').hidden = false;
  $('liste').textContent = 'Chargement…';
  try { await charger(); }
  catch (e) { if (e.message !== 'SESSION_EXPIREE') toast(e.message, true); }
}

function deconnecter(msg) {
  token = null;
  localStorage.removeItem('topos_token');
  $('app').hidden = true;
  $('user').hidden = true;
  $('login').hidden = false;
  if (msg) toast(msg, true);
}

// Date de naissance : saisie au clavier numérique, « / » ajoutés automatiquement. Elle n'est jamais mémorisée.
$('naissance').addEventListener('input', e => {
  const v = e.target.value.replace(/\D/g, '').slice(0, 8);
  e.target.value = v.length > 4 ? v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4)
    : v.length > 2 ? v.slice(0, 2) + '/' + v.slice(2) : v;
});

$('licence').value = localStorage.getItem('topos_licence') || '';

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('naissance').value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return toast('Date de naissance : JJ/MM/AAAA', true);
  const bouton = e.target.querySelector('button');
  bouton.disabled = true;
  try {
    const r = await api('login', { licence: $('licence').value, naissance: m[3] + '-' + m[2] + '-' + m[1] });
    token = r.token;
    localStorage.setItem('topos_token', token);
    if ($('souvenir').checked) localStorage.setItem('topos_licence', $('licence').value.trim());
    else localStorage.removeItem('topos_licence');
    $('naissance').value = '';
    entrer(r);
  } catch (err) { toast(err.message, true); }
  bouton.disabled = false;
});

$('logout').addEventListener('click', () => { api('logout').catch(() => {}); deconnecter(); });
$('add').addEventListener('click', ajouter);
$('btnAdmins').addEventListener('click', gererAdmins);
$('vueListe').addEventListener('click', () => montrer('liste'));
$('vueCarte').addEventListener('click', () => montrer('carte'));
['q', 'fDispo', 'fMes'].forEach(id => $(id).addEventListener('input', () => afficher(true)));

if (token) { $('login').hidden = true; api('session').then(entrer).catch(() => { $('login').hidden = false; }); }
