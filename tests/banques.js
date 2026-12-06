/* Quatrième étape du pipeline des banques : le contrôle automatique.
       node tests/banques.js

   Une banque est du texte rédigé à la main. Rien n'y est calculé, donc rien n'y
   est vérifiable par le simple fait que le programme tourne. Ces contrôles
   remplacent cette garantie :

   - chaque question se rattache à un contenu qui existe dans le référentiel et
     qui y est marqué evaluable: true ;
   - aucun contenu marqué evaluable: false n'a de question ;
   - tous les contenus évaluables sont couverts ;
   - chaque repère cité existe, et sa valeur figure réellement dans la réponse
     ou dans l'explication ;
   - toute date et tout numéro d'article affirmés dans une bonne réponse ou une
     explication se retrouvent quelque part dans le référentiel. C'est le
     garde-fou contre la date inventée de mémoire ;
   - la zone sensible ne porte qu'une question, et son texte ne demande ni de
     qualifier, ni de comparer, ni de raconter une expérience personnelle. */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var racine = path.join(__dirname, '..');

var contexte = vm.createContext({ console: console, Math: Math, Date: Date });
contexte.window = contexte;
require('./charger').tranche('banques').forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(racine, f), 'utf8'), contexte, { filename: f });
});
// Les questions sur carte sont fabriquées par un générateur, mais tout ce
// qu'elles affirment vient du référentiel, comme une banque : elles sont
// contrôlées ici, avec l'histoire-géographie.
['app/generateurs/geographie-cartes.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(racine, f), 'utf8'), contexte, { filename: f });
});
var CM2 = contexte.CM2;

var BANQUES = [
  { nom: 'EMC', banque: CM2.banques.emc, fichier: 'emc-cm2.json' }
];

var echecs = [];
function exiger(condition, message) { if (!condition) echecs.push(message); }

