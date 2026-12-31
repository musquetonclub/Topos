// ===== À MODIFIER : URL du déploiement Apps Script (elle se termine par /exec) =====
const API_URL = 'https://script.google.com/macros/s/AKfycbzqXoiiKYrorFmvVfvPGZ4gXwxfQOvx5kT2LA1Tf9GK_R0HeWan7ke5PjthjtwFLi5B/exec';
const TUILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM = '© OpenStreetMap';

let token = localStorage.getItem('topos_token');
let config = { dureeMax: 30 };
let admin = false, topos = [], vue = 'liste', sel = null, carte = null, calque = null, observateurPhotos = null;
let prochainIdListe = 0;
const cachePhotos = new Map();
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
const tri = (a, b) => String(a).localeCompare(String(b), 'fr');
const normRegion = s => norm(s).replace(/[^a-z0-9]/g, '');
const REGIONS = [
  'Auvergne-Rhône-Alpes', 'Bourgogne-Franche-Comté', 'Bretagne', 'Centre-Val de Loire',
  'Corse', 'Grand Est', 'Hauts-de-France', 'Normandie', 'Nouvelle-Aquitaine', 'Occitanie',
  'Pays de la Loire', 'Provence-Alpes-Côte d’Azur', 'Île-de-France', 'Guadeloupe',
  'Martinique', 'Guyane', 'La Réunion', 'Mayotte'
];
let ACTIVITES = [
  'Escalade', 'Randonnée', 'Alpinisme', 'Canyon', 'Ski de randonnée',
  'Raquettes à neige', 'Via ferrata', 'Spéléologie', 'VTT', 'Autre'
];
const regionParNom = new Map(REGIONS.map(region => [normRegion(region), region]));
function regionCanonique(valeur) {
  const texte = String(valeur || '').trim();
  return texte ? regionParNom.get(normRegion(texte)) || texte : '';
}
const normDepartement = s => norm(s).replace(/[^a-z0-9]/g, '');
const DEPARTEMENTS = [
  ['01', 'Ain'], ['02', 'Aisne'], ['03', 'Allier'], ['04', 'Alpes-de-Haute-Provence'],
  ['05', 'Hautes-Alpes'], ['06', 'Alpes-Maritimes'], ['07', 'Ardèche'], ['08', 'Ardennes'],
  ['09', 'Ariège'], ['10', 'Aube'], ['11', 'Aude'], ['12', 'Aveyron'],
  ['13', 'Bouches-du-Rhône'], ['14', 'Calvados'], ['15', 'Cantal'], ['16', 'Charente'],
  ['17', 'Charente-Maritime'], ['18', 'Cher'], ['19', 'Corrèze'], ['2A', 'Corse-du-Sud'],
  ['2B', 'Haute-Corse'], ['21', 'Côte-d’Or'], ['22', 'Côtes-d’Armor'], ['23', 'Creuse'],
  ['24', 'Dordogne'], ['25', 'Doubs'], ['26', 'Drôme'], ['27', 'Eure'], ['28', 'Eure-et-Loir'],
  ['29', 'Finistère'], ['30', 'Gard'], ['31', 'Haute-Garonne'], ['32', 'Gers'],
  ['33', 'Gironde'], ['34', 'Hérault'], ['35', 'Ille-et-Vilaine'], ['36', 'Indre'],
  ['37', 'Indre-et-Loire'], ['38', 'Isère'], ['39', 'Jura'], ['40', 'Landes'],
  ['41', 'Loir-et-Cher'], ['42', 'Loire'], ['43', 'Haute-Loire'], ['44', 'Loire-Atlantique'],
  ['45', 'Loiret'], ['46', 'Lot'], ['47', 'Lot-et-Garonne'], ['48', 'Lozère'],
  ['49', 'Maine-et-Loire'], ['50', 'Manche'], ['51', 'Marne'], ['52', 'Haute-Marne'],
  ['53', 'Mayenne'], ['54', 'Meurthe-et-Moselle'], ['55', 'Meuse'], ['56', 'Morbihan'],
  ['57', 'Moselle'], ['58', 'Nièvre'], ['59', 'Nord'], ['60', 'Oise'], ['61', 'Orne'],
  ['62', 'Pas-de-Calais'], ['63', 'Puy-de-Dôme'], ['64', 'Pyrénées-Atlantiques'],
  ['65', 'Hautes-Pyrénées'], ['66', 'Pyrénées-Orientales'], ['67', 'Bas-Rhin'],
  ['68', 'Haut-Rhin'], ['69', 'Rhône'], ['70', 'Haute-Saône'], ['71', 'Saône-et-Loire'],
  ['72', 'Sarthe'], ['73', 'Savoie'], ['74', 'Haute-Savoie'], ['75', 'Paris'],
  ['76', 'Seine-Maritime'], ['77', 'Seine-et-Marne'], ['78', 'Yvelines'], ['79', 'Deux-Sèvres'],
  ['80', 'Somme'], ['81', 'Tarn'], ['82', 'Tarn-et-Garonne'], ['83', 'Var'], ['84', 'Vaucluse'],
  ['85', 'Vendée'], ['86', 'Vienne'], ['87', 'Haute-Vienne'], ['88', 'Vosges'], ['89', 'Yonne'],
  ['90', 'Territoire de Belfort'], ['91', 'Essonne'], ['92', 'Hauts-de-Seine'],
  ['93', 'Seine-Saint-Denis'], ['94', 'Val-de-Marne'], ['95', 'Val-d’Oise'],
  ['971', 'Guadeloupe'], ['972', 'Martinique'], ['973', 'Guyane'], ['974', 'La Réunion'],
  ['976', 'Mayotte']
];
const departementParCode = new Map(DEPARTEMENTS);
const departementParNom = new Map(DEPARTEMENTS.map(([code, nom]) => [normDepartement(nom), [code, nom]]));
function departementCanonique(valeur) {
  const texte = String(valeur || '').trim();
  if (!texte) return '';
  const avecCode = texte.match(/^(.*?)\s*\((2A|2B|\d{2,3})\)$/i);
  const code = avecCode ? avecCode[2].toUpperCase() : texte.toUpperCase();
  const nom = avecCode ? avecCode[1].trim() : '';
  if (departementParCode.has(code)) {
    const canonique = departementParCode.get(code);
    return !avecCode || normDepartement(nom) === normDepartement(canonique) ? canonique : '';
  }
  const departement = departementParNom.get(normDepartement(nom || texte));
  return departement ? departement[1] : '';
}
function departementAffiche(valeur) {
  const texte = String(valeur || '').trim();
  const canonique = departementCanonique(texte);
  if (!canonique) return texte;
  const [code] = departementParNom.get(normDepartement(canonique));
  return `${canonique} (${code})`;
}
function departementValeur(valeur) {
  return departementCanonique(valeur);
}

