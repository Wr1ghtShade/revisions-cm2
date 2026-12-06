/* Vérification du schéma de progression, hors navigateur :
       node tests/progression.js

   On simule un cahier, une horloge qu'on fait avancer jour par jour, et on
   contrôle que la révision espacée se comporte comme annoncé : un exercice raté
   revient tout de suite, puis à 1, 3, 7 et 16 jours, et sort de la liste à la
   cinquième réussite ; une notion ratée retombe en boîte 0 ; les séries donnent
   la priorité à ce qui est dû et à ce qui n'a jamais été vu. */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var racine = path.join(__dirname, '..');
// La table des matières et les domaines décident de ce qu'une série contient :
// une matière, ou un seul de ses thèmes.
var MODULES = ['app/version.js', 'app/matieres.js', 'app/rng.js', 'app/format.js', 'app/lettres.js',
               'app/contraintes.js', 'app/qcm.js', 'app/registre.js', 'app/domaines.js',
               'app/profil.js', 'app/progression.js'];

/* --- Un navigateur de poche ------------------------------------------- */

var stock = {};
var VraiDate = Date;
var decalage = 0;           // en jours, pour faire avancer le calendrier

function FausseDate() {
  if (arguments.length === 0) {
    var d = new VraiDate();
    d.setDate(d.getDate() + decalage);
    return d;
  }
  return new (VraiDate.bind.apply(VraiDate, [null].concat([].slice.call(arguments))))();
}
FausseDate.now = function () { return new FausseDate().getTime(); };

var contexte = vm.createContext({
  console: console, Math: Math, JSON: JSON, Date: FausseDate,
  localStorage: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(stock, k) ? stock[k] : null; },
    setItem: function (k, v) { stock[k] = String(v); },
    removeItem: function (k) { delete stock[k]; }
  }
});
contexte.window = contexte;
MODULES.forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(racine, f), 'utf8'), contexte, { filename: f });
});

var CM2 = contexte.CM2;
var P = CM2.profil;
var Prog = CM2.progression;

/* Quelques générateurs factices : on ne teste ici que la mécanique de révision. */
['a', 'b', 'c', 'd'].forEach(function (lettre) {
  CM2.registre.ajouter({
    id: 'faux.' + lettre,
    matiere: 'mathematiques',
    objectifs: ['test'],
    titre: 'Exercice ' + lettre,
    generer: function (r) {
      return { enonce: 'Question ' + lettre + ' ?', type: 'saisie',
               bonne_reponse: String(r.entier(1, 9)), explication: 'Parce que.' };
    }
  });
});

/* --- Petit cadre de test ---------------------------------------------- */

var echecs = 0, total = 0;
function verifier(intitule, obtenu, attendu) {
  total++;
  var ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!ok) {
    echecs++;
    console.log('  ÉCHEC  ' + intitule + '\n         attendu : ' + JSON.stringify(attendu) +
                '\n         obtenu  : ' + JSON.stringify(obtenu));
  } else {
    console.log('  ok     ' + intitule);
  }
}
function jour(n) { decalage = n; }
function exercice(id, graine) { return CM2.registre.produire(id, graine); }

/* --- Le scénario -------------------------------------------------------- */

console.log('\nUn exercice raté, puis réussi jusqu\'à être su');
jour(0);
P.ouvrir('Test');
var ex = exercice('faux.a', 1234);

Prog.noterReponse(ex, false);
verifier('raté : il est à revoir aujourd\'hui', Prog.aReviser().length, 1);
verifier('raté : rien en attente', Prog.enAttente().length, 0);

Prog.noterReponse(ex, true);
verifier('1re réussite : plus rien à revoir aujourd\'hui', Prog.aReviser().length, 0);
verifier('1re réussite : il passe en attente', Prog.enAttente().length, 1);
verifier('1re réussite : il revient dans 1 jour', Prog.prochaineEcheance(), 1);

jour(1);
verifier('le lendemain : il est dû', Prog.aReviser().length, 1);
Prog.noterReponse(ex, true);
verifier('2e réussite : il revient dans 3 jours', Prog.prochaineEcheance(), 3);

jour(4);
Prog.noterReponse(exercice('faux.a', 1234), true);
verifier('3e réussite : il revient dans 7 jours', Prog.prochaineEcheance(), 7);

jour(11);
Prog.noterReponse(exercice('faux.a', 1234), true);
verifier('4e réussite : il revient dans 16 jours', Prog.prochaineEcheance(), 16);
verifier('4e réussite : il est encore suivi', P.actuel().aRevoir.length, 1);

jour(27);
Prog.noterReponse(exercice('faux.a', 1234), true);
verifier('5e réussite : il sort de la liste', P.actuel().aRevoir.length, 0);