BANQUES.forEach(function (b) {
  var brut = fs.readFileSync(path.join(racine, 'data/referentiel/' + b.fichier), 'utf8');
  var ref = JSON.parse(brut);

  /* Index des contenus et des repères du référentiel. */
  var contenus = {}, reperes = {}, sensibles = {};
  (ref.parties || []).forEach(function (partie) {
    (partie.contenus || []).forEach(function (c) {
      contenus[c.id] = c;
      if (partie.zone_sensible) sensibles[c.id] = true;
    });
  });
  (ref.reperes_memorisables || []).forEach(function (r) { reperes[r.id] = r; });

  console.log('\n--- ' + b.nom + ' : ' + b.banque.length + ' contenus, ' +
    b.banque.reduce(function (n, x) { return n + x.questions.length; }, 0) + ' questions');

  var couverts = {};

  b.banque.forEach(function (bloc) {
    var c = contenus[bloc.contenu];
    exiger(!!c, bloc.contenu + ' : ce contenu n\'existe pas dans le référentiel');
    if (!c) return;
    exiger(c.evaluable === true,
           bloc.contenu + ' : contenu marqué evaluable: false, il ne doit porter aucune question');
    couverts[bloc.contenu] = true;

    if (sensibles[bloc.contenu]) {
      exiger(bloc.questions.length === 1,
             bloc.contenu + ' : zone sensible, une seule question est admise (' +
             bloc.questions.length + ' trouvées)');
      var INTERDITS = ['selon toi', 'que penses-tu', 'd\'après toi', 'le plus grave',
                       'le pire', 'qualifie', 'as-tu déjà', 'ton avis', 'ressens'];
      bloc.questions.forEach(function (q) {
        var texte = (q.q + ' ' + q.bonne + ' ' + q.explication).toLowerCase();
        INTERDITS.forEach(function (mot) {
          exiger(texte.indexOf(mot) === -1,
                 bloc.contenu + ' : zone sensible, la question emploie « ' + mot + ' »');
        });
      });
    }

    bloc.questions.forEach(function (q, i) {
      var ou = bloc.contenu + ' question ' + (i + 1);
      exiger(q.q && q.bonne && q.explication, ou + ' : champ manquant');
      exiger(q.leurres && q.leurres.length >= 2, ou + ' : au moins deux leurres sont attendus');
      exiger(q.leurres.indexOf(q.bonne) === -1, ou + ' : la bonne réponse figure aussi en leurre');

      var affirme = q.bonne + ' ' + q.explication;

      if (q.repere) {
        var rep = reperes[q.repere];
        exiger(!!rep, ou + ' : repère inconnu « ' + q.repere + ' »');
        if (rep) {
          exiger(affirme.indexOf(rep.valeur) !== -1 ||
                 affirme.toLowerCase().indexOf(rep.valeur.toLowerCase()) !== -1,
                 ou + ' : la valeur du repère (« ' + rep.valeur + ' ») n\'apparaît ni dans la ' +
                 'réponse ni dans l\'explication');
        }
      }

      // Toute année et tout numéro d'article affirmés doivent exister dans le
      // référentiel. Les leurres, eux, sont affichés comme faux : ils échappent
      // à ce contrôle.
      (affirme.match(/\b1[6-9]\d\d\b|\b20\d\d\b/g) || []).forEach(function (annee) {
        exiger(brut.indexOf(annee) !== -1,
               ou + ' : l\'année ' + annee + ' ne figure pas dans le référentiel');
      });
      (affirme.match(/article\s+(\d+er|\d+)/gi) || []).forEach(function (art) {
        var normalise = art.toLowerCase().replace(/\s+/g, ' ');
        exiger(brut.toLowerCase().indexOf(normalise) !== -1,
               ou + ' : « ' + art + ' » ne figure pas dans le référentiel');
      });
    });
  });

  /* Aucun contenu évaluable ne doit rester sans question. */
  Object.keys(contenus).forEach(function (id) {
    if (contenus[id].evaluable === true) {
      exiger(couverts[id], id + ' : contenu évaluable sans aucune question');
    } else {
      exiger(!couverts[id], id + ' : contenu non évaluable, il ne doit pas être couvert');
    }
  });

  /* Les exercices produits passent aussi les contrôles communs du registre. */
  b.banque.forEach(function (bloc) {
    for (var g = 0; g < 200; g++) {
      try {
        CM2.registre.produire(bloc.contenu, g);
      } catch (e) {
        echecs.push(bloc.contenu + ' graine ' + g + ' : ' + e.message);
        break;
      }
    }
  });
});

/* ====================================================================== */
/* Sciences et technologie                                                */
/* ====================================================================== */

/* La banque de sciences est rangée par bloc du programme, et chaque question
   porte l'objectif dont elle relève : c'est à ce niveau-là que le référentiel
   pose le drapeau evaluable. Les contrôles portent donc sur les objectifs et
   non sur les blocs, contrairement à l'EMC où le drapeau est sur le contenu. */