function suggestions(input, sourceId) {
  const conteneur = el('div', { class: 'champ-liste' });
  const liste = el('div', { class: 'suggestions', role: 'listbox', id: 'suggestions-' + ++prochainIdListe, hidden: true });
  const fleche = el('button', { type: 'button', class: 'liste-fleche', 'aria-label': 'Afficher la liste',
    'aria-expanded': 'false', 'aria-controls': liste.id, title: 'Afficher la liste', textContent: '▾',
    onmousedown: e => e.preventDefault() });
  let valeurs = [], actif = -1;
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-haspopup', 'listbox');
  input.setAttribute('aria-controls', liste.id);
  input.setAttribute('aria-expanded', 'false');

  const fermer = () => {
    liste.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    fleche.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    actif = -1;
  };
  const choisir = valeur => {
    input.value = valeur;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    fermer();
  };
  const dessiner = () => {
    const source = $(sourceId);
    const filtre = norm(input.value.trim());
    valeurs = source ? [...source.options].map(option => ({ value: option.value, label: option.label || option.value }))
      .filter((option, index, tout) => option.value && tout.findIndex(item => item.value === option.value) === index
        && (!filtre || norm(option.label).includes(filtre) || norm(option.value).includes(filtre)))
      .slice(0, sourceId === 'dlDeps' ? 110 : 20) : [];
    actif = -1;
    liste.replaceChildren(...valeurs.map((valeur, index) => el('button', {
      type: 'button', role: 'option', id: liste.id + '-' + index, 'aria-selected': 'false',
      textContent: valeur.label,
      onmousedown: e => e.preventDefault(),
      onclick: () => choisir(valeur.value)
    })));
    const cadre = input.closest('dialog').getBoundingClientRect();
    const champ = input.getBoundingClientRect();
    const bas = cadre.bottom - champ.bottom - 12;
    const haut = champ.top - cadre.top - 12;
    const espace = Math.max(bas, haut);
    liste.classList.toggle('vers-le-haut', haut > bas);
    liste.style.maxHeight = Math.max(80, Math.min(224, espace - 8)) + 'px';
    return valeurs.length > 0;
  };
  const ouvrir = () => {
    if (!dessiner()) return fermer();
    liste.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    fleche.setAttribute('aria-expanded', 'true');
  };
  fleche.addEventListener('click', () => {
    if (liste.hidden) ouvrir();
    else fermer();
  });
  input.addEventListener('input', () => {
    if (input.value.trim().length >= 3) ouvrir();
    else fermer();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') return fermer();
    if (liste.hidden || !valeurs.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      actif = (actif + (e.key === 'ArrowDown' ? 1 : -1) + valeurs.length) % valeurs.length;
      [...liste.children].forEach((option, index) => option.setAttribute('aria-selected', String(index === actif)));
      input.setAttribute('aria-activedescendant', liste.children[actif].id);
      liste.children[actif].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && actif >= 0) {
      e.preventDefault();
      choisir(valeurs[actif]);
    }
  });
  input.addEventListener('blur', () => setTimeout(fermer, 120));
  conteneur.append(el('div', { class: 'champ-liste-saisie' }, input, fleche), liste);
  return conteneur;
}

async function lireFichierPhoto(fichier) {
  let image;
  let urlTemporaire = '';
  try {
    if (window.createImageBitmap) image = await createImageBitmap(fichier);
    else {
      urlTemporaire = URL.createObjectURL(fichier);
      image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve({ width: element.naturalWidth, height: element.naturalHeight,
          image: element, close: () => URL.revokeObjectURL(urlTemporaire) });
        element.onerror = () => {
          URL.revokeObjectURL(urlTemporaire);
          reject(new Error('Impossible de lire cette image.'));
        };
        element.src = urlTemporaire;
      });
    }
  } catch (e) { throw new Error('Impossible de lire cette image. Choisis une photo JPEG, PNG ou WebP.'); }
  const echelle = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * echelle));
  canvas.height = Math.max(1, Math.round(image.height * echelle));
  const contexte = canvas.getContext('2d');
  if (!contexte) {
    image.close();
    throw new Error('Impossible de préparer cette photo.');
  }
  contexte.drawImage(image.image || image, 0, 0, canvas.width, canvas.height);
  image.close();
  const editee = await ouvrirEditeurPhoto(canvas);
  if (!editee) return null;
  let blob;
  for (const qualite of [.82, .7, .58]) {
    blob = await new Promise(resolve => editee.toBlob(resolve, 'image/jpeg', qualite));
    if (blob && blob.size <= 1200000) break;
  }
  if (!blob || blob.size > 1200000) throw new Error('Cette photo reste trop volumineuse après compression.');
  const data = await new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result).split(',')[1]);
    lecteur.onerror = () => reject(new Error('Impossible de préparer cette photo.'));
    lecteur.readAsDataURL(blob);
  });
  return { data, mimeType: 'image/jpeg', name: fichier.name, previewUrl: URL.createObjectURL(blob) };
}

