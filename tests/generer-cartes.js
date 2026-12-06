/* Écrit app/cartes-donnees.js : les fonds de carte des questions de géographie.

       node tests/generer-cartes.js --sources DOSSIER --mapshaper CHEMIN

   Ce script n'est PAS un contrôle de routine. Il ne tourne que pour refaire les
   cartes, et il lui faut deux choses que le dépôt ne contient pas :

   - les données d'origine, à télécharger dans DOSSIER (adresses et empreintes
     SHA-256 dans data/cartes/SOURCES.md — le script vérifie les empreintes et
     refuse de travailler sur un fichier qui ne correspond pas) ;
   - mapshaper, l'outil qui projette et simplifie les contours sans ouvrir de
     trous entre deux régions voisines :
         npm install --prefix /un/dossier/a/part mapshaper@0.6.121
         --mapshaper /un/dossier/a/part/node_modules/mapshaper

   L'application, elle, reste sans dépendance : elle ne lit que le fichier
   produit, qui est du JavaScript ordinaire.

   Pourquoi des tracés générés plutôt que dessinés à la main : une carte
   approximative enseigne une géographie fausse. Les contours viennent des
   données officielles (IGN pour les régions) ou de Natural Earth, qui est dans
   le domaine public. Ce script ne fait que projeter, découper et simplifier.

   Trois cartes, chacune dans sa propre projection :
     france  Lambert-93 (EPSG:2154), la projection officielle de la France
     europe  Lambert azimutale équivalente (EPSG:3035), celle de l'Union
     monde   Robinson, qui ne grossit pas trop les régions polaires */
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var racine = path.join(__dirname, '..');

function argument(nom) {
  var i = process.argv.indexOf(nom);
  return i > -1 ? process.argv[i + 1] : null;
}

var SOURCES = argument('--sources');
var MAPSHAPER = argument('--mapshaper');
if (!SOURCES || !MAPSHAPER) {
  console.log('Usage : node tests/generer-cartes.js --sources DOSSIER --mapshaper CHEMIN');
  console.log('Voir l\'en-tête de ce fichier et data/cartes/SOURCES.md.');
  process.exit(2);
}
var ms = require(path.resolve(MAPSHAPER));

/* ------------------------------------------------------------ les sources */

// Les empreintes figurent aussi dans data/cartes/SOURCES.md. Un fichier
// téléchargé plus tard peut avoir changé chez son éditeur : on le refuse plutôt
// que de produire en silence des cartes différentes de celles qui ont été
// relues.
var FICHIERS = {
  regions: 'fr-regions.geojson',
  pays10: 'ne_10m_admin_0_countries.geojson',
  pays50: 'ne_50m_admin_0_countries.geojson',
  pays110: 'ne_110m_admin_0_countries.geojson',
  reliefs: 'ne_10m_geography_regions_polys.geojson',
  mers10: 'ne_10m_geography_marine_polys.geojson',
  mers50: 'ne_50m_geography_marine_polys.geojson',
  fleuves: 'ne_10m_rivers_lake_centerlines.geojson',
  villes: 'ne_10m_populated_places_simple.geojson'
};

var EMPREINTES = JSON.parse(fs.readFileSync(path.join(racine, 'data/cartes/empreintes.json'), 'utf8'));

function lire(cle) {
  var nom = FICHIERS[cle];
  var brut = fs.readFileSync(path.join(SOURCES, nom));
  var h = crypto.createHash('sha256').update(brut).digest('hex');
  if (EMPREINTES[nom] !== h) {
    console.log('ÉCHEC : ' + nom + ' ne correspond pas à son empreinte (' + h + ').');
    console.log('        Attendu : ' + EMPREINTES[nom]);
    process.exit(1);
  }
  return brut.toString('utf8');
}

/* --------------------------------------------- ce que les cartes montrent */

var REF = JSON.parse(fs.readFileSync(path.join(racine, 'data/referentiel/histoire-geo-cm2.json'), 'utf8'));
var R = REF.reperes_geographiques;