console.log('\nUn exercice réussi puis raté retombe en boîte 0');
var ex2 = exercice('faux.b', 77);
Prog.noterReponse(ex2, false);
Prog.noterReponse(ex2, true);
verifier('après une réussite : en attente', Prog.enAttente().length, 1);
Prog.noterReponse(ex2, false);
verifier('après une rechute : de nouveau dû', Prog.aReviser().length, 1);
verifier('après une rechute : boîte remise à zéro', P.actuel().aRevoir[0].boite, 0);

console.log('\nLes notions suivent les mêmes boîtes');
var n = P.actuel().notions['faux.a'];
verifier('faux.a a été vu 6 fois', n.vus, 6);
verifier('faux.a a 5 réussites', n.reussites, 5);
verifier('faux.a plafonne en boîte 4', n.boite, 4);

console.log('\nComposition des séries');
jour(27);
var serie = Prog.choisirSerie('mathematiques', 6);
verifier('une série de 6 contient 6 questions', serie.length, 6);

var ids = serie.map(function (s) { return s.id; });
verifier('faux.c, jamais vu, est proposé', ids.indexOf('faux.c') !== -1, true);
verifier('faux.d, jamais vu, est proposé', ids.indexOf('faux.d') !== -1, true);

var dus = Prog.aReviser('mathematiques');
var reprises = serie.filter(function (s) {
  return dus.some(function (d) { return d.id === s.id && d.graine === s.graine; });
});
verifier('au plus un tiers de reprises', reprises.length <= 2, true);

console.log('\nSauvegarde et restauration');
var fichier = P.exporter();
verifier('l\'export est du JSON lisible', typeof JSON.parse(fichier).cahier.nom, 'string');
var bilan = P.importer(fichier, false);
verifier('réimporter sans remplacer est refusé', bilan.existe, true);
verifier('réimporter en remplaçant fonctionne', P.importer(fichier, true).ok, true);
verifier('un fichier étranger est refusé', P.importer('{"format":"autre"}', true).ok, false);
verifier('un fichier illisible est refusé', P.importer('pas du json', true).ok, false);

console.log('\nUn fichier de restauration est contrôlé avant d\'entrer');
function paquet(cahier) {
  return JSON.stringify({ format: 'cahier-revisions-cm2', version: 1, cahier: cahier });
}
var abime = P.importer(paquet({ nom: 'Casse', aRevoir: { pas: 'un tableau' } }), true);
verifier('une liste à revoir qui n\'est pas une liste est refusée', abime.ok, false);
verifier('… et le message nomme la partie fautive', /aRevoir/.test(abime.message), true);
verifier('le cahier refusé n\'est pas entré', P.existe('Casse'), false);
verifier('une série en cours sans identifiants de texte est refusée',
         P.importer(paquet({ nom: 'Piege', seanceEnCours: { serie: [{ id: 42, graine: 1 }] } }), true).ok,
         false);
verifier('un nom qui n\'est pas un texte est refusé',
         P.importer(paquet({ nom: { x: 1 } }), true).ok, false);
var gros = paquet({ nom: 'Gros', bourrage: new Array(P.TAILLE_MAX_FICHIER + 2).join('x') });
verifier('un fichier plus gros qu\'un cahier ne peut l\'être est refusé',
         P.importer(gros, true).ok, false);
verifier('un cahier normal, lui, passe', P.importer(paquet({ nom: 'Normal' }), true).ok, true);

console.log('\nLe contrôle descend dans les listes');
var seanceCassee = P.importer(paquet({ nom: 'Seances', seances: [null, 'hier'] }), true);
verifier('une séance qui n\'est pas un objet est refusée', seanceCassee.ok, false);
verifier('… et le message nomme la partie fautive', /seances/.test(seanceCassee.message), true);
verifier('des séances bien formées passent',
         P.importer(paquet({ nom: 'Seances', seances: [{ date: '2026-11-02', matiere: 'tout',
                                                         questions: 10, reussites: 7 }] }), true).ok, true);

function enCours(extra) {
  var s = { matiere: 'mathematiques', index: 0, repondu: false, reussites: 0, rates: [],
            serie: [{ id: 'faux.a', graine: 1 }, { id: 'faux.b', graine: 2 }], enPause: true };
  Object.keys(extra || {}).forEach(function (k) { s[k] = extra[k]; });
  return paquet({ nom: 'Serie', seanceEnCours: s });
}
verifier('une série en cours bien formée passe', P.importer(enCours(), true).ok, true);
verifier('… y compris arrêtée sur sa dernière question', P.importer(enCours({ index: 1 }), true).ok, true);
[['négatif', -1], ['au-delà de la fin', 2], ['décimal', 0.5], ['qui est un texte', '0'],
 ['qui n\'est pas un nombre', NaN], ['absent', undefined]].forEach(function (cas) {
  verifier('un indice ' + cas[0] + ' est refusé', P.importer(enCours({ index: cas[1] }), true).ok, false);
});
verifier('une liste de ratés qui n\'est pas une liste est refusée',
         P.importer(enCours({ rates: 5 }), true).ok, false);