function ouvrirEditeurPhoto(source) {
  return new Promise(resolve => {
    const dialogue = el('dialog', { class: 'editeur-photo-dialogue' });
    const canevas = document.createElement('canvas');
    canevas.width = source.width;
    canevas.height = source.height;
    canevas.getContext('2d').drawImage(source, 0, 0);
    let recadrage = { x: 0, y: 0, largeur: 1, hauteur: 1 };
    let resultat = null;
    let glissement = null;
    const scene = el('div', { class: 'editeur-photo-scene' }, canevas);
    const cadre = el('div', { class: 'editeur-photo-cadre', role: 'group',
      'aria-label': 'Cadre de recadrage' });
    const poignees = [];
    for (const position of ['haut-gauche', 'haut-droite', 'bas-gauche', 'bas-droite']) {
      poignees.push(el('span', { class: 'poignee-recadrage ' + position, 'data-poignee': position,
        'aria-hidden': 'true' }));
    }
    cadre.append(...poignees);
    scene.append(cadre);
    const aide = el('p', { class: 'doux', textContent: 'Déplace le cadre pour le positionner et fais glisser ses coins pour le redimensionner.' });
    const mettreAJourCadre = () => {
      cadre.style.left = (recadrage.x * 100) + '%';
      cadre.style.top = (recadrage.y * 100) + '%';
      cadre.style.width = (recadrage.largeur * 100) + '%';
      cadre.style.height = (recadrage.hauteur * 100) + '%';
    };
    const boutonTourner = el('button', { type: 'button', class: 'btn petit sec',
      textContent: 'Tourner de 90°', onclick: () => {
        const tourne = document.createElement('canvas');
        tourne.width = canevas.height;
        tourne.height = canevas.width;
        const contexte = tourne.getContext('2d');
        contexte.translate(tourne.width, 0);
        contexte.rotate(Math.PI / 2);
        contexte.drawImage(canevas, 0, 0);
        canevas.width = tourne.width;
        canevas.height = tourne.height;
        canevas.getContext('2d').drawImage(tourne, 0, 0);
        recadrage = { x: 0, y: 0, largeur: 1, hauteur: 1 };
        requestAnimationFrame(mettreAJourCadre);
      } });
    dialogue.append(
      el('h2', { textContent: 'Modifier la photo' }),
      aide,
      scene,
      el('div', { class: 'photos-actions editeur-photo-actions' }, boutonTourner),
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'btn sec', textContent: 'Annuler',
          onclick: () => dialogue.close() }),
        el('button', { type: 'button', class: 'btn', textContent: 'Utiliser cette photo',
          onclick: () => {
            const x = Math.max(0, Math.round(recadrage.x * canevas.width));
            const y = Math.max(0, Math.round(recadrage.y * canevas.height));
            const largeur = Math.max(1, Math.min(canevas.width - x, Math.round(recadrage.largeur * canevas.width)));
            const hauteur = Math.max(1, Math.min(canevas.height - y, Math.round(recadrage.hauteur * canevas.height)));
            resultat = document.createElement('canvas');
            resultat.width = largeur;
            resultat.height = hauteur;
            resultat.getContext('2d').drawImage(canevas, x, y, largeur, hauteur, 0, 0, largeur, hauteur);
            dialogue.close();
          } })));
    scene.addEventListener('pointerdown', e => {
      if (e.target !== cadre && !cadre.contains(e.target)) return;
      const bounds = scene.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (e.clientY - bounds.top) / bounds.height));
      const poignee = e.target.dataset.poignee;
      glissement = { x, y, initial: { ...recadrage }, poignee: poignee || '' };
      scene.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    scene.addEventListener('pointermove', e => {
      if (!glissement) return;
      const bounds = scene.getBoundingClientRect();
      const dx = (e.clientX - (bounds.left + glissement.x * bounds.width)) / bounds.width;
      const dy = (e.clientY - (bounds.top + glissement.y * bounds.height)) / bounds.height;
      const initial = glissement.initial;
      if (!glissement.poignee) {
        recadrage.x = Math.max(0, Math.min(1 - initial.largeur, initial.x + dx));
        recadrage.y = Math.max(0, Math.min(1 - initial.hauteur, initial.y + dy));
      } else {
        const gauche = glissement.poignee.includes('gauche');
        const haut = glissement.poignee.startsWith('haut');
        const minX = Math.min(.08, initial.largeur);
        const minY = Math.min(.08, initial.hauteur);
        const gaucheInitiale = initial.x;
        const droiteInitiale = initial.x + initial.largeur;
        const hautInitial = initial.y;
        const basInitial = initial.y + initial.hauteur;
        let gaucheCadre = gauche ? gaucheInitiale + dx : gaucheInitiale;
        let droiteCadre = gauche ? droiteInitiale : droiteInitiale + dx;
        let hautCadre = haut ? hautInitial + dy : hautInitial;
        let basCadre = haut ? basInitial : basInitial + dy;
        gaucheCadre = Math.max(0, Math.min(gaucheCadre, droiteCadre - minX));
        droiteCadre = Math.min(1, Math.max(droiteCadre, gaucheCadre + minX));
        hautCadre = Math.max(0, Math.min(hautCadre, basCadre - minY));
        basCadre = Math.min(1, Math.max(basCadre, hautCadre + minY));
        recadrage = { x: gaucheCadre, y: hautCadre,
          largeur: droiteCadre - gaucheCadre, hauteur: basCadre - hautCadre };
      }
      mettreAJourCadre();
    });
    const terminerGlissement = () => { glissement = null; };
    scene.addEventListener('pointerup', terminerGlissement);
    scene.addEventListener('pointercancel', terminerGlissement);
    dialogue.addEventListener('close', () => {
      dialogue.remove();
      resolve(resultat);
    }, { once: true });
    document.body.append(dialogue);
    dialogue.showModal();
    requestAnimationFrame(mettreAJourCadre);
  });
}

function chargerPhoto(id) {
  if (!cachePhotos.has(id)) {
    const promesse = api('photo', { photoId: id }).then(photo => {
      const octets = Uint8Array.from(atob(photo.data), c => c.charCodeAt(0));
      return URL.createObjectURL(new Blob([octets], { type: photo.mimeType }));
    }).catch(e => {
      cachePhotos.delete(id);
      throw e;
    });
    cachePhotos.set(id, promesse);
  }
  return cachePhotos.get(id);
}

function champPhotos(valeurs) {
  const photos = (valeurs || []).map(id => ({ id }));
  const traitements = [];
  const galerie = el('div', { class: 'photos-editeur' });
  const camera = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true,
    'aria-label': 'Prendre une photo de cet exemplaire' });
  const importer = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const dessiner = () => {
    galerie.replaceChildren(...photos.map((photo, index) => {
      const apercu = el('div', { class: 'photo-apercu' });
      const img = el('img', { alt: 'Photo ' + (index + 1) });
      if (photo.previewUrl) img.src = photo.previewUrl;
      else chargerPhoto(photo.id).then(url => { if (img.isConnected) img.src = url; })
        .catch(() => { if (apercu.isConnected) apercu.append(el('span', { class: 'photo-erreur', textContent: 'Aperçu indisponible' })); });
      apercu.append(img,
        el('label', { class: 'photo-principale' },
          el('input', { type: 'radio', name: 'photoPrincipale', checked: index === 0,
            onchange: () => { photos.unshift(photos.splice(index, 1)[0]); dessiner(); } }),
          'Principale'),
        el('button', { type: 'button', class: 'btn petit sec', textContent: 'Modifier',
          onclick: async () => {
            try {
              const url = photo.previewUrl || await chargerPhoto(photo.id);
              const reponse = await fetch(url);
              if (!reponse.ok) throw new Error('Impossible de charger cette photo.');
              const blob = await reponse.blob();
              const fichier = new File([blob], photo.name || 'photo.jpg', { type: blob.type || 'image/jpeg' });
              const modifiee = await lireFichierPhoto(fichier);
              if (!modifiee) return;
              if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
              photos[index] = modifiee;
              dessiner();
            } catch (e) { toast(e.message || 'Impossible de modifier cette photo.', true); }
          } }),
        el('button', { type: 'button', class: 'btn petit sec danger', textContent: 'Supprimer',
          onclick: () => {
            const retiree = photos.splice(index, 1)[0];
            if (retiree.previewUrl) URL.revokeObjectURL(retiree.previewUrl);
            dessiner();
          } }));
      return apercu;
    }));
  };
  let selectionEnCours = 0;
  const ajouterFichiers = async fichiers => {
    const selection = [...fichiers];
    if (photos.length + selectionEnCours + selection.length > 4) return toast('Tu peux ajouter au maximum 4 photos.', true);
    selectionEnCours += selection.length;
    const traitement = (async () => {
      const nouvelles = [];
      try {
        for (const fichier of selection) {
          const nouvelle = await lireFichierPhoto(fichier);
          if (nouvelle) nouvelles.push(nouvelle);
        }
      } catch (e) {
        nouvelles.forEach(photo => URL.revokeObjectURL(photo.previewUrl));
        throw e;
      }
      photos.push(...nouvelles);
      dessiner();
    })().catch(e => {
      toast(e.message, true);
      throw e;
    }).finally(() => {
      selectionEnCours -= selection.length;
    });
    traitements.push(traitement);
    traitement.then(() => traitements.splice(traitements.indexOf(traitement), 1),
      () => traitements.splice(traitements.indexOf(traitement), 1));
    try {
      await traitement;
    } catch (e) {
      return;
    }
  };
  camera.addEventListener('change', () => { ajouterFichiers(camera.files); camera.value = ''; });
  importer.addEventListener('change', () => { ajouterFichiers(importer.files); importer.value = ''; });
  const conteneur = el('div', { class: 'photos-champ' },
    el('div', { class: 'photos-actions' },
      el('button', { type: 'button', class: 'btn petit sec', textContent: 'Prendre une photo', onclick: () => camera.click() }),
      el('button', { type: 'button', class: 'btn petit sec', textContent: 'Importer des photos', onclick: () => importer.click() })),
    camera, importer, galerie);
  dessiner();
  return {
    element: conteneur,
    attendre: async () => {
      const resultats = await Promise.allSettled(traitements);
      const echec = resultats.find(resultat => resultat.status === 'rejected');
      if (echec) throw echec.reason;
    },
    liberer: () => photos.forEach(photo => { if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl); }),
    valeur: () => photos.map(photo => photo.id || {
      data: photo.data, mimeType: photo.mimeType, name: photo.name
    })
  };
}

