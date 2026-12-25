# Kartrace

Speel het op https://lukasgys.github.io/kartrace/

Een kartspel in de browser met zeven echte Europese kartcircuits. Je rijdt tegen computerkarts, tegen je eigen beste ronde of met vrienden in een kamer van maximaal zes spelers.

## Zelf draaien

    npm install
    npm run build
    node test/server.mjs 4188

Open daarna http://localhost:4188.

## Hoe het werkt

- `data/circuits.json`: de baanlijnen in meter, uit OpenStreetMap.
- `src/baan.js`: rondt de lijn af en berekent de rijlijn en de snelheid per bocht.
- `src/rijden.js`: het rijgedrag, het tellen van rondes en de computerkarts.
- `src/wereld.js` en `src/karts.js`: alles wat je in 3D ziet.
- `src/kamer.js`: samen spelen. De browsers praten rechtstreeks met elkaar via WebRTC. PeerJS brengt ze alleen in contact.

## Testen

    node test/rijden.mjs           alle circuits, zes computerkarts, drie rondes
    node test/samen.mjs 80 3       drie spelers met 80 ms vertraging
    node test/samen.mjs 200 6      zes spelers met 200 ms vertraging
    node test/toestel.mjs telefoon ook: circuits, toetsen

## Wat niet echt is

De vorm van de banen klopt met de kaart. De breedte (overal 9 meter), de kerbstones, de tribunes en de omgeving zijn nagemaakt, en hoogteverschil zit er niet in. De scherpste bochten zijn iets ruimer gemaakt. De startstreep ligt op het langste rechte stuk en kan dus anders liggen dan in het echt.

Baanvormen: © OpenStreetMap-bijdragers, [ODbL](https://www.openstreetmap.org/copyright). Lettertype: Archivo, SIL Open Font License.