(function controlerSciences() {
  var brut = fs.readFileSync(path.join(racine, 'data/referentiel/sciences-cm2.json'), 'utf8');
  var ref = JSON.parse(brut);
  var banque = CM2.banques.sciences;

  var objectifs = {}, blocsConnus = {};
  ref.thematiques.forEach(function (t) {
    (t.parties || []).forEach(function (p) {
      (p.blocs || []).forEach(function (b) {
        blocsConnus[b.id] = b;
        (b.objectifs || []).forEach(function (o) { objectifs[o.id] = { o: o, bloc: b.id }; });
      });
    });
  });

  var questions = banque.reduce(function (n, x) { return n + x.questions.length; }, 0);
  console.log('\n--- Sciences : ' + banque.length + ' blocs, ' + questions + ' questions');

  var couverts = {};

  banque.forEach(function (bloc) {
    exiger(!!blocsConnus[bloc.bloc], bloc.bloc + ' : ce bloc n\'existe pas dans le référentiel');

    bloc.questions.forEach(function (q, i) {
      var ou = bloc.bloc + ' question ' + (i + 1);

      exiger(q.q && q.bonne && q.explication, ou + ' : champ manquant');
      exiger(q.leurres && q.leurres.length >= 2, ou + ' : au moins deux leurres sont attendus');
      exiger(!q.leurres || q.leurres.indexOf(q.bonne) === -1,
             ou + ' : la bonne réponse figure aussi en leurre');

      var cible = objectifs[q.objectif];
      exiger(!!cible, ou + ' : objectif inconnu « ' + q.objectif + ' »');
      if (!cible) return;

      exiger(cible.o.evaluable === true,
             ou + ' : l\'objectif ' + q.objectif + ' est marqué evaluable: false');
      exiger(cible.bloc === bloc.bloc,
             ou + ' : l\'objectif ' + q.objectif + ' appartient au bloc ' + cible.bloc);
      couverts[q.objectif] = true;

      // Toute année affirmée dans une bonne réponse ou une explication doit se
      // retrouver dans le référentiel : garde-fou contre la date de mémoire.
      var affirme = q.bonne + ' ' + q.explication;
      (affirme.match(/\b1[6-9]\d\d\b|\b20\d\d\b/g) || []).forEach(function (annee) {
        exiger(brut.indexOf(annee) !== -1,
               ou + ' : l\'année ' + annee + ' ne figure pas dans le référentiel');
      });
    });

    /* Les objectifs déclarés au registre doivent tous être évaluables. Un bloc
       peut aussi déclarer un objectif d'un autre référentiel — c'est ainsi que
       le recoupement avec le CRCN est « lié plutôt que dupliqué » ; ceux-là
       sont contrôlés par la section du numérique. */
    var spec = CM2.registre.get(bloc.bloc);
    exiger(!!spec, bloc.bloc + ' : aucun générateur enregistré');
    if (spec) {
      var lies = bloc.objectifsLies || [];
      spec.objectifs.forEach(function (o) {
        if (lies.indexOf(o) !== -1) return;
        exiger(!!objectifs[o] && objectifs[o].o.evaluable === true,
               bloc.bloc + ' : objectif déclaré au registre inconnu ou non évaluable (' + o + ')');
      });
    }
  });

  /* Couverture : tout objectif évaluable porte au moins une question, aucun
     objectif non évaluable n'en porte. */
  Object.keys(objectifs).forEach(function (id) {
    var o = objectifs[id].o;
    if (o.evaluable === true) {
      exiger(couverts[id], id + ' : objectif évaluable sans aucune question');
    } else {
      exiger(!couverts[id], id + ' : objectif non évaluable, il ne doit porter aucune question');
    }
  });

  /* Les interdits propres au référentiel de sciences. Ils portent sur tout le
     texte, leurres compris : un leurre qui emploie une unité hors programme
     l'enseigne autant qu'une bonne réponse. */
  var texte = banque.map(function (bloc) {
    return bloc.questions.map(function (q) {
      return q.q + ' ' + q.bonne + ' ' + (q.leurres || []).join(' ') + ' ' + q.explication;
    }).join(' ');
  }).join(' ').toLowerCase();

  ['hectogramme', 'décagramme', 'décigramme', 'centigramme'].forEach(function (mot) {
    exiger(texte.indexOf(mot) === -1,
           'unité de masse hors programme employée : « ' + mot + ' »');
  });
  ['énergie chimique', 'énergie thermique', 'énergie nucléaire', 'énergie lumineuse']
    .forEach(function (mot) {
      exiger(texte.indexOf(mot) === -1,
             'forme d\'énergie non exigible au cours moyen : « ' + mot + ' »');
    });
  // Le programme ne distingue pas le CM1 du CM2 : aucune question ne doit
  // présenter un contenu comme appartenant à l'une des deux années.
  ['du cm1', 'du cm2', 'en cm1', 'en cm2'].forEach(function (mot) {
    exiger(texte.indexOf(mot) === -1,
           'une question situe un contenu dans une année précise : « ' + mot + ' »');
  });

  /* Les exercices produits passent aussi les contrôles communs du registre. */
  banque.forEach(function (bloc) {
    for (var g = 0; g < 200; g++) {
      try {
        CM2.registre.produire(bloc.bloc, g);
      } catch (e) {
        echecs.push(bloc.bloc + ' graine ' + g + ' : ' + e.message);
        break;
      }
    }
  });
})();