function toast(msg, erreur) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'show' + (erreur ? ' err' : '');
  clearTimeout(toast.minuteur);
  toast.minuteur = setTimeout(() => { t.className = ''; }, 4500);
}

// ---------- API ----------
async function api(action, data = {}) {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), 90000);
  try {
    const r = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, ...data }),
      signal: controleur.signal
    });
    const j = await r.json();
    if (!j.success && j.error === 'SESSION_EXPIREE') {
      deconnecter('Ta session a expiré, reconnecte-toi.');
      throw new Error('SESSION_EXPIREE');
    }
    if (!j.success) throw new Error(j.error || 'Erreur inconnue.');
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Le serveur ne répond pas. Réessaie dans un instant.');
    throw e;
  } finally {
    clearTimeout(minuteur);
  }
}

async function agir(fn, ok) {
  try { await fn(); if (ok) toast(ok); await charger(); }
  catch (e) { if (e.message !== 'SESSION_EXPIREE') toast(e.message, true); }
}

// ---------- Cartes : recherche de lieu et sélecteur ----------
function rechercheLieu(m, selectionner) {
  const q = el('input', { type: 'search', placeholder: 'Lieu, pays, département ou région',
    'aria-label': 'Rechercher un lieu, pays, département ou région' });
  const aller = async () => {
    if (!q.value.trim()) return;
    try {
      const reponse = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&accept-language=fr&q=' +
        encodeURIComponent(q.value));
      if (!reponse.ok) throw new Error('Recherche de lieu indisponible.');
      const r = await reponse.json();
      if (!r.length) return toast('Lieu introuvable.', true);
      const lieu = r[0];
      const b = (lieu.boundingbox || []).map(Number); // sud, nord, ouest, est
      const adresse = lieu.address || {};
      const paysEntier = lieu.addresstype === 'country' || lieu.type === 'country' || lieu.place_rank === 4;
      const region = lieu.addresstype === 'state';
      const departement = lieu.addresstype === 'county';
      const administratif = lieu.class === 'boundary' || lieu.type === 'administrative' || region || departement;
      let p = { lat: Number(lieu.lat), lng: Number(lieu.lon) };
      if (paysEntier && b.length === 4 && b.every(Number.isFinite)) {
        p = { lat: (b[0] + b[1]) / 2, lng: (b[2] + b[3]) / 2 };
      }
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) throw new Error('Position de lieu invalide.');
      if (selectionner) {
        m.setView(p, paysEntier ? 5 : region ? 6 : departement ? 8 : administratif ? 10 : 13);
        selectionner(p, { paysEntier, pays: adresse.country || lieu.name || '' });
      } else if (b.length === 4) {
        m.fitBounds([[b[0], b[2]], [b[1], b[3]]], { maxZoom: 13 });
      }
    } catch (e) { toast(e.message || 'Recherche impossible pour le moment.', true); }
  };
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aller(); } });
  const d = el('div', { class: 'recherche' }, q,
    el('button', { type: 'button', class: 'btn petit', textContent: 'OK', onclick: aller }));
  L.DomEvent.disableClickPropagation(d);
  return d;
}