/* Ce que les questions disent de chaque repère, recopié du référentiel dans le
   fichier produit : la page ne peut pas lire le JSON (pas de fetch() depuis le
   disque). tests/banques.js vérifie que la copie n'a pas dérivé. */
var CHAMPS_TEXTE = ['id', 'categorie', 'nom', 'le', 'situation', 'se_jette', 'chef_lieu', 'region', 'ue'];

function reperesPourLaPage() {
  return R.map(function (r) {
    var o = {};
    CHAMPS_TEXTE.forEach(function (c) { if (r[c] !== undefined) o[c] = r[c]; });
    return o;
  });
}

function sujetsPourLaPage() {
  var theme = REF.geographie.themes.filter(function (t) { return t.id === 'hg.geo.reperes'; })[0];
  return theme.sujets_etude.map(function (s) {
    return { id: s.id, nom: s.nom, categorie: s.categorie };
  });
}

function parCategorie(cat) {
  return R.filter(function (r) { return r.categorie === cat; });
}

/* ------------------------------------------------------------ mapshaper */

function mapshaper(commandes, entrees) {
  return ms.applyCommands(commandes, entrees).then(function (sortie) {
    var nom = Object.keys(sortie)[0];
    return JSON.parse(sortie[nom]);
  });
}

/** Projette, découpe et simplifie une couche, et la rend en GeoJSON projeté. */
function couche(texte, opts) {
  var c = '-i entree.json';
  if (opts.filtre) c += ' -filter "' + opts.filtre + '"';
  if (opts.champs) c += ' -each "' + opts.champs + '"';
  if (opts.clip) c += ' -clip bbox=' + opts.clip.join(',');
  if (opts.dissoudre) c += ' -dissolve ' + opts.dissoudre;
  c += ' -proj ' + opts.proj;
  if (opts.intervalle) c += ' -simplify interval=' + opts.intervalle + ' keep-shapes';
  if (opts.retenir) c += ' -filter-fields ' + opts.retenir;
  c += ' -o format=geojson sortie.json';
  return mapshaper(c, { 'entree.json': texte });
}

/* ------------------------------------------------------ géométrie plane */

/** Le cadre d'une carte : l'étendue projetée d'une couche, plus une marge.
    Tout ce qui sort du cadre est coupé par le viewBox du SVG. */
function cadre(couches, marge, largeur, margeHaut) {
  var b = [Infinity, Infinity, -Infinity, -Infinity];
  [].concat(couches).forEach(function (g) {
    g.features.forEach(function (f) { parcourir(f.geometry, function (x, y) {
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }); });
  });
  var mx = (b[2] - b[0]) * marge, my = (b[3] - b[1]) * marge;
  var mh = (b[3] - b[1]) * (margeHaut === undefined ? marge : margeHaut);
  b = [b[0] - mx, b[1] - my, b[2] + mx, b[3] + mh];
  var echelle = largeur / (b[2] - b[0]);
  return { b: b, echelle: echelle, largeur: largeur,
           hauteur: Math.round((b[3] - b[1]) * echelle) };
}

function parcourir(g, f) {
  if (!g) return;
  (function w(c) {
    if (typeof c[0] === 'number') f(c[0], c[1]);
    else c.forEach(w);
  })(g.coordinates);
}

function ecran(k, x, y) {
  return [Math.round((x - k.b[0]) * k.echelle), Math.round((k.b[3] - y) * k.echelle)];
}

function anneau(k, pts, fermer) {
  var s = '', prec = null, n = 0;
  pts.forEach(function (p) {
    var e = ecran(k, p[0], p[1]);
    var t = e[0] + ' ' + e[1];
    if (t === prec) return;            // deux sommets confondus après arrondi
    s += (n === 0 ? 'M' : (n === 1 ? 'L' : ' ')) + t;
    prec = t; n++;
  });
  return n < 2 ? '' : s + (fermer ? 'Z' : '');
}

