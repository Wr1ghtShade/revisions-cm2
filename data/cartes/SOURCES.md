# Sources des cartes

Les fonds de carte de `app/cartes-donnees.js` sont **générés** à partir des
fichiers ci-dessous par `tests/generer-cartes.js`. Aucun tracé n'est dessiné à
la main : le script projette, découpe et simplifie, rien d'autre.

Ces fichiers ne sont pas dans le dépôt (40 Mo). Pour refaire les cartes, les
télécharger dans un même dossier, sous le nom indiqué. Le script vérifie leur
empreinte SHA-256 et refuse de travailler sur un fichier qui ne correspond pas.
Les adresses pointent sur un commit précis des deux dépôts, pas sur leur
branche principale, pour que le fichier téléchargé reste le même.

| Fichier | Taille | Adresse | SHA-256 |
|---|---|---|---|
| `fr-regions.geojson` | 1.5 Mo | https://raw.githubusercontent.com/gregoiredavid/france-geojson/5d34ee6d0140c29f785fdb047d9329f1aab58833/regions.geojson | `9926de430f26c60c70682be8df947ca037aaf023d7b37d0aabd984e9ffcd9f87` |
| `ne_10m_admin_0_countries.geojson` | 13.3 Mo | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_admin_0_countries.geojson | `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255` |
| `ne_50m_admin_0_countries.geojson` | 3.1 Mo | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_50m_admin_0_countries.geojson | `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb` |
| `ne_110m_admin_0_countries.geojson` | 0.8 Mo | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_110m_admin_0_countries.geojson | `6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f` |
| `ne_10m_geography_regions_polys.geojson` | 5.6 Mo | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_geography_regions_polys.geojson | `b7b26e50ea917d3696aec87f932def2bf5f890f5770e441d59c162c6f4c92a77` |
| `ne_10m_geography_marine_polys.geojson` | 1.7 Mo | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_geography_marine_polys.geojson | `53f865e8ffa966cdd402145c82c5cd14ee7ce974cd0eb9a3f59f03a4cfd2d66c` |
| `ne_50m_geography_marine_polys.geojson` | 1.2 Mo | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_50m_geography_marine_polys.geojson | `6fe58083e0cc5c7fad9e396970e28a8580bbd8770cfa4d1d7b5a34423e912f97` |
| `ne_10m_rivers_lake_centerlines.geojson` | 7.3 Mo | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_rivers_lake_centerlines.geojson | `bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a` |
| `ne_10m_populated_places_simple.geojson` | 4.9 Mo | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_populated_places_simple.geojson | `fd3fa867a320cbd5c5b6bb5bc550afeec2939fb2cef688e508007282a55ac42f` |

Les empreintes sont aussi dans `empreintes.json`, que le script lit.

## Licences

- **Natural Earth** (`ne_*`) : domaine public. « All versions of Natural Earth
  raster + vector map data found on this website are in the public domain. »
  <https://www.naturalearthdata.com/about/terms-of-use/>
- **Régions de France** (`fr-regions.geojson`) : dépôt france-geojson de
  Grégoire David, tiré d'Admin Express de l'IGN, sous Licence Ouverte 2.0
  (Etalab).

## Ce qui vient d'ailleurs

- **Les repères eux-mêmes** (quels massifs, quels fleuves, quels pays…) sont
  listés dans `data/referentiel/histoire-geo-cm2.json`, bloc
  `reperes_geographiques`, avec la source de chacun.
- **Les chefs-lieux de région** viennent du code officiel géographique de
  l'INSEE au 1er janvier 2026 ; seule leur position sur la carte vient de
  Natural Earth.
- **Les embouchures** de la Seine, de la Loire, de la Garonne et du Rhône sont
  des points relevés à quelques kilomètres près. Natural Earth arrête certains
  fleuves à l'entrée de l'estuaire : ces points servent seulement à prolonger
  le trait jusqu'à la côte. Le script refuse un prolongement de plus de 60 km.
- **Les continents** sont regroupés d'après le champ `CONTINENT` de Natural
  Earth, avec deux corrections : la Russie est partagée à 60° est (l'Oural), et
  les morceaux de pays éloignés de leur continent (la Guyane, par exemple) sont
  rangés d'après leur position.

## Refaire les cartes

```bash
npm install --prefix /tmp/outils mapshaper@0.6.121
node tests/generer-cartes.js --sources /chemin/des/fichiers \
     --mapshaper /tmp/outils/node_modules/mapshaper
```