/* ====================================================================== */
/* Histoire et géographie                                                 */
/* ====================================================================== */

/* C'est la banque la plus contrainte, et les contrôles le sont autant :
   aucune date hors des sept repères du référentiel, aucun questionnement sur
   la zone sensible, aucun territoire particulier supposé étudié, et les quatre
   sujets laissés au choix du professeur déclarés comme tels au registre. */
(function controlerHistoireGeo() {
  var brut = fs.readFileSync(path.join(racine, 'data/referentiel/histoire-geo-cm2.json'), 'utf8');
  var ref = JSON.parse(brut);
  var banque = CM2.banques.histoireGeo;

  var sujets = {}, reperes = {}, sensibles = {}, variables = {};
  [ref.histoire, ref.geographie].forEach(function (moitie) {
    (moitie.themes || []).forEach(function (t) {
      (t.sujets_etude || []).forEach(function (s) {
        sujets[s.id] = s;
        if (t.zone_sensible || s.zone_sensible) sensibles[s.id] = true;
        if (t.couverture_variable || s.couverture_variable) variables[s.id] = true;
      });
    });
  });
  (ref.reperes_chronologiques || []).forEach(function (r) { reperes[r.id] = r; });

  var questions = banque.reduce(function (n, x) { return n + x.questions.length; }, 0);
  console.log('\n--- Histoire-géographie : ' + banque.length + ' sujets, ' + questions + ' questions');

  var couverts = {};

  banque.forEach(function (bloc) {
    var s = sujets[bloc.sujet];
    exiger(!!s, bloc.sujet + ' : ce sujet d\'étude n\'existe pas dans le référentiel');
    if (!s) return;
    exiger(s.evaluable === true,
           bloc.sujet + ' : sujet marqué evaluable: false, il ne doit porter aucune question');
    couverts[bloc.sujet] = true;

    // Un sujet à couverture variable doit être déclaré optionnel au registre,
    // et lui seul : sinon l'application interrogerait sur un sujet que le
    // professeur n'a peut-être pas traité.
    var spec = CM2.registre.get(bloc.sujet);
    exiger(!!spec, bloc.sujet + ' : aucun générateur enregistré');
    if (spec) {
      exiger(!!spec.optionnel === !!variables[bloc.sujet],
             bloc.sujet + ' : couverture variable=' + !!variables[bloc.sujet] +
             ' mais optionnel=' + !!spec.optionnel);
    }

    bloc.questions.forEach(function (q, i) {
      var ou = bloc.sujet + ' question ' + (i + 1);
      exiger(q.q && q.bonne && q.explication, ou + ' : champ manquant');
      exiger(q.leurres && q.leurres.length >= 2, ou + ' : au moins deux leurres sont attendus');
      exiger(!q.leurres || q.leurres.indexOf(q.bonne) === -1,
             ou + ' : la bonne réponse figure aussi en leurre');

      if (q.repere) {
        var rep = reperes[q.repere];
        exiger(!!rep, ou + ' : repère inconnu « ' + q.repere + ' »');
        if (rep) {
          var affirme = q.bonne + ' ' + q.explication;
          exiger(affirme.toLowerCase().indexOf(String(rep.valeur).toLowerCase()) !== -1,
                 ou + ' : la valeur du repère (« ' + rep.valeur + ' ») n\'apparaît ni dans la ' +
                 'réponse ni dans l\'explication');
        }
      }

      /* Aucune date inventée : toute année écrite où que ce soit dans la
         question — leurres compris, car un leurre chiffré enseigne une date
         autant qu'une bonne réponse — doit figurer dans le référentiel. */
      var tout = q.q + ' ' + q.bonne + ' ' + (q.leurres || []).join(' ') + ' ' + q.explication;
      (tout.match(/\b1[5-9]\d\d\b|\b20\d\d\b/g) || []).forEach(function (annee) {
        exiger(brut.indexOf(annee) !== -1,
               ou + ' : l\'année ' + annee + ' ne figure pas dans le référentiel');
      });
    });
  });

  /* Zone sensible : un sujet « évaluable uniquement sur les repères
     chronologiques » ne porte que des questions qui citent un repère, et un
     repère de la zone sensible — pas une date prise ailleurs. */
  var sujetsReperesSeuls = {};
  Object.keys(sensibles).forEach(function (id) {
    var detail = ((ref.contraintes_generation.zone_sensible || {}).detail_sujets || {})[id] || '';
    if (/uniquement sur les repères chronologiques/.test(detail)) sujetsReperesSeuls[id] = true;
  });
  banque.forEach(function (bloc) {
    if (!sujetsReperesSeuls[bloc.sujet]) return;
    bloc.questions.forEach(function (q, i) {
      var rep = reperes[q.repere];
      exiger(!!rep && rep.zone_sensible === true,
             bloc.sujet + ' question ' + (i + 1) + ' : zone sensible — la question doit citer ' +
             'un repère chronologique de la zone sensible (elle cite « ' + q.repere + ' »)');
    });
  });

  /* Les mots que la zone sensible interdit d'aborder par une question. Le nom
     des deux guerres est permis dans les seules questions de repères, qui ne
     parlent que de dates. */
  function texteDe(blocs) {
    return blocs.map(function (bloc) {
      return bloc.questions.map(function (q) {
        return q.q + ' ' + q.bonne + ' ' + (q.leurres || []).join(' ') + ' ' + q.explication;
      }).join(' ');
    }).join(' ').toLowerCase();
  }
  var texteHG = texteDe(banque);
  var texteHorsReperes = texteDe(banque.filter(function (b) { return !sujetsReperesSeuls[b.sujet]; }));
  ['génocide', 'collaboration', 'résistance', 'déportation', 'persécution', 'nazi',
   'juif', 'bataille', 'tranchée']
    .forEach(function (mot) {
      exiger(texteHG.indexOf(mot) === -1,
             'zone sensible : le mot « ' + mot + ' » ne doit pas figurer dans une question');
    });
  ['première guerre mondiale', 'seconde guerre mondiale', 'grande guerre']
    .forEach(function (mot) {
      exiger(texteHorsReperes.indexOf(mot) === -1,
             'zone sensible : « ' + mot + ' » ne doit figurer que dans les questions de repères');
    });

  /* Aucun territoire particulier supposé étudié : les études de cas sont
     choisies localement par le professeur. */
  ['paris', 'lyon', 'marseille', 'bordeaux', 'nantes', 'toulouse', 'strasbourg', 'lille']
    .forEach(function (ville) {
      exiger(texteHG.indexOf(ville) === -1,
             'une question suppose l\'étude d\'un territoire particulier : « ' + ville + ' »');
    });

  /* Couverture : tout sujet évaluable porte des questions. Ceux des grands
     repères géographiques sont couverts par les questions sur carte, qui ont
     leurs propres contrôles plus bas. */
  Object.keys(sujets).forEach(function (id) {
    var s = sujets[id];
    var surCarte = /^hg\.geo\.reperes\./.test(id);
    var couvert = surCarte ? !!CM2.registre.get(id) : !!couverts[id];
    if (s.evaluable === true) {
      exiger(couvert, id + ' : sujet évaluable sans aucune question');
    } else {
      exiger(!couvert, id + ' : sujet non évaluable, il ne doit porter aucune question');
    }
    if (surCarte) exiger(!couverts[id], id + ' : sujet sur carte, il ne doit pas avoir de questions écrites');
  });

  /* Chaque sujet est rangé sous sa matière : l'histoire et la géographie sont
     deux matières depuis la version 1.13.00. */
  Object.keys(sujets).forEach(function (id) {
    var spec = CM2.registre.get(id);
    if (!spec) return;
    var attendue = /^hg\.hist\./.test(id) ? 'histoire' : 'geographie';
    exiger(spec.matiere === attendue, id + ' : rangé sous « ' + spec.matiere + ' » au lieu de « ' + attendue + ' »');
  });

  banque.forEach(function (bloc) {
    for (var g = 0; g < 200; g++) {
      try {
        CM2.registre.produire(bloc.sujet, g);
      } catch (e) {
        echecs.push(bloc.sujet + ' graine ' + g + ' : ' + e.message);
        break;
      }
    }
  });
})();

