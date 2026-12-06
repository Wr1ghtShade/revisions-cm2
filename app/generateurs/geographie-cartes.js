/* Questions de géographie sur carte : les grands repères géographiques.

   Le programme du cycle 3 demande de « nommer et localiser les grands repères
   géographiques ». Chaque question montre une carte où un seul repère est en
   couleur et demande de le nommer ; les autres repères de la même sorte restent
   visibles en couleur neutre.

   Tout ce qui est affirmé vient du référentiel (data/referentiel/
   histoire-geo-cm2.json, bloc reperes_geographiques), recopié dans
   app/cartes-donnees.js par tests/generer-cartes.js : les noms, la phrase de
   situation, le chef-lieu, la mer où se jette un fleuve, l'appartenance à
   l'Union européenne. Rien n'est écrit ici en dur, et tests/banques.js vérifie
   que la copie correspond au référentiel.

   Ces repères ne sont pas des « études de cas » au sens de la règle 3 de
   app/banques/histoire-geo.js : on ne suppose pas que telle ville a été
   étudiée, on demande de la situer sur la carte de France. */
(function (CM2) {
  'use strict';

  var reg = CM2.registre;
  var Q = CM2.qcm;
  var Ca = CM2.cartes;
  var D = CM2.cartesDonnees;

  var parId = {};
  D.reperes.forEach(function (r) { parId[r.id] = r; });

  function deLaSorte(categorie) {
    return D.reperes.filter(function (r) { return r.categorie === categorie; });
  }

  function majuscule(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /** « se trouve » ou « se trouvent », d'après l'article de la forme « le ». */
  function seTrouve(r) {
    return /^les /.test(r.le) ? 'se trouvent' : 'se trouve';
  }

  /* La question et l'explication, par sorte de repère. L'explication redit la
     réponse puis ajoute ce que le référentiel sait du repère : c'est elle qui
     apprend quelque chose quand on s'est trompé. */
  var SORTES = {
    massif: {
      question: 'Quel massif est colorié en rouge sur la carte ?',
      expliquer: function (r) {
        return 'C\'est ' + r.le + '. ' + majuscule(r.le) + ' ' + seTrouve(r) + ' ' + r.situation + '.';
      }
    },
    fleuve: {
      question: 'Quel fleuve est tracé en rouge sur la carte ?',
      expliquer: function (r) {
        return 'C\'est ' + r.le + '. ' + majuscule(r.le) + ' se jette dans ' + r.se_jette + '.';
      }
    },
    region: {
      question: 'Quelle région est coloriée en rouge sur la carte ?',
      expliquer: function (r) {
        return 'C\'est ' + r.le + '. ' + majuscule(r.le) + ' ' + seTrouve(r) + ' ' + r.situation +
          '. Son chef-lieu est ' + parId[r.chef_lieu].nom + '.';
      }
    },
    ville: {
      question: 'Quelle ville est marquée par le point rouge ? C\'est le chef-lieu d\'une région.',
      expliquer: function (r) {
        return 'C\'est ' + r.nom + ', chef-lieu de la région ' + parId[r.region].nom + '.';
      }
    },
    mer: {
      question: 'Comment s\'appelle l\'étendue d\'eau coloriée en rouge ?',
      expliquer: function (r) {
        return 'C\'est ' + r.le + '. ' + majuscule(r.le) + ' borde la France ' + r.situation + '.';
      }
    },
    voisin: {
      question: 'Quel pays voisin de la France est colorié en rouge ?',
      expliquer: function (r) {
        return 'C\'est ' + r.le + '. ' + majuscule(r.le) + ' ' + seTrouve(r) + ' ' + r.situation + '.';
      }
    },
    pays_europe: {
      question: 'Quel pays d\'Europe est colorié en rouge ?',
      expliquer: function (r) {
        return 'C\'est ' + r.le + '. Ce pays ' +
          (r.ue ? 'fait partie' : 'ne fait pas partie') + ' de l\'Union européenne.';
      }
    },
    continent: {
      question: 'Quel continent est colorié en rouge ?',
      expliquer: function (r) {
        return 'C\'est ' + r.le + '. ' + majuscule(r.le) + ' ' + seTrouve(r) + ' ' + r.situation + '.';
      }
    },
    ocean: {
      question: 'Quel océan est colorié en rouge ?',
      expliquer: function (r) {
        return 'C\'est ' + r.le + '. ' + majuscule(r.le) + ' ' + seTrouve(r) + ' ' + r.situation + '.';
      }
    }
  };

  /* Un générateur par sujet du référentiel, donc par sorte de repère : la
     révision espacée suit alors « les fleuves », pas la Loire seule. Le repère
     en couleur est tiré au hasard ; les trois leurres sont d'autres repères de
     la même sorte — des noms qu'on peut confondre, jamais un mot absurde. */
  D.sujets.forEach(function (sujet) {
    var sorte = SORTES[sujet.categorie];
    if (!sorte) throw new Error('cartes : sorte de repère sans question « ' + sujet.categorie + ' »');
    var reperes = deLaSorte(sujet.categorie);
    if (reperes.length < 3) throw new Error('cartes : trop peu de repères pour « ' + sujet.id + ' »');

    reg.ajouter({
      id: sujet.id,
      matiere: 'geographie',
      objectifs: [sujet.id],
      titre: sujet.nom.replace(/\.$/, ''),
      generer: function (r) {
        var cible = r.choix(reperes);
        var autres = r.melanger(reperes.filter(function (x) { return x.id !== cible.id; }))
          .map(function (x) { return x.nom; });
        var choix = Q.construire(r, cible.nom, autres, String);
        return {
          enonce: sorte.question,
          type: 'qcm',
          figure: Ca.pour(sujet.categorie, cible.id),
          propositions: choix.propositions,
          bonne_reponse: choix.bonne_reponse,
          explication: sorte.expliquer(cible)
        };
      }
    });
  });
})(window.CM2 = window.CM2 || {});