/** Un tracé SVG (attribut d) pour une géométrie GeoJSON projetée. */
function trace(k, g) {
  if (!g) return '';
  var t = g.type, c = g.coordinates;
  if (t === 'Polygon') return c.map(function (r) { return anneau(k, r, true); }).join('');
  if (t === 'MultiPolygon') return c.map(function (p) {
    return p.map(function (r) { return anneau(k, r, true); }).join('');
  }).join('');
  if (t === 'LineString') return anneau(k, c, false);
  if (t === 'MultiLineString') return c.map(function (l) { return anneau(k, l, false); }).join('');
  if (t === 'Point') return ecran(k, c[0], c[1]);
  throw new Error('géométrie non prise en charge : ' + t);
}

/** Rassemble plusieurs entités sous un seul tracé. */
function tracer(k, features) {
  return features.map(function (f) { return trace(k, f.geometry); }).join('');
}

function distance2(a, b) { var dx = a[0] - b[0], dy = a[1] - b[1]; return dx * dx + dy * dy; }

/* --------------------------------------------------- carte de la France */

var LAMBERT93 = 'EPSG:2154';
var VUE_FRANCE = [-7.5, 40.5, 11.5, 52.5];      // de quoi couvrir les voisins

function carteFrance() {
  var regions = parCategorie('region');
  var massifs = parCategorie('massif');
  var fleuves = parCategorie('fleuve');
  var villes = parCategorie('ville');
  var mers = parCategorie('mer');
  var voisins = parCategorie('voisin');

  var nomsMassifs = massifs.map(function (m) { return m.source_nom; });
  var nomsFleuves = [].concat.apply([], fleuves.map(function (f) { return f.source_noms; }));
  var nomsMers = [].concat.apply([], mers.map(function (m) { return m.source_noms; }));

  function liste(noms) { return JSON.stringify(noms).replace(/"/g, '\''); }

  return Promise.all([
    couche(lire('regions'), { proj: LAMBERT93, intervalle: 900, retenir: 'code' }),
    couche(lire('pays10'), { proj: LAMBERT93, clip: VUE_FRANCE, intervalle: 900,
                             filtre: 'ADM0_A3 !== \'FRA\'', champs: 'iso=ADM0_A3', retenir: 'iso' }),
    // Natural Earth écrit ce champ en majuscules dans cette couche-ci seulement.
    couche(lire('reliefs'), { proj: LAMBERT93, clip: VUE_FRANCE, intervalle: 900,
                              filtre: liste(nomsMassifs) + '.indexOf(NAME) > -1',
                              champs: 'name=NAME', retenir: 'name' }),
    couche(lire('fleuves'), { proj: LAMBERT93, clip: VUE_FRANCE, intervalle: 600,
                              filtre: liste(nomsFleuves) + '.indexOf(name) > -1', retenir: 'name' }),
    couche(lire('mers10'), { proj: LAMBERT93, clip: VUE_FRANCE, intervalle: 1500,
                             filtre: liste(nomsMers) + '.indexOf(name) > -1', retenir: 'name' }),
    couche(lire('villes'), { proj: LAMBERT93,
                             filtre: 'adm0name === \'France\'', retenir: 'name' })
  ]).then(function (c) {
    var gRegions = c[0], gPays = c[1], gReliefs = c[2], gFleuves = c[3], gMers = c[4], gVilles = c[5];

    // Plus de marge en haut : la mer du Nord ne borde la France que sur
    // quelques dizaines de kilomètres, au-dessus de Dunkerque.
    var k = cadre(gRegions, 0.04, 1000, 0.1);
    var out = { largeur: k.largeur, hauteur: k.hauteur };

    out.voisins = {};
    voisins.forEach(function (v) {
      var f = gPays.features.filter(function (x) { return x.properties.iso === v.source_iso; });
      if (!f.length) throw new Error('voisin introuvable : ' + v.id);
      out.voisins[v.id] = tracer(k, f);
    });
    var isosVoisins = voisins.map(function (v) { return v.source_iso; });
    out.terre = tracer(k, gPays.features.filter(function (x) {
      return isosVoisins.indexOf(x.properties.iso) === -1;
    }));

    out.regions = {};
    regions.forEach(function (r) {
      var f = gRegions.features.filter(function (x) { return x.properties.code === r.source_code; });
      if (f.length !== 1) throw new Error('région introuvable : ' + r.id);
      out.regions[r.id] = tracer(k, f);
    });

    out.massifs = {};
    massifs.forEach(function (m) {
      var f = gReliefs.features.filter(function (x) { return x.properties.name === m.source_nom; });
      if (!f.length) throw new Error('massif introuvable : ' + m.id);
      out.massifs[m.id] = tracer(k, f);
    });

    out.mers = {};
    mers.forEach(function (m) {
      var f = gMers.features.filter(function (x) { return m.source_noms.indexOf(x.properties.name) > -1; });
      if (f.length !== m.source_noms.length) throw new Error('mer incomplète : ' + m.id);
      out.mers[m.id] = tracer(k, f);
    });

    // Natural Earth arrête certains fleuves à l'entrée de leur estuaire, là où
    // le trait de côte de l'IGN, plus précis, continue un peu plus loin. Le
    // dernier tronçon est prolongé jusqu'à l'embouchure indiquée au référentiel,
    // et seulement s'il en est proche : un écart de plus de 60 km trahirait une
    // erreur de données, et le script s'arrête au lieu de tracer n'importe quoi.
    out.fleuves = {};
    fleuves.forEach(function (fl) {
      var f = gFleuves.features.filter(function (x) { return fl.source_noms.indexOf(x.properties.name) > -1; });
      if (!f.length) throw new Error('fleuve introuvable : ' + fl.id);
      var d = tracer(k, f);
      if (fl.embouchure) {
        var cible = projeterPoint(fl.embouchure);
        d += prolonger(k, f, cible, fl.id);
      }
      out.fleuves[fl.id] = d;
    });

    out.villes = {};
    villes.forEach(function (v) {
      var f = gVilles.features.filter(function (x) { return x.properties.name === v.source_nom; });
      if (f.length !== 1) throw new Error('ville introuvable ou en double : ' + v.id);
      out.villes[v.id] = trace(k, f[0].geometry);
    });

    return out;
  });

  function projeterPoint(lonlat) {
    return EMBOUCHURES[lonlat.join(',')];
  }
}

/* Les embouchures sont projetées à part, avant la carte : mapshaper projette des
   couches, pas des points isolés. */
var EMBOUCHURES = {};

function projeterEmbouchures() {
  var points = R.filter(function (r) { return r.embouchure; }).map(function (r) {
    return { type: 'Feature', properties: { cle: r.embouchure.join(',') },
             geometry: { type: 'Point', coordinates: r.embouchure } };
  });
  return couche(JSON.stringify({ type: 'FeatureCollection', features: points }),
                { proj: LAMBERT93 }).then(function (g) {
    g.features.forEach(function (f) { EMBOUCHURES[f.properties.cle] = f.geometry.coordinates; });
  });
}

/** Le segment qui relie le bout de fleuve le plus proche de l'embouchure à
    celle-ci, en coordonnées d'écran. */
function prolonger(k, features, cible, id) {
  var bouts = [];
  features.forEach(function (f) {
    var g = f.geometry;
    var lignes = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
    lignes.forEach(function (l) { bouts.push(l[0], l[l.length - 1]); });
  });
  var meilleur = null;
  bouts.forEach(function (p) {
    if (!meilleur || distance2(p, cible) < distance2(meilleur, cible)) meilleur = p;
  });
  var km = Math.sqrt(distance2(meilleur, cible)) / 1000;
  if (km > 60) throw new Error(id + ' : embouchure à ' + Math.round(km) + ' km du tracé');
  if (km < 1) return '';
  var a = ecran(k, meilleur[0], meilleur[1]), b = ecran(k, cible[0], cible[1]);
  return 'M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1];
}

/* --------------------------------------------------- carte de l'Europe */

var LAEA = 'EPSG:3035';
var VUE_EUROPE = [-26, 33, 46, 72];

function carteEurope() {
  var pays = parCategorie('pays_europe');
  return couche(lire('pays50'), { proj: LAEA, clip: VUE_EUROPE, intervalle: 4000,
                                  champs: 'iso=ADM0_A3', retenir: 'iso' })
    .then(function (g) {
      // Le cadre suit l'Europe des pays interrogés, Islande et Chypre comprises,
      // pas toute la couche découpée : sinon la Russie et l'Afrique du Nord
      // l'élargiraient.
      var isos = pays.map(function (p) { return p.source_iso; });
      var dedans = { type: 'FeatureCollection', features: g.features.filter(function (f) {
        return isos.concat(['ISL', 'CYP', 'NOR']).indexOf(f.properties.iso) > -1;
      }) };
      var k = cadre(dedans, 0.03, 1000);
      var out = { largeur: k.largeur, hauteur: k.hauteur, pays: {} };
      pays.forEach(function (p) {
        var f = g.features.filter(function (x) { return x.properties.iso === p.source_iso; });
        if (!f.length) throw new Error('pays introuvable : ' + p.id);
        out.pays[p.id] = tracer(k, f);
      });
      out.terre = tracer(k, g.features.filter(function (x) { return isos.indexOf(x.properties.iso) === -1; }));
      return out;
    });
}

/* ------------------------------------------------------ carte du monde */

var ROBINSON = '+proj=robin';

/* Natural Earth range la Russie entière en Europe et la Guyane avec la France,
   donc en Europe aussi. Les continents sont donc refaits ici, polygone par
   polygone : la Russie est coupée à l'Oural (60° est, la limite d'usage), et
   chaque morceau de pays est rangé d'après sa position. */
function continentDe(props, lon, lat) {
  var c = props.CONTINENT;
  if (props.ADM0_A3 === 'RUS') return (lon >= 60 || lon < -150) ? 'Asia' : 'Europe';
  if (props.ADM0_A3 === 'FRA' || props.ADM0_A3 === 'NLD') {
    if (lon < -30) return lat > 0 && lon > -70 ? 'North America' : 'South America';
    if (lat < 0 && lon > 30) return 'Africa';             // Mayotte, La Réunion
    if (lon > 150 || lon < -150) return 'Oceania';
  }
  return c;
}

function carteMonde() {
  var continents = parCategorie('continent');
  var oceans = parCategorie('ocean');
  var nomsOceans = [].concat.apply([], oceans.map(function (o) { return o.source_noms; }));

  // On éclate les pays en polygones simples pour pouvoir ranger chacun.
  var brut = JSON.parse(lire('pays110'));
  var morceaux = [];
  brut.features.forEach(function (f) {
    var g = f.geometry;
    var polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    polys.forEach(function (p) {
      var anneauExt = p[0];
      if (f.properties.ADM0_A3 === 'RUS') {
        morceaux.push.apply(morceaux, couperRussie(p));
        return;
      }
      var cx = 0, cy = 0;
      anneauExt.forEach(function (q) { cx += q[0]; cy += q[1]; });
      cx /= anneauExt.length; cy /= anneauExt.length;
      morceaux.push({ type: 'Feature', properties: { continent: continentDe(f.properties, cx, cy) },
                      geometry: { type: 'Polygon', coordinates: p } });
    });
  });
  morceaux = morceaux.filter(function (m) { return m.properties.continent !== 'Seven seas (open ocean)'; });

  return Promise.all([
    couche(JSON.stringify({ type: 'FeatureCollection', features: morceaux }),
           { proj: ROBINSON, dissoudre: 'continent', intervalle: 25000 }),
    couche(lire('mers50'), { proj: ROBINSON, intervalle: 25000,
                             filtre: JSON.stringify(nomsOceans).replace(/"/g, '\'') + '.indexOf(name) > -1',
                             retenir: 'name' })
  ]).then(function (c) {
    var gCont = c[0], gOceans = c[1];
    // Le cadre prend les continents aussi : l'Antarctique descend plus bas que
    // la dernière mer, et serait coupé.
    var k = cadre([gCont, gOceans], 0.01, 1000);
    var out = { largeur: k.largeur, hauteur: k.hauteur, continents: {}, oceans: {} };
    continents.forEach(function (ct) {
      // L'Amérique réunit deux continents de Natural Earth : Nord et Sud.
      var f = gCont.features.filter(function (x) { return ct.source_noms.indexOf(x.properties.continent) > -1; });
      if (f.length !== ct.source_noms.length) throw new Error('continent introuvable : ' + ct.id);
      out.continents[ct.id] = tracer(k, f);
    });
    oceans.forEach(function (o) {
      var f = gOceans.features.filter(function (x) { return o.source_noms.indexOf(x.properties.name) > -1; });
      // Un nom peut désigner plusieurs polygones (la Grande Barrière en a deux) :
      // on exige seulement que chaque nom soit trouvé.
      o.source_noms.forEach(function (n) {
        if (!f.some(function (x) { return x.properties.name === n; })) {
          throw new Error('océan incomplet : ' + o.id + ' — « ' + n + ' » introuvable');
        }
      });
      out.oceans[o.id] = tracer(k, f);
    });
    return out;
  });
}

/** Coupe un polygone russe à 60° est par un découpage simple : on garde les
    sommets de chaque côté, en insérant les points d'intersection. Suffisant ici
    — le contour est déjà grossier au 1:110 000 000 — et sans dépendance. */
function couperRussie(poly) {
  function couper(anneau, garder) {
    var out = [];
    for (var i = 0; i < anneau.length - 1; i++) {
      var a = anneau[i], b = anneau[i + 1];
      var ga = garder(a[0]), gb = garder(b[0]);
      if (ga) out.push(a);
      if (ga !== gb && a[0] !== b[0]) {
        var t = (60 - a[0]) / (b[0] - a[0]);
        out.push([60, a[1] + t * (b[1] - a[1])]);
      }
    }
    if (out.length < 3) return null;
    out.push(out[0]);
    return out;
  }
  var res = [];
  [['Europe', function (x) { return x < 60 && x > -150; }],
   ['Asia', function (x) { return x >= 60 || x <= -150; }]].forEach(function (cote) {
    var ext = couper(poly[0], cote[1]);
    if (ext) res.push({ type: 'Feature', properties: { continent: cote[0] },
                        geometry: { type: 'Polygon', coordinates: [ext] } });
  });
  return res;
}

/* ------------------------------------------------------------ écriture */

function ecrire(cartes) {
  var entete =
    '/* Fonds de carte des questions de géographie.\n\n' +
    '   FICHIER GÉNÉRÉ — ne pas modifier à la main.\n' +
    '       node tests/generer-cartes.js --sources DOSSIER --mapshaper CHEMIN\n' +
    '   Les repères viennent de data/referentiel/histoire-geo-cm2.json et les\n' +
    '   tracés des données listées dans data/cartes/SOURCES.md : IGN Admin Express\n' +
    '   (Licence Ouverte 2.0) pour les régions, Natural Earth (domaine public) pour\n' +
    '   le reste. Chaque tracé est un attribut « d » de SVG, en coordonnées du\n' +
    '   cadre { largeur, hauteur } de sa carte ; une ville est un point [x, y].\n' +
    '   « reperes » et « sujets » recopient le référentiel : la page ne peut pas\n' +
    '   le lire elle-même. */\n';
  var corps = '(function (CM2) {\n  \'use strict\';\n\n  CM2.cartesDonnees = ' +
    JSON.stringify(cartes) + ';\n})(window.CM2 = window.CM2 || {});\n';
  var fichier = path.join(racine, 'app/cartes-donnees.js');
  fs.writeFileSync(fichier, entete + corps);
  console.log('app/cartes-donnees.js écrit (' + Math.round((entete + corps).length / 1024) + ' Ko).');
}

projeterEmbouchures()
  .then(function () { return Promise.all([carteFrance(), carteEurope(), carteMonde()]); })
  .then(function (c) {
    ecrire({ reperes: reperesPourLaPage(), sujets: sujetsPourLaPage(),
             france: c[0], europe: c[1], monde: c[2] });
  })
  .catch(function (e) { console.log('ÉCHEC : ' + e.message); process.exit(1); });