/* ====================================================================== */
/* Géographie — les questions sur carte                                   */
/* ====================================================================== */

/* Une carte fausse enseigne une géographie fausse. Ce qu'on vérifie :
   - la copie du référentiel dans app/cartes-donnees.js n'a pas dérivé ;
   - chaque repère a son tracé, et chaque tracé est un repère du référentiel ;
   - chaque question montre exactement un repère en couleur, et c'est celui
     de la bonne réponse ;
   - les leurres sont des repères de la même sorte ;
   - l'explication parle bien du repère de la réponse. */
(function controlerCartes() {
  var ref = JSON.parse(fs.readFileSync(path.join(racine, 'data/referentiel/histoire-geo-cm2.json'), 'utf8'));
  var D = CM2.cartesDonnees;
  var Ca = CM2.cartes;
  var ACCENT = '#cf4436';
  var CHAMPS = ['id', 'categorie', 'nom', 'le', 'situation', 'se_jette', 'chef_lieu', 'region', 'ue'];

  var refReperes = ref.reperes_geographiques;
  console.log('\n--- Cartes : ' + refReperes.length + ' repères, ' + D.sujets.length + ' sortes de questions');

  // La copie.
  exiger(D.reperes.length === refReperes.length,
         'cartes : ' + D.reperes.length + ' repères dans app/cartes-donnees.js, ' +
         refReperes.length + ' au référentiel — relancer tests/generer-cartes.js');
  refReperes.forEach(function (r, i) {
    var copie = D.reperes[i] || {};
    CHAMPS.forEach(function (c) {
      exiger(JSON.stringify(copie[c]) === JSON.stringify(r[c]),
             'cartes : ' + r.id + ', champ « ' + c + ' » différent du référentiel — relancer tests/generer-cartes.js');
    });
  });
  var theme = ref.geographie.themes.filter(function (t) { return t.id === 'hg.geo.reperes'; })[0];
  exiger(!!theme, 'cartes : le thème hg.geo.reperes manque au référentiel');
  if (theme) {
    exiger(JSON.stringify(theme.sujets_etude.map(function (s) { return [s.id, s.categorie]; })) ===
           JSON.stringify(D.sujets.map(function (s) { return [s.id, s.categorie]; })),
           'cartes : les sujets copiés ne suivent pas le référentiel — relancer tests/generer-cartes.js');
  }

  // Les repères et leurs tracés.
  var parId = {}, parSorte = {};
  refReperes.forEach(function (r) {
    exiger(!parId[r.id], 'cartes : repère en double « ' + r.id + ' »');
    parId[r.id] = r;
    (parSorte[r.categorie] = parSorte[r.categorie] || []).push(r);
    // Une ville n'a pas d'article : « Lille », pas « la Lille ».
    exiger(r.nom && r.source && (r.le || r.categorie === 'ville'),
           'cartes : ' + r.id + ' sans nom, sans forme « le » ou sans source');
  });
  Object.keys(parSorte).forEach(function (sorte) {
    var couche = Ca.couche(sorte);
    parSorte[sorte].forEach(function (r) {
      exiger(!!couche[r.id], 'cartes : ' + r.id + ' n\'a pas de tracé');
    });
    Object.keys(couche).forEach(function (id) {
      exiger(parId[id] && parId[id].categorie === sorte, 'cartes : tracé « ' + id + ' » sans repère au référentiel');
    });
    var noms = parSorte[sorte].map(function (r) { return r.nom.toLowerCase(); });
    noms.forEach(function (n, i) {
      exiger(noms.indexOf(n) === i, 'cartes : deux repères « ' + sorte + ' » s\'appellent « ' + n + ' »');
    });
  });
  refReperes.forEach(function (r) {
    if (r.categorie === 'region') {
      exiger(parId[r.chef_lieu] && parId[r.chef_lieu].region === r.id,
             'cartes : ' + r.id + ' et son chef-lieu ne se désignent pas l\'un l\'autre');
    }
    if (r.categorie === 'fleuve') exiger(!!r.se_jette, 'cartes : ' + r.id + ' sans « se_jette »');
    if (r.categorie === 'pays_europe') exiger(typeof r.ue === 'boolean', 'cartes : ' + r.id + ' sans « ue »');
    if (r.situation !== undefined) exiger(!/\.$/.test(r.situation), 'cartes : ' + r.id + ' : la situation finit par un point');
  });

  // Les questions.
  D.sujets.forEach(function (sujet) {
    var spec = CM2.registre.get(sujet.id);
    exiger(!!spec, 'cartes : aucun générateur pour ' + sujet.id);
    if (!spec) return;
    exiger(spec.matiere === 'geographie', 'cartes : ' + sujet.id + ' n\'est pas rangé en géographie');
    var sorte = parSorte[sujet.categorie] || [];
    var nomsSorte = sorte.map(function (r) { return r.nom; });
    var vus = {};
    for (var g = 0; g < 300; g++) {
      var ex;
      try { ex = CM2.registre.produire(sujet.id, g); }
      catch (e) { echecs.push(sujet.id + ' graine ' + g + ' : ' + e.message); break; }
      var ou = sujet.id + ' graine ' + g;
      var bonne = ex.propositions[ex.bonne_reponse];
      var cible = sorte.filter(function (r) { return r.nom === bonne; })[0];
      exiger(!!cible, ou + ' : la réponse « ' + bonne + ' » n\'est pas un repère de la sorte');
      if (!cible) continue;
      vus[cible.id] = true;
      exiger(ex.propositions.length === Math.min(4, sorte.length), ou + ' : nombre de propositions');
      ex.propositions.forEach(function (p) {
        exiger(nomsSorte.indexOf(p) !== -1, ou + ' : « ' + p + ' » n\'est pas un repère de la sorte');
      });
      // Un seul élément en couleur, et c'est le tracé du repère de la réponse.
      var colores = (ex.figure.match(/<(path|circle)\b[^>]*>/g) || []).filter(function (el) {
        return el.indexOf(ACCENT) !== -1;
      });
      exiger(colores.length === 1, ou + ' : ' + colores.length + ' éléments en couleur au lieu d\'un');
      var trace = Ca.couche(sujet.categorie)[cible.id];
      var attendu = Array.isArray(trace) ? 'cx="' + trace[0] + '" cy="' + trace[1] + '"' : 'd="' + trace + '"';
      exiger(colores.length === 1 && colores[0].indexOf(attendu) !== -1,
             ou + ' : le repère en couleur n\'est pas « ' + bonne + ' »');
      // Rien sur la carte ne donne la réponse.
      exiger(ex.figure.toLowerCase().indexOf(bonne.toLowerCase()) === -1,
             ou + ' : la carte contient le nom de la réponse');
      exiger(ex.explication.indexOf(cible.le) !== -1 || ex.explication.indexOf(cible.nom) !== -1,
             ou + ' : l\'explication ne nomme pas le repère de la réponse');
    }
    // Trois cents tirages suffisent à montrer chaque repère au moins une fois.
    sorte.forEach(function (r) {
      exiger(vus[r.id], sujet.id + ' : « ' + r.nom + ' » n\'est jamais interrogé en 300 tirages');
    });
  });
})();