// Mini-carte : un clic place le repère et enregistre « lat, lng » dans le champ caché
function selecteurLieu(zone, saisie, champsGeo) {
  const depart = saisie.value ? saisie.value.split(',').map(Number) : null;
  const m = L.map(zone).setView(depart || [46.6, 2.4], depart ? 11 : 5);
  L.tileLayer(TUILES, { maxZoom: 18, attribution: OSM }).addTo(m);
  let repere = null;
  let demandeAdresse = 0, minuteurAdresse, terminerAdresse;
  let adresseEnAttente = Promise.resolve();
  const actualiserAdresse = p => {
    if (!champsGeo || (!champsGeo.region && !champsGeo.departement)) return adresseEnAttente;
    const demande = ++demandeAdresse;
    clearTimeout(minuteurAdresse);
    if (terminerAdresse) terminerAdresse();
    adresseEnAttente = new Promise(resolve => {
      terminerAdresse = resolve;
      minuteurAdresse = setTimeout(async () => {
        const controleur = new AbortController();
        const delai = setTimeout(() => controleur.abort(), 12000);
        try {
          const url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=10&accept-language=fr&lat=' +
            encodeURIComponent(p.lat) + '&lon=' + encodeURIComponent(p.lng);
          const reponse = await fetch(url, { signal: controleur.signal });
          if (!reponse.ok) throw new Error('Géolocalisation indisponible.');
          const resultat = await reponse.json();
          if (demande !== demandeAdresse) return;
          const adresse = resultat.address || {};
          const etranger = adresse.country_code && adresse.country_code.toLowerCase() !== 'fr';
          const pays = adresse.country || '';
          const region = regionCanonique(adresse.state || adresse.region || adresse.province || adresse.state_district || '');
          const departement = etranger ? '' : departementAffiche(adresse.county || adresse.state_district || '');
          if (champsGeo.pays) champsGeo.pays.value = pays;
          if (champsGeo.region) champsGeo.region.value = region;
          if (champsGeo.departement) champsGeo.departement.value = departement;
          if (!region && !pays) toast('Point placé, mais pays et région introuvables. Vérifie les champs.', true);
          else if (!region && !etranger) toast('Point placé, mais région introuvable. Vérifie le champ Région.', true);
          else if (!etranger && !departement) toast('Point placé, mais département introuvable. Vérifie le champ Département.', true);
        } catch (e) {
          if (demande === demandeAdresse) toast('Point placé, mais région et département non récupérés : ' +
            (e.name === 'AbortError' ? 'délai de géolocalisation dépassé.' : e.message), true);
        } finally {
          clearTimeout(delai);
          if (demande === demandeAdresse) {
            terminerAdresse = null;
            resolve();
          }
        }
      }, 1100);
    });
    return adresseEnAttente;
  };
  const annulerGeocodage = () => {
    demandeAdresse++;
    clearTimeout(minuteurAdresse);
    if (terminerAdresse) terminerAdresse();
    terminerAdresse = null;
    adresseEnAttente = Promise.resolve();
  };
  const poser = (p, geocoder = true) => {
    saisie.value = p.lat.toFixed(5) + ', ' + p.lng.toFixed(5);
    if (repere) repere.setLatLng(p);
    else repere = L.circleMarker(p, { radius: 9, weight: 3, color: '#fff', fillColor: '#124492', fillOpacity: 1 }).addTo(m);
    if (geocoder) actualiserAdresse(p);
    else annulerGeocodage();
  };
  const definirPosition = position => {
    const coordonnees = position ? position.split(',').map(Number) : [];
    if (coordonnees.length !== 2 || !coordonnees.every(Number.isFinite)
        || Math.abs(coordonnees[0]) > 90 || Math.abs(coordonnees[1]) > 180) {
      annulerGeocodage();
      saisie.value = '';
      if (repere) { m.removeLayer(repere); repere = null; }
      return;
    }
    const p = { lat: coordonnees[0], lng: coordonnees[1] };
    poser(p, false);
    m.setView(p, 11);
  };
  if (depart) poser({ lat: depart[0], lng: depart[1] }, false);
  m.on('click', e => poser(e.latlng));
  zone.append(rechercheLieu(m, (p, resultat) => {
    if (resultat.paysEntier) {
      poser(p, false);
      if (champsGeo.pays) champsGeo.pays.value = resultat.pays;
      if (champsGeo.region) champsGeo.region.value = '';
      if (champsGeo.departement) champsGeo.departement.value = '';
    } else {
      poser(p);
    }
  }));
  setTimeout(() => m.invalidateSize(), 50);
  return { attendreGeocodage: () => adresseEnAttente, definirPosition };
}

// ---------- Fenêtre de saisie générique ----------
function formulaire(titre, champs, valider, ok, libelle = 'Valider', aide = '') {
  const dlg = $('dlg');
  const apres = [];
  const changements = [];
  const selecteursLieu = {};
  const champsPhotos = {};
  const rendu = champs.map(c => {
    if (c.type === 'section') {
      return el('h3', { class: 'form-section', textContent: c.label });
    }
    if (c.type === 'lieu') {
      const zone = el('div', { class: 'carte-lieu' });
      const saisie = el('input', { name: c.name, type: 'hidden', value: c.value || '' });
      apres.push(form => {
        selecteursLieu[c.name] = selecteurLieu(zone, saisie, {
          pays: c.paysField ? form.elements[c.paysField] : null,
          region: c.regionField ? form.elements[c.regionField] : null,
          departement: c.departementField ? form.elements[c.departementField] : null
        });
      });
      return el('div', { class: 'lieu' }, el('span', { textContent: c.label }), zone, saisie);
    }
    if (c.type === 'photos') {
      const controle = champPhotos(c.value);
      champsPhotos[c.name] = controle;
      return el('div', { class: 'form-field' },
        el('span', { class: 'libelle-champ', textContent: c.label }),
        el('p', { class: 'meta', textContent: 'Jusqu’à 4 photos. La première est affichée dans la liste.' }),
        controle.element);
    }
    if (c.type === 'multi-checkbox') {
      const selection = new Set(Array.isArray(c.value) ? c.value : []);
      const choix = el('div', { class: 'choix-multiples' },
        ...c.options.map(option => el('label', { class: 'case' },
          el('input', { type: 'checkbox', name: c.name, value: option, checked: selection.has(option) }),
          option)));
      return el('fieldset', { class: 'form-field choix-multiples-champ' },
        el('legend', { class: 'libelle-champ', textContent: c.label }), choix);
    }
    const champ = c.type === 'textarea'
        ? el('textarea', { name: c.name, rows: 4, maxlength: c.maxlength, required: c.required,
            autofocus: c.autofocus, value: c.value || '' })
        : el('input', { name: c.name, type: c.type || 'text', required: c.required, min: c.min, max: c.max,
            autofocus: c.autofocus,
            maxlength: c.maxlength, value: c.type === 'checkbox' ? null
              : c.name === 'departement' ? departementAffiche(c.value)
                : c.name === 'region' ? regionCanonique(c.value) || (c.value || '') : (c.value || '') });
    if (c.onChange) changements.push(() => champ.addEventListener('input', () => c.onChange(form, champ)));
    if (c.type === 'checkbox') {
      return el('label', { class: 'case' }, champ, c.label,
        c.required && el('span', { class: 'obligatoire', textContent: '*', 'aria-hidden': 'true' }));
    }
    const id = 'champ-' + ++prochainIdListe;
    champ.id = id;
    const etiquette = el('label', { htmlFor: id },
      el('span', {}, c.label, c.required && el('span', { class: 'obligatoire', textContent: '*', 'aria-hidden': 'true' })));
    return el('div', { class: 'form-field' }, etiquette, c.list ? suggestions(champ, c.list) : champ);
  });
  const enregistrer = el('button', { type: 'submit', class: 'btn', textContent: libelle });
  const form = el('form', {},
    el('h2', { textContent: titre }),
    aide && el('p', { class: 'doux', textContent: aide }),
    rendu,
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn sec', textContent: 'Annuler', onclick: () => dlg.close() }),
      enregistrer));
  form.selecteursLieu = selecteursLieu;
  dlg.addEventListener('close', () => Object.values(champsPhotos).forEach(champ => champ.liberer()), { once: true });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (enregistrer.disabled) return;
    enregistrer.disabled = true;
    enregistrer.textContent = 'Enregistrement…';
    try {
      const lieux = Object.values(selecteursLieu);
      if (lieux.length) await Promise.all(lieux.map(lieu => lieu.attendreGeocodage()));
      await Promise.all(Object.values(champsPhotos).map(champ => champ.attendre()));
      const regionSaisie = form.elements.region;
      const paysSaisi = form.elements.pays;
      if (regionSaisie && form.elements.departement
          && ((paysSaisi && paysSaisi.value.trim() && !regionSaisie.value.trim())
            || (regionSaisie.value.trim() && !regionParNom.has(normRegion(regionSaisie.value.trim()))))) {
        form.elements.departement.value = '';
      }
      const d = {};
      champs.forEach(c => {
        if (!c.name) return;
        if (c.type === 'photos') {
          d[c.name] = champsPhotos[c.name].valeur();
        } else if (c.type === 'multi-checkbox') {
          d[c.name] = [...form.querySelectorAll('input[name="' + c.name + '"]:checked')].map(input => input.value);
        } else {
          const f = form.elements[c.name];
          if (c.name === 'departement' && f.value.trim() && !departementCanonique(f.value)) {
            throw new Error('Choisis un département dans la liste proposée.');
          }
          d[c.name] = c.type === 'checkbox' ? f.checked
            : c.name === 'region' ? regionCanonique(f.value)
              : c.name === 'departement' ? departementValeur(f.value) : f.value;
        }
      });
      await valider(d);
      dlg.close();
      if (ok) toast(ok);
      await charger();
    } catch (err) {
      if (err.message !== 'SESSION_EXPIREE') toast(err.message || 'Enregistrement impossible.', true);
    } finally {
      if (dlg.open) {
        enregistrer.disabled = false;
        enregistrer.textContent = libelle;
      }
    }
  });
  dlg.replaceChildren(form);
  dlg.showModal();
  apres.forEach(f => f(form));
  changements.forEach(f => f());
}