verifier('un compte de réussites qui n\'est pas un nombre est refusé',
         P.importer(enCours({ reussites: 'trois' }), true).ok, false);
verifier('une série vide est refusée', P.importer(enCours({ serie: [] }), true).ok, false);

var long = new Array(P.LONGUEUR_MAX_NOM + 2).join('a');
verifier('un nom plus long qu\'un prénom est refusé', P.importer(paquet({ nom: long }), true).ok, false);
verifier('… et n\'est pas entré', P.existe(long), false);
verifier('un nom à la limite passe',
         P.importer(paquet({ nom: long.slice(0, P.LONGUEUR_MAX_NOM) }), true).ok, true);
P.supprimer(long.slice(0, P.LONGUEUR_MAX_NOM));
verifier('un nom n\'est mesuré qu\'une fois ses espaces retirés',
         P.importer(paquet({ nom: '  ' + long.slice(0, P.LONGUEUR_MAX_NOM) + '  ' }), true).ok, true);
P.supprimer(long.slice(0, P.LONGUEUR_MAX_NOM));
['Seances', 'Serie'].forEach(function (n) { P.supprimer(n); });

console.log('\nUn exercice dont la sorte a disparu n\'est ni compté ni servi');
P.ouvrir('Orphelin');
var orphelin = P.actuel();
orphelin.aRevoir.push({ id: 'faux.disparu', graine: 7, titre: 'Sorte retirée',
                        matiere: 'mathematiques', boite: 0, prochaine: P.aujourdhui() });
orphelin.aRevoir.push({ id: 'faux.disparu', graine: 8, titre: 'Sorte retirée',
                        matiere: 'mathematiques', boite: 2, prochaine: P.dans(5) });
orphelin.aRevoir.push({ id: 'faux.a', graine: 9, titre: 'Exercice a',
                        matiere: 'mathematiques', boite: 0, prochaine: P.aujourdhui() });
verifier('il ne compte pas dans ce qui est à revoir', Prog.aReviser().length, 1);
verifier('… ni par matière', Prog.aReviser('mathematiques').length, 1);
verifier('… ni dans ce qui attend', Prog.enAttente().length, 0);
verifier('aucune échéance n\'est annoncée pour lui', Prog.prochaineEcheance(), null);
var reprise = Prog.serieDesErreurs(10);
verifier('la série des erreurs ne sert que ce qui se rejoue',
         reprise.map(function (e) { return e.id; }).join(','), 'faux.a');
var jouee = true;
try { reprise.forEach(function (e) { CM2.registre.produire(e.id, e.graine); }); }
catch (e) { jouee = false; }
verifier('… et chaque question de cette série se produit', jouee, true);
verifier('il reste inscrit dans le cahier : on n\'efface pas le passé', orphelin.aRevoir.length, 3);
verifier('une série ordinaire ne le sert pas non plus',
         Prog.choisirSerie('mathematiques', 9).every(function (e) { return e.id !== 'faux.disparu'; }), true);
P.supprimer('Orphelin');

console.log('\nUn cahier abîmé dans la mémoire du navigateur ne fait rien planter');
P.ouvrir('Ancien');
P.actuel().seances = [null, { date: P.aujourdhui(), matiere: 'tout', questions: 4, reussites: 3 }, 12];
verifier('relu, il ne garde que les séances lisibles', P.cahierDe('Ancien').seances.length, 1);
P.supprimer('Ancien');

console.log('\nUn échec d\'écriture est annoncé, pas tu');
var vraiSetItem = contexte.localStorage.setItem;
contexte.localStorage.setItem = function (k, v) {
  if (k === 'cm2.cahiers.v1') throw new Error('QuotaExceededError');
  vraiSetItem(k, v);
};
var refuse = P.importer(paquet({ nom: 'SansPlace' }), true);
verifier('l\'import rapporte l\'échec', refuse.ok, false);
verifier('… en parlant de place', /place/.test(refuse.message), true);
verifier('le cahier n\'est pas resté en mémoire', P.existe('SansPlace'), false);
verifier('la mémoire est toujours déclarée disponible', P.memoireDisponible(), true);
contexte.localStorage.setItem = vraiSetItem;
verifier('l\'écriture rétablie, le même cahier passe', P.importer(paquet({ nom: 'SansPlace' }), true).ok, true);

