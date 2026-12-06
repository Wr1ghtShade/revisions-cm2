/* Les cartes des questions de géographie.

   Chaque fonction renvoie un fragment SVG, sous forme de chaîne, comme celles
   de app/figures.js — et pour la même raison, c'est sans danger : le fragment
   est fabriqué ici à partir des tracés de app/cartes-donnees.js, fichier
   généré par le projet. Aucune saisie de l'élève, aucune donnée lue dans un
   cahier n'entre dans une carte.

   Une carte montre un seul repère en couleur, celui qu'on demande de nommer.
   Les autres repères de la même sorte restent visibles, dans une couleur
   neutre : reconnaître la Loire, c'est aussi la distinguer de la Seine.
   Aucun nom n'est écrit sur la carte, et la description lue par un lecteur
   d'écran ne dit pas non plus lequel est en couleur — elle donnerait la
   réponse. */
(function (CM2) {
  'use strict';

  var MER = '#d6e8f3';
  var TERRE = '#ebe6dc';
  var TERRE_BORD = '#c3bba9';
  var PAYS = '#fffdf7';
  var PAYS_BORD = '#9fb2c2';
  var CONTOUR = '#4a5a68';
  var FLEUVE = '#4f86c6';
  var RELIEF = '#c9a77c';
  var ACCENT = '#cf4436';

  var Ca = {};

  function D() { return CM2.cartesDonnees; }

  function svg(carte, contenu, etiquette) {
    return '<svg viewBox="0 0 ' + carte.largeur + ' ' + carte.hauteur + '" ' +
      'xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + etiquette + '" ' +
      'class="carte" style="width:100%;max-width:560px;height:auto">' +
      '<rect width="' + carte.largeur + '" height="' + carte.hauteur + '" fill="' + MER + '"/>' +
      contenu + '</svg>';
  }

  function surface(d, remplissage, bord, epaisseur, opacite) {
    if (!d) return '';
    return '<path d="' + d + '" fill="' + remplissage + '" fill-rule="evenodd"' +
      (opacite ? ' fill-opacity="' + opacite + '"' : '') +
      ' stroke="' + (bord || 'none') + '" stroke-width="' + (epaisseur || 0) + '"' +
      ' stroke-linejoin="round"/>';
  }

  function trait(d, couleur, epaisseur) {
    return '<path d="' + d + '" fill="none" stroke="' + couleur + '" stroke-width="' + epaisseur +
      '" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  function valeurs(o) { return Object.keys(o).map(function (k) { return o[k]; }); }

  /* Les sortes de repères, avec le nom de leur couche dans les données. Une
     clef inconnue fait échouer le dessin : une carte sans repère coloré serait
     une question sans réponse. */
  var COUCHES = {
    massif: 'massifs', fleuve: 'fleuves', region: 'regions', ville: 'villes',
    mer: 'mers', voisin: 'voisins', pays_europe: 'pays', continent: 'continents', ocean: 'oceans'
  };

  /** Le tracé d'un repère. Les données sont rangées par identifiant complet du
      référentiel (« hg.geo.fleuve.loire »). */
  function exiger(couche, id) {
    if (!couche || !couche[id]) throw new Error('cartes : repère sans tracé « ' + id + ' »');
    return couche[id];
  }

  /* ------------------------------------------------------- la France */

  Ca.france = function (categorie, id) {
    var c = D().france;
    var p = [];
    var cible = categorie === 'mer' ? exiger(c.mers, id) : null;

    // Une mer en couleur passe sous les terres : seule sa partie en eau se voit.
    if (cible) p.push(surface(cible, ACCENT, null, 0, 0.55));

    p.push(surface(c.terre, TERRE, TERRE_BORD, 1.2));
    Object.keys(c.voisins).forEach(function (k) {
      var choisi = categorie === 'voisin' && k === id;
      p.push(surface(c.voisins[k], choisi ? ACCENT : TERRE, TERRE_BORD, 1.2, choisi ? 0.85 : null));
    });
    if (categorie === 'voisin') exiger(c.voisins, id);

    Object.keys(c.regions).forEach(function (k) {
      var choisi = categorie === 'region' && k === id;
      p.push(surface(c.regions[k], choisi ? ACCENT : PAYS, PAYS_BORD, 1.4, choisi ? 0.85 : null));
    });
    if (categorie === 'region') exiger(c.regions, id);
    // Le contour du pays, par-dessus les régions : la France se détache.
    p.push(surface(valeurs(c.regions).join(''), 'none', CONTOUR, 2.2));

    if (categorie === 'massif') {
      exiger(c.massifs, id);
      Object.keys(c.massifs).forEach(function (k) {
        p.push(surface(c.massifs[k], k === id ? ACCENT : RELIEF, 'none', 0, k === id ? 0.8 : 0.55));
      });
    }

    if (categorie === 'fleuve') {
      exiger(c.fleuves, id);
      Object.keys(c.fleuves).forEach(function (k) {
        if (k !== id) p.push(trait(c.fleuves[k], FLEUVE, 4));
      });
      p.push(trait(c.fleuves[id], ACCENT, 8));      // dessiné en dernier : rien ne le cache
    }

    if (categorie === 'ville') {
      exiger(c.villes, id);
      Object.keys(c.villes).forEach(function (k) {
        if (k === id) return;
        var v = c.villes[k];
        p.push('<circle cx="' + v[0] + '" cy="' + v[1] + '" r="7" fill="' + CONTOUR + '"/>');
      });
      var v = c.villes[id];
      p.push('<circle cx="' + v[0] + '" cy="' + v[1] + '" r="13" fill="' + ACCENT +
             '" stroke="#fff" stroke-width="4"/>');
    }

    return svg(c, p.join(''), 'carte de France : ' + DESCRIPTION[categorie]);
  };

  /* ------------------------------------------------------- l'Europe */

  Ca.europe = function (id) {
    var c = D().europe;
    exiger(c.pays, id);
    var p = [surface(c.terre, TERRE, TERRE_BORD, 1)];
    Object.keys(c.pays).forEach(function (k) {
      var choisi = k === id;
      p.push(surface(c.pays[k], choisi ? ACCENT : PAYS, PAYS_BORD, 1.2, choisi ? 0.85 : null));
    });
    return svg(c, p.join(''), 'carte d\'Europe : ' + DESCRIPTION.pays_europe);
  };

  /* -------------------------------------------------------- le monde */

  Ca.monde = function (categorie, id) {
    var c = D().monde;
    var p = [];
    if (categorie === 'ocean') p.push(surface(exiger(c.oceans, id), ACCENT, null, 0, 0.55));
    Object.keys(c.continents).forEach(function (k) {
      var choisi = categorie === 'continent' && k === id;
      p.push(surface(c.continents[k], choisi ? ACCENT : PAYS, PAYS_BORD, 1, choisi ? 0.85 : null));
    });
    if (categorie === 'continent') exiger(c.continents, id);
    return svg(c, p.join(''), 'planisphère : ' + DESCRIPTION[categorie]);
  };

  /* Ce que dit la carte à qui ne la voit pas : la sorte de repère en couleur,
     jamais lequel. */
  var DESCRIPTION = {
    massif: 'un massif est colorié en rouge',
    fleuve: 'un fleuve est tracé en rouge',
    region: 'une région est coloriée en rouge',
    ville: 'une ville est marquée d\'un point rouge',
    mer: 'une étendue d\'eau est coloriée en rouge',
    voisin: 'un pays voisin est colorié en rouge',
    pays_europe: 'un pays est colorié en rouge',
    continent: 'un continent est colorié en rouge',
    ocean: 'un océan est colorié en rouge'
  };

  /** La carte qui montre un repère du référentiel, quelle que soit sa sorte. */
  Ca.pour = function (categorie, id) {
    if (!COUCHES[categorie]) throw new Error('cartes : sorte de repère inconnue « ' + categorie + ' »');
    if (categorie === 'pays_europe') return Ca.europe(id);
    if (categorie === 'continent' || categorie === 'ocean') return Ca.monde(categorie, id);
    return Ca.france(categorie, id);
  };

  /** Les identifiants qui ont un tracé, par sorte — pour les contrôles. */
  Ca.couche = function (categorie) {
    var d = D();
    var carte = categorie === 'pays_europe' ? d.europe
      : (categorie === 'continent' || categorie === 'ocean') ? d.monde : d.france;
    return carte[COUCHES[categorie]] || {};
  };

  CM2.cartes = Ca;
})(window.CM2 = window.CM2 || {});