// ---------- Actions ----------
async function emprunter(t) {
  try { config = (await api('config')).config; }
  catch (e) { return toast(e.message, true); }
  const auj = new Date();
  formulaire('Emprunter « ' + t.titre + ' »',
    [{ name: 'dateRetour', label: 'Retour prévu le', type: 'date', required: true,
       value: jour(plusJ(auj, config.dureeMax)), min: jour(auj), max: jour(plusJ(auj, config.dureeMax)) }],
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
    d => api('contacter', { id: t.id, ...d }), 'Message envoyé.', 'Envoyer',
    'À propos de « ' + t.titre + ' ». Ton adresse e-mail lui sera communiquée pour qu’il puisse te répondre.');
}

function modifier(t) {
  const champs = [
    { type: 'section', label: 'Informations générales du topo' },
    { name: 'activites', label: 'Activités du topo', type: 'multi-checkbox', options: ACTIVITES, value: t.activites },
    { name: 'position', label: 'Lieu du topo : clique sur la carte ou cherche un lieu, département ou région', type: 'lieu',
      value: t.position, paysField: 'pays', regionField: 'region', departementField: 'departement' },
    { name: 'pays', label: 'Pays (laisser la région vide pour un topo couvrant tout le pays)', value: t.pays, maxlength: 80 },
    { name: 'region', label: 'Région (saisie libre à l’étranger)', value: t.region, list: 'dlRegions', maxlength: 80 },
    { name: 'departement', label: 'Département (laisser vide si non applicable)', value: t.departement, list: 'dlDeps', maxlength: 80 },
    { name: 'description', label: 'Description du topo', type: 'textarea', value: t.description, maxlength: 1500 },
    { type: 'section', label: 'Mon exemplaire' },
    { name: 'edition', label: 'Édition', value: t.edition, maxlength: 80, autofocus: true },
    { name: 'datePublication', label: 'Année de publication', value: t.datePublication, maxlength: 10 },
    { name: 'notes', label: 'Notes sur mon exemplaire', type: 'textarea', value: t.notes, maxlength: 300 },
    { name: 'photos', label: 'Photos de mon exemplaire', type: 'photos', value: t.photos }
  ];
  formulaire('Modifier « ' + t.titre + ' »', champs,
    d => api('modifier', { id: t.id, ...d }),     'Topo modifié. La description, le pays, la région et le département sont partagés par tous les exemplaires de ce topo.', 'Enregistrer',
    'La description, le pays, la région, le département et le point sont partagés par tous les exemplaires de ce topo.');
}

function retirer(t) {
  if (confirm('Retirer « ' + t.titre + ' » de la liste ?')) agir(() => api('retirer', { id: t.id }), 'Topo retiré.');
}

function supprimer(t) {
  const partage = t.supprimeraTopoPartage
    ? ' Comme c’est le seul exemplaire rattaché, le topo partagé sera également supprimé.'
    : ' Le topo partagé sera conservé, car d’autres exemplaires y sont rattachés.';
  if (confirm('Supprimer définitivement ton exemplaire de « ' + t.titre + ' » ?' + partage)) {
    agir(() => api('supprimer', { id: t.id }), t.supprimeraTopoPartage
      ? 'Ton exemplaire et le topo partagé ont été supprimés.'
      : 'Ton exemplaire a été supprimé. Le topo partagé est conservé.');
  }
}

function rendre(t) {
  if (confirm('Marquer « ' + t.titre + ' » comme rendu ?')) agir(() => api('rendre', { id: t.id }), 'Topo rendu.');
}