/* ====================================================================== */
/* Numérique — CRCN                                                       */
/* ====================================================================== */

(function controlerNumerique() {
  var brut = fs.readFileSync(path.join(racine, 'data/referentiel/numerique-crcn-cm2.json'), 'utf8');
  var ref = JSON.parse(brut);
  var banque = CM2.banques.numerique;

  var reperes = {}, competences = {};
  ref.domaines.forEach(function (dom) {
    (dom.competences || []).forEach(function (c) {
      competences[c.id] = c;
      (c.reperes || []).forEach(function (r) { reperes[r.id] = { r: r, competence: c.id }; });
    });
  });

  var questions = banque.reduce(function (n, x) { return n + x.questions.length; }, 0);
  console.log('\n--- Numérique : ' + banque.length + ' compétences, ' + questions + ' questions');

  var couverts = {};

  banque.forEach(function (bloc) {
    exiger(!!competences[bloc.competence],
           bloc.competence + ' : cette compétence n\'existe pas dans le référentiel');

    bloc.questions.forEach(function (q, i) {
      var ou = bloc.competence + ' question ' + (i + 1);
      exiger(q.q && q.bonne && q.explication, ou + ' : champ manquant');
      exiger(q.leurres && q.leurres.length >= 2, ou + ' : au moins deux leurres sont attendus');
      exiger(!q.leurres || q.leurres.indexOf(q.bonne) === -1,
             ou + ' : la bonne réponse figure aussi en leurre');

      var cible = reperes[q.repere];
      exiger(!!cible, ou + ' : repère inconnu « ' + q.repere + ' »');
      if (!cible) return;
      exiger(cible.r.evaluable === true,
             ou + ' : le repère ' + q.repere + ' est marqué evaluable: false');
      exiger(cible.competence === bloc.competence,
             ou + ' : le repère ' + q.repere + ' relève de ' + cible.competence);
      couverts[q.repere] = true;
    });
  });

  /* Le recoupement déclaré par le référentiel : la compétence « Programmer »
     ne doit porter aucune question propre, mais son repère évaluable doit être
     couvert par un générateur d'un autre référentiel. Sans ce contrôle, « lier
     plutôt que dupliquer » deviendrait « oublier ». */
  var lien = ref.contraintes_generation.recoupement_a_ne_pas_dupliquer;
  var liee = lien.competence;
  exiger(banque.filter(function (b) { return b.competence === liee; }).length === 0,
         liee + ' : cette compétence est liée à un autre référentiel, elle ne doit pas ' +
         'porter de question propre');

  Object.keys(reperes).forEach(function (id) {
    var e = reperes[id];
    if (e.r.evaluable !== true) {
      exiger(!couverts[id], id + ' : repère non évaluable, il ne doit porter aucune question');
      return;
    }
    if (e.competence === liee) {
      // Couvert ailleurs : on exige qu'un générateur le déclare réellement.
      var porteurs = CM2.registre.pourObjectif(id);
      exiger(porteurs.length > 0,
             id + ' : repère de la compétence liée, mais aucun générateur ne le déclare');
      return;
    }
    exiger(couverts[id], id + ' : repère évaluable sans aucune question');
  });

  /* Zone sensible et interdits explicites du référentiel. */
  var texteNum = banque.map(function (bloc) {
    return bloc.questions.map(function (q) {
      return q.q + ' ' + q.bonne + ' ' + (q.leurres || []).join(' ') + ' ' + q.explication;
    }).join(' ');
  }).join(' ').toLowerCase();

  ['cyberharcèlement', 'harcèlement'].forEach(function (mot) {
    exiger(texteNum.indexOf(mot) === -1,
           'zone sensible : « ' + mot + ' » ne doit faire l\'objet d\'aucune question');
  });
  ['test d\'informatique', 'certification', 'pix'].forEach(function (mot) {
    exiger(texteNum.indexOf(mot) === -1,
           'aucune question ne doit évoquer « ' + mot + ' » : il n\'existe pas de test ' +
           'd\'informatique à l\'entrée au collège');
  });

  banque.forEach(function (bloc) {
    for (var g = 0; g < 200; g++) {
      try {
        CM2.registre.produire(bloc.competence, g);
      } catch (e) {
        echecs.push(bloc.competence + ' graine ' + g + ' : ' + e.message);
        break;
      }
    }
  });
})();

console.log('');
if (echecs.length) {
  console.log('ÉCHECS (' + echecs.length + ') :');
  echecs.forEach(function (e) { console.log('  - ' + e); });
  process.exit(1);
}
console.log('Banques : tous les contrôles passent.');