console.log('\nLes noms réservés de JavaScript sont des noms comme les autres');
['__proto__', 'constructor', 'toString'].forEach(function (nom) {
  var avant = P.liste().length;
  P.ouvrir(nom);
  verifier('« ' + nom + ' » : le cahier existe', P.existe(nom), true);
  verifier('« ' + nom + ' » : il porte son nom', P.actuel().nom, nom);
  verifier('« ' + nom + ' » : il figure dans la liste', P.liste().length, avant + 1);
  verifier('« ' + nom + ' » : les autres objets ne sont pas touchés', ({}).notions, undefined);
  verifier('« ' + nom + ' » : il est bien enregistré',
           Object.keys(JSON.parse(stock['cm2.cahiers.v1']).cahiers).indexOf(nom) !== -1, true);
  P.supprimer(nom);
  verifier('« ' + nom + ' » : il se supprime', P.existe(nom), false);
});
verifier('un générateur nommé « constructor » n\'existe pas', CM2.registre.get('constructor'), undefined);
verifier('une mascotte nommée « constructor » n\'a pas de nom', P.nomAvatar('constructor'), 'mascotte');

console.log('\nUne série peut ne porter que sur un thème');
// Deux sortes factices par thème, rattachées à de vrais sujets du référentiel :
// c'est le sujet qui situe une sorte dans son thème.
[['h1', 'histoire', 'hg.hist.t1.s1'], ['h3', 'histoire', 'hg.hist.t3.s1'],
 ['g1', 'geographie', 'hg.geo.t1.s1'], ['gc', 'geographie', 'hg.geo.reperes.fleuves']]
  .forEach(function (x) {
    CM2.registre.ajouter({
      id: 'faux.' + x[0], matiere: x[1], objectifs: [x[2]], titre: 'Exercice ' + x[0],
      generer: function () { return { enonce: 'Question ' + x[0] + ' ?', type: 'saisie',
                                      bonne_reponse: '1', explication: 'Parce que.' }; }
    });
  });
var M = CM2.matieres;
function idsDe(cle) {
  return Prog.choisirSerie(cle, 12).map(function (e) { return e.id; })
    .filter(function (id, i, t) { return t.indexOf(id) === i; }).sort().join(',');
}
P.ouvrir('Themes');
verifier('l\'histoire entière sert ses deux thèmes', idsDe('histoire'), 'faux.h1,faux.h3');
verifier('la période des guerres ne sert qu\'elle', idsDe(M.cleTheme('histoire', 'hg.hist.t3')), 'faux.h3');
verifier('les cartes ne servent que les cartes', idsDe(M.cleTheme('geographie', 'hg.geo.reperes')), 'faux.gc');
verifier('un thème d\'une autre matière ne sert rien', idsDe(M.cleTheme('histoire', 'hg.geo.reperes')), '');
verifier('un thème inconnu ne sert rien', idsDe(M.cleTheme('histoire', 'hg.hist.t9')), '');
verifier('une matière inconnue ne sert rien', idsDe('chimie'), '');
verifier('le nom d\'un thème le dit', M.selection(M.cleTheme('histoire', 'hg.hist.t3')).nom,
         'Histoire — La France, des guerres mondiales à l\'Union européenne');

console.log('\nL\'ancienne matière « histoire et géographie » reste lisible');
verifier('elle porte son ancien nom', M.selection('histoire_geo').nom, 'Histoire et géographie');
verifier('elle sert l\'histoire et la géographie', idsDe('histoire_geo'), 'faux.g1,faux.gc,faux.h1,faux.h3');
verifier('elle n\'a plus de bouton', M.get('histoire_geo'), null);
// Un exercice raté avant la séparation porte encore « histoire_geo » dans le
// cahier : il revient dans la bonne matière, lue sur sa sorte.
P.actuel().aRevoir.push({ id: 'faux.g1', graine: 3, titre: 'Exercice g1', matiere: 'histoire_geo',
                          boite: 0, prochaine: P.aujourdhui() });
verifier('un raté noté « histoire_geo » revient en géographie', Prog.aReviser('geographie').length, 1);
verifier('… et pas en histoire', Prog.aReviser('histoire').length, 0);
verifier('… ni dans un autre thème de géographie',
         Prog.aReviser(M.cleTheme('geographie', 'hg.geo.reperes')).length, 0);
verifier('… mais bien dans le sien', Prog.aReviser(M.cleTheme('geographie', 'hg.geo.t1')).length, 1);
P.supprimer('Themes');

console.log('\n' + (total - echecs) + ' vérifications réussies sur ' + total + '.');
process.exit(echecs ? 1 : 0);
