/* Les matières — table unique.

   Tout ce qui énumère les matières en découle : les libellés du tableau et des
   fiches, le code lettre des références de fiche, le motif qui relit ces
   références, la phrase de la fenêtre « à propos » et les compteurs de
   l'accueil.

   Avant cette table, les mêmes énumérations vivaient à sept endroits. Deux
   fois, une matière ajoutée à l'un et oubliée dans un autre a produit un défaut
   silencieux : une lettre « R » présente dans la table des codes mais absente
   du motif de relecture laissait imprimer des fiches dont la référence ne
   ramenait plus rien.

   Ce qui reste écrit en dur dans index.html — les boutons de matière et les
   jetons de compteurs — est confronté à cette table par tests/verifier.js :
   une matière ajoutée ici sans son bouton fait échouer les contrôles.

   Champs :
     id       l'identifiant porté par les générateurs (spec.matiere)
     code     une lettre, dans la référence d'une fiche (« 21I3V9-R30 »)
     nom      titre du tableau pendant une série
     nomFiche titre d'une fiche imprimée (l'EMC s'y appelle « Vivre en
              république », comme sur son bouton)
     phrase   complément dans la fenêtre « à propos » (« 114 en … »)
     compteur id du jeton de l'accueil qui affiche le nombre d'exercices

   Depuis la version 1.13.00, l'histoire et la géographie sont deux matières.
   L'ancienne matière commune, « histoire_geo », reste lisible (ANCIENNES) :
   des cahiers enregistrés avant la séparation la portent encore — dans une
   série en cours, par exemple. Elle n'a plus de bouton et plus aucun
   générateur. La lettre H, qui la désignait sur les fiches, désigne
   maintenant l'histoire. */
(function (CM2) {
  'use strict';

  var LISTE = [
    { id: 'mathematiques', code: 'M', nom: 'Mathématiques',
      nomFiche: 'Mathématiques', phrase: 'en mathématiques', compteur: 'compte-maths' },
    { id: 'francais', code: 'F', nom: 'Français',
      nomFiche: 'Français', phrase: 'en français', compteur: 'compte-francais' },
    { id: 'sciences', code: 'S', nom: 'Sciences et technologie',
      nomFiche: 'Sciences et technologie', phrase: 'en sciences et technologie',
      compteur: 'compte-sciences' },
    { id: 'histoire', code: 'H', nom: 'Histoire',
      nomFiche: 'Histoire', phrase: 'en histoire', compteur: 'compte-histoire' },
    { id: 'geographie', code: 'G', nom: 'Géographie',
      nomFiche: 'Géographie', phrase: 'en géographie', compteur: 'compte-geographie' },
    { id: 'numerique', code: 'N', nom: 'Le numérique',
      nomFiche: 'Le numérique', phrase: 'en numérique', compteur: 'compte-numerique' },
    { id: 'emc', code: 'C', nom: 'Enseignement moral et civique',
      nomFiche: 'Vivre en république', phrase: 'en enseignement moral et civique',
      compteur: 'compte-emc' },
    { id: 'revisions', code: 'R', nom: 'Révisions',
      nomFiche: 'Révisions', phrase: 'en révisions', compteur: 'compte-revisions' }
  ];

  /* « Toutes les matières » n'est pas une matière — aucun générateur ne la
     porte — mais elle se choisit, s'imprime et se relit comme les autres. */
  var TOUT = { id: 'tout', code: 'T', nom: 'Toutes les matières',
               nomFiche: 'Toutes les matières' };

  // Sans prototype : un identifiant venu d'un cahier importé (« constructor »)
  // ne doit pas remonter jusqu'à Object.prototype et passer pour une matière.
  var parId = Object.create(null), parCode = Object.create(null);
  LISTE.concat([TOUT]).forEach(function (m) {
    if (parId[m.id]) throw new Error('matières : identifiant en double « ' + m.id + ' »');
    if (parCode[m.code]) throw new Error('matières : code en double « ' + m.code + ' »');
    if (!/^[A-Z]$/.test(m.code)) throw new Error('matières : code invalide « ' + m.code + ' »');
    parId[m.id] = m;
    parCode[m.code] = m;
  });

  /* Les matières d'avant une réorganisation : elles ne se choisissent plus,
     mais un cahier peut encore les nommer. Chacune dit ce qu'elle recouvre. */
  var ANCIENNES = Object.create(null);
  ANCIENNES.histoire_geo = { id: 'histoire_geo', nom: 'Histoire et géographie',
                             matieres: ['histoire', 'geographie'] };

  /* Le séparateur d'une sélection « matière/thème » : « histoire/hg.hist.t3 ».
     Il n'apparaît dans aucun identifiant de matière ni de domaine. */
  var SEP = '/';

  /** Ce qu'une série doit contenir, d'après la clef qui l'a lancée :
        « tout », une matière, une ancienne matière, ou une matière suivie
        d'un de ses thèmes (un sous-domaine du programme).
      Renvoie { cle, matieres: [ids] ou null pour toutes, theme: id ou null,
      nom }, ou null pour une clef qui ne désigne rien — elle vient peut-être
      d'un cahier importé. */
  function selection(cle) {
    if (typeof cle !== 'string') return null;
    if (cle === TOUT.id) return { cle: cle, matieres: null, theme: null, nom: TOUT.nom };
    var ancienne = ANCIENNES[cle];
    if (ancienne) {
      return { cle: cle, matieres: ancienne.matieres.slice(), theme: null, nom: ancienne.nom };
    }
    var i = cle.indexOf(SEP);
    var id = i === -1 ? cle : cle.slice(0, i);
    var m = parId[id];
    if (!m || m === TOUT) return null;
    if (i === -1) return { cle: cle, matieres: [id], theme: null, nom: m.nom };

    // Le thème doit être un sous-domaine de cette matière-là : les domaines
    // sont chargés après ce fichier, on les consulte donc au moment de l'appel.
    var theme = cle.slice(i + 1);
    var sd = CM2.domaines && CM2.domaines.sousDomaines(id).filter(function (x) {
      return x.id === theme;
    })[0];
    if (!sd) return null;
    return { cle: cle, matieres: [id], theme: theme, nom: m.nom + ' — ' + sd.nom };
  }

  /** Le générateur appartient-il à la sélection ? */
  function retient(sel, spec) {
    if (!sel || !spec) return false;
    if (sel.matieres && sel.matieres.indexOf(spec.matiere) === -1) return false;
    if (!sel.theme) return true;
    var sd = CM2.domaines.sousDomaineDe(spec.objectifs[0]);
    return !!sd && sd.id === sel.theme;
  }

  CM2.matieres = {
    /** Les vraies matières, dans l'ordre des boutons (sans « tout »). */
    liste: LISTE,
    tout: TOUT,
    /** Une matière ou « tout » par son identifiant, sinon null. */
    get: function (id) { return parId[id] || null; },
    /** Une matière ou « tout » par son code lettre, sinon null. */
    depuisCode: function (code) { return parCode[code] || null; },
    /** Toutes les lettres reconnues, « tout » compris : « MFSHGNCRT ». */
    codes: function () { return Object.keys(parCode).join(''); },
    /** Une ancienne matière par son identifiant, sinon null. */
    ancienne: function (id) { return ANCIENNES[id] || null; },
    selection: selection,
    retient: retient,
    /** La clef qui choisit un thème d'une matière : « histoire/hg.hist.t3 ». */
    cleTheme: function (matiere, theme) { return matiere + SEP + theme; }
  };
})(window.CM2 = window.CM2 || {});