function ouvrirGaleriePhotos(t) {
  const dlg = $('dlg');
  const galerie = el('div', { class: 'photos-galerie' }, ...t.photos.map((id, index) => {
    const figure = el('figure', {}, el('img', {
      alt: index === 0 ? 'Photo principale de ' + t.titre : 'Photo ' + (index + 1)
    }));
    chargerPhoto(id).then(url => { if (figure.isConnected) figure.querySelector('img').src = url; })
      .catch(() => { if (figure.isConnected) figure.append(el('figcaption', { textContent: 'Photo indisponible' })); });
    if (index === 0) figure.append(el('figcaption', { textContent: 'Photo principale' }));
    return figure;
  }));
  dlg.replaceChildren(el('h2', { textContent: 'Photos — ' + t.titre }), galerie,
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn', textContent: 'Fermer', onclick: () => dlg.close() })));
  dlg.showModal();
}

function ajouter() {
  let topoAutoRempli = false;
  const effacerTopoAutoRempli = form => {
    [...form.querySelectorAll('input[name="activites"]')].forEach(input => { input.checked = false; });
    form.elements.pays.value = '';
    form.elements.region.value = '';
    form.elements.departement.value = '';
    form.elements.description.value = '';
    if (form.selecteursLieu.position) form.selecteursLieu.position.definirPosition('');
    topoAutoRempli = false;
  };
  const champs = [
    { type: 'section', label: 'Informations générales du topo' },
    { name: 'titre', label: 'Titre du topo', required: true, list: 'dlTitres', maxlength: 150,
      autofocus: true,
      onChange: (form, champ) => {
        const titre = norm(champ.value.trim());
        const correspondances = topos.filter(t => norm(String(t.titre || '').trim()) === titre);
        const uniques = [...new Map(correspondances.map(t => [t.idTopo, t])).values()];
        if (!uniques.length) {
          if (topoAutoRempli) effacerTopoAutoRempli(form);
          return;
        }
        if (uniques.length > 1) {
          if (topoAutoRempli) effacerTopoAutoRempli(form);
          toast('Plusieurs topos portent ce titre. Choisis le pays, la région et le département manuellement.', true);
          return;
        }
        const topo = uniques[0];
        [...form.querySelectorAll('input[name="activites"]')].forEach(input => {
          input.checked = (topo.activites || []).includes(input.value);
        });
        form.elements.pays.value = topo.pays || '';
        form.elements.region.value = topo.region || '';
        form.elements.departement.value = departementAffiche(topo.departement);
        form.elements.description.value = topo.description || '';
        if (form.selecteursLieu.position) form.selecteursLieu.position.definirPosition(topo.position);
        topoAutoRempli = true;
      } },
    { name: 'activites', label: 'Activités du topo', type: 'multi-checkbox', options: ACTIVITES },
    { name: 'position', label: 'Lieu du topo : clique sur la carte ou cherche un lieu', type: 'lieu',
      paysField: 'pays', regionField: 'region', departementField: 'departement' },
    { name: 'pays', label: 'Pays (laisser la région vide pour un topo couvrant tout le pays)', maxlength: 80 },
    { name: 'region', label: 'Région (saisie libre à l’étranger)', list: 'dlRegions', maxlength: 80 },
    { name: 'departement', label: 'Département (laisser vide si non applicable)', list: 'dlDeps', maxlength: 80 },
    { name: 'description', label: 'Description du topo', type: 'textarea', maxlength: 1500 },
    { type: 'section', label: 'Mon exemplaire' },
    { name: 'edition', label: 'Édition et/ou Auteur', maxlength: 80 },
    { name: 'datePublication', label: 'Année de publication', maxlength: 10 },
    { name: 'notes', label: 'Notes sur mon exemplaire (état, pages manquantes…)', type: 'textarea', maxlength: 300 },
    { name: 'photos', label: 'Photos de mon exemplaire', type: 'photos' }
  ];
  if (admin) champs.push({ name: 'pourClub', label: 'Ce topo appartient au club', type: 'checkbox' });
  formulaire('Ajouter un topo', champs, d => api('ajouter', d), 'Topo ajouté.', 'Ajouter',
    'La description est partagée entre les exemplaires du topo. L’édition, l’année, les notes et les photos sont propres à ton exemplaire.');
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

async function configurerClub() {
  let parametres;
  try { parametres = (await api('parametres')).parametres; }
  catch (e) { return toast(e.message, true); }

  const email = el('input', { type: 'email', required: true, maxlength: 254, value: parametres.emailClub });
  const duree = el('input', { type: 'number', required: true, min: 1, max: 365, step: 1, value: parametres.dureeMax });
  const activites = el('textarea', { required: true, rows: 8, maxlength: 1600,
    textContent: (parametres.activites || ACTIVITES).join('\n'),
    'aria-describedby': 'aide-activites' });
  const enregistrer = el('button', { type: 'submit', class: 'btn', textContent: 'Enregistrer' });
  const dlg = $('dlg');
  const form = el('form', {},
    el('h2', { textContent: 'Paramètres du club' }),
    el('p', { class: 'doux', textContent: 'Ces paramètres règlent les emprunts, les notifications du club et les activités proposées pour les topos.' }),
    el('label', {}, 'Adresse e-mail du club', email),
    el('label', {}, 'Durée maximale d’emprunt (jours)', duree),
    el('label', {}, 'Activités proposées pour les topos', activites),
    el('p', { id: 'aide-activites', class: 'doux', textContent: 'Une activité par ligne. Les activités déjà utilisées par un topo ne peuvent pas être supprimées.' }),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn sec', textContent: 'Annuler', onclick: () => dlg.close() }),
      enregistrer));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.reportValidity() || enregistrer.disabled) return;
    enregistrer.disabled = true;
    enregistrer.textContent = 'Enregistrement…';
    try {
      const listeActivites = activites.value.split(/\r?\n/).map(activite => activite.trim()).filter(Boolean);
      const resultat = await api('modifierParametres', {
        emailClub: email.value.trim(),
        dureeMax: Number(duree.value),
        activites: listeActivites
      });
      config = resultat.config;
      ACTIVITES = config.activites || ACTIVITES;
      dlg.close();
      toast('Paramètres enregistrés.');
    } catch (err) {
      if (err.message !== 'SESSION_EXPIREE') toast(err.message || 'Enregistrement impossible.', true);
    } finally {
      if (dlg.open) {
        enregistrer.disabled = false;
        enregistrer.textContent = 'Enregistrer';
      }
    }
  });
  dlg.replaceChildren(form);
  dlg.showModal();
}

// ---------- Liste : Région > Département > Topo > Exemplaires ----------
function exemplaire(t) {
  const b = (txt, f, cls = '') => el('button', { class: 'btn petit ' + cls, textContent: txt, onclick: e => { e.stopPropagation(); f(); } });
  const classe = t.empruntParMoi || t.maPosition ? 'moi' : (t.disponible ? 'libre' : 'pris');
  const infos = [t.edition, t.datePublication && 'publié en ' + fr(t.datePublication)].filter(Boolean).join(', ');
  const etat = t.disponible ? 'Disponible'
    : (t.empruntParMoi ? 'Emprunté par toi' : 'Emprunté par ' + t.emprunteur) + (t.retourPrevu ? ', retour prévu le ' + fr(t.retourPrevu) : '');
  const file = t.maPosition ? 'Tu es n°' + t.maPosition + ' dans la file d’attente.'
    : (t.nbReservations ? t.nbReservations + ' personne(s) en attente.' : '');
  return el('div', { class: 'ex ' + classe },
    el('div', { class: 'photo-principale-liste' },
      t.photos && t.photos[0]
        ? [el('img', { 'data-photo-id': t.photos[0], alt: 'Photo principale de ' + t.titre, loading: 'lazy',
            onclick: e => { e.stopPropagation(); ouvrirGaleriePhotos(t); } }),
          el('span', { class: 'photo-etat', textContent: 'Chargement de la photo…' })]
        : el('img', { src: 'img/logo-bleu.svg', class: 'photo-defaut', alt: 'Logo Musqueton Club' })),
    el('p', { class: 'meta', textContent: 'Propriétaire : ' + t.proprietaire }),
    infos && el('p', { class: 'meta', textContent: 'Édition : ' + infos }),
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
      t.peutRetirer && b('Retirer', () => retirer(t), 'sec danger'),
      t.peutSupprimer && b('Supprimer', () => supprimer(t), 'sec danger')));
}

function bloc(exs) {
  const t = exs[0];
  return el('article', { class: 'topo' + (sel === t.idTopo ? ' choisi' : ''), 'data-topo': t.idTopo, onclick: () => centrer(t) },
    el('h4', { textContent: t.titre }),
    t.activites && t.activites.length && el('p', { class: 'meta activites-topo', textContent: 'Activités : ' + t.activites.join(', ') }),
    t.description && el('div', { class: 'description' },
      el('p', { class: 'description-texte', textContent: t.description }),
      el('button', { type: 'button', class: 'lien description-toggle', textContent: 'Voir plus', hidden: true,
        onclick: e => {
          e.stopPropagation();
          const texte = e.currentTarget.previousElementSibling;
          const ouvert = texte.classList.toggle('developpe');
          e.currentTarget.textContent = ouvert ? 'Voir moins' : 'Voir plus';
        } })),
    exs.map(exemplaire));
}

function filtres() {
  const q = norm($('q').value);
  return topos
    .filter(t => norm([t.titre, t.description, t.activites && t.activites.join(' '), t.pays, t.region, departementAffiche(t.departement), t.proprietaire].join(' ')).includes(q))
    .filter(t => !$('fDispo').checked || t.disponible)
    .filter(t => !$('fMes').checked || t.estProprietaire || t.empruntParMoi || t.maPosition);
}

function afficherListe() {
  const liste = filtres();
  if (!liste.length) {
    if (observateurPhotos) observateurPhotos.disconnect();
    $('liste').replaceChildren(el('p', { class: 'doux', textContent: topos.length
      ? 'Aucun topo ne correspond à ta recherche.'
      : 'Aucun topo pour l’instant. Ajoute le premier avec « Ajouter un topo ».' }));
    return;
  }
  const P = Object.create(null);
  liste.forEach(t => {
    const pays = P[t.pays || ''] = P[t.pays || ''] || Object.create(null);
    const reg = pays[t.region || ''] = pays[t.region || ''] || Object.create(null);
    const dep = reg[t.departement || ''] = reg[t.departement || ''] || Object.create(null);
    (dep[t.idTopo] = dep[t.idTopo] || []).push(t);
  });
  const sectionsRegion = (pays, regions) => Object.keys(regions)
    .sort((a, b) => a === '' ? -1 : b === '' ? 1 : tri(a, b))
    .map(region => {
      const titreRegion = region || (pays ? 'Pays entier' : 'Sans région');
      const deps = Object.keys(regions[region]).sort((a, b) => a === '' ? -1 : b === '' ? 1 : tri(a, b));
      if (pays && !region) {
        return el('section', {}, el('h3', { textContent: titreRegion }),
          ...deps.flatMap(dep => [
            dep && el('h4', { textContent: departementAffiche(dep) }),
            ...Object.values(regions[region][dep]).sort((a, b) => tri(a[0].titre, b[0].titre)).map(bloc)
          ]));
      }
      const contenus = deps.map(dep => {
        const titreDep = dep ? departementAffiche(dep)
          : 'Région entière';
        const titreNiveau = pays ? 'h4' : 'h3';
        return el('div', {}, el(titreNiveau, { textContent: titreDep }),
          Object.values(regions[region][dep]).sort((a, b) => tri(a[0].titre, b[0].titre)).map(bloc));
      });
      return pays
        ? el('section', {}, el('h3', { textContent: titreRegion }), contenus)
        : el('section', {}, el('h2', { textContent: titreRegion }), contenus);
    });
  const groupes = Object.keys(P).sort((a, b) => a === '' ? -1 : b === '' ? 1 : tri(a, b))
    .flatMap(pays => pays
      ? [el('section', {}, el('h2', { textContent: pays }), sectionsRegion(pays, P[pays]))]
      : sectionsRegion('', P[pays]));
  $('liste').replaceChildren(...groupes);
  $('liste').querySelectorAll('.description').forEach(description => {
    const texte = description.querySelector('.description-texte');
    if (texte.scrollHeight > texte.clientHeight + 1) {
      description.querySelector('.description-toggle').hidden = false;
    }
  });
  if (observateurPhotos) observateurPhotos.disconnect();
  const chargerImage = img => chargerPhoto(img.dataset.photoId).then(url => {
    if (!img.isConnected) return;
    img.src = url;
    img.nextElementSibling.remove();
  }).catch(() => {
    if (img.isConnected) img.nextElementSibling.textContent = 'Photo indisponible';
  });
  if (!window.IntersectionObserver) {
    $('liste').querySelectorAll('[data-photo-id]').forEach(chargerImage);
    return;
  }
  observateurPhotos = new IntersectionObserver(entrees => entrees.forEach(entree => {
    if (!entree.isIntersecting) return;
    const img = entree.target;
    observateurPhotos.unobserve(img);
    chargerImage(img);
  }), { root: $('colListe'), rootMargin: '150px' });
  $('liste').querySelectorAll('[data-photo-id]').forEach(img => observateurPhotos.observe(img));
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
    const v = vus[t.idTopo] = vus[t.idTopo] || { t, libre: false, emprunteParMoi: false };
    if (t.disponible) v.libre = true;
    if (t.empruntParMoi) v.emprunteParMoi = true;
  });
  const points = Object.values(vus).map(({ t, libre, emprunteParMoi }) => {
    const choisi = sel === t.idTopo;
    const couleur = emprunteParMoi ? '#124492' : libre ? '#1f7a4d' : '#b3261e';
    L.circleMarker([t.lat, t.lng], { radius: choisi ? 12 : 8, weight: choisi ? 4 : 2, color: choisi ? '#124492' : '#fff',
      fillColor: couleur, fillOpacity: 1 })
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
  [['dlTitres', 'titre']].forEach(([id, champ]) =>
    $(id).replaceChildren(...uniques(champ).map(v => el('option', { value: v }))));
  $('dlRegions').replaceChildren(...REGIONS.slice().sort(tri).map(region => el('option', { value: region })));
  $('dlDeps').replaceChildren(...DEPARTEMENTS.slice().sort((a, b) => tri(a[1], b[1]))
    .map(([code, nom]) => el('option', { value: nom, label: `${nom} (${code})` })));
}

async function charger() {
  topos = (await api('topos')).topos;
  remplirListes();
  afficher(true);
}

// ---------- Connexion ----------
async function entrer(r) {
  config = r.config || config;
  ACTIVITES = config.activites || ACTIVITES;
  admin = !!r.admin;
  $('who').textContent = 'Bonjour ' + r.prenom;
  $('btnParametres').hidden = !admin;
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
$('btnParametres').addEventListener('click', configurerClub);
$('btnAdmins').addEventListener('click', gererAdmins);
$('vueListe').addEventListener('click', () => montrer('liste'));
$('vueCarte').addEventListener('click', () => montrer('carte'));
['q', 'fDispo', 'fMes'].forEach(id => $(id).addEventListener('input', () => afficher(true)));

if (token) { $('login').hidden = true; api('session').then(entrer).catch(() => { $('login').hidden = false; }); }
