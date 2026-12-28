# Sporenzaak

Een spel met acht verzonnen forensische zaken, waarvan twee met drie plekken die samenhangen. Je hebt een beperkt budget, kiest welk onderzoek je laat doen, weegt wat elke uitslag zegt en keurt het rapport. De score gaat over je redenering, niet over wie het deed.

Je kunt ook zelf zaken maken en delen.

*English: a game with eight invented forensic cases, two of them with three linked scenes, and an editor to make and share your own. Choose tests within a budget, weigh the results against two hypotheses and approve the report. Use the English button at the top right.*

<!-- screenshots:start -->
<img src="docs/screenshots/case.png" alt="Een zaak met twee hypothesen, het budget en de sporen" width="1200">
<!-- screenshots:end -->

## Gebruiken

1. Download `Forensic-Case-Game.html` bij [Releases](../../releases/latest).
2. Dubbelklik op het bestand. Het opent in je browser.
3. Kies een zaak, of vul de zaakcode van iemand anders in.

Installeren is niet nodig.

## Wat het kan

- Zes zaken: glas en bloed, alcohol na een ongeluk, brand, een steekpartij, schotresten en een skelet
- Twee grote zaken: drie inbraken in één week, en een lichaam bij een plas. Drie plekken, één budget en drie vragen met eigen hypothesen
- Elke zaak heeft meerdere verlopen. Een zaakcode zoals `3-K7PM` geeft op elke computer hetzelfde verloop, dus je kunt een zaak samen doen
- Monsters raken op, en in de verkeerde volgorde wist het ene onderzoek het spoor voor het andere
- Nabespreking met de berekening per uitslag, de betere onderzoekskeuze en bronnen om verder te lezen
- Je voortgang en beste scores blijven bewaard in je browser
- Zelf zaken maken en als bestand delen

## Zelf een zaak maken

1. Kies onderaan de startpagina *Nieuwe zaak maken*. Je kunt leeg beginnen of met een kopie van een bestaande zaak.
2. Vul het verhaal, de twee hypothesen, de sporen, de onderzoeken met hun kansen en de zinnen voor het rapport in. Het spel laat bij elke uitslag zien welk vak op de meetlat juist is, en noemt wat nog ontbreekt.
3. Klik op *Speel deze zaak* om te testen, en op *Bewaar als bestand* om te delen.
4. De ander opent het bestand met *Zaakbestand openen* of sleept het naar het venster. Met dezelfde zaakcode, zoals `Q8RT-K7PM`, krijgen jullie ook dezelfde uitslagen. De code past alleen bij precies dezelfde versie van de zaak.

De antwoorden staan leesbaar in het bestand. Je eigen zaken staan alleen in je browser, dus een bestand is ook je reservekopie. Een eigen zaak heeft één plek, twee hypothesen, één taal, hoogstens 8 sporen en 12 onderzoeken.

## Hoe de score werkt

| Onderdeel | Punten | Hoe |
| --- | --- | --- |
| Keuze van onderzoek | 30 | de verwachte informatie van jouw keuze, vergeleken met de beste keuze binnen het budget. Berekend zonder de uitslagen, dus geluk telt niet mee |
| Uitslagen wegen | 35 | het juiste vak op de meetlat; één vak ernaast geeft de helft |
| Alles samen wegen | 15 | hetzelfde, voor de vermenigvuldigde verhoudingen; in een grote zaak het gemiddelde over de vragen waarvoor je onderzoek deed |
| Zinnen in het rapport | 20 | vier of zes zinnen: mag dit in het rapport of niet? |

De vakken op de meetlat volgen de waarschijnlijkheidstermen van het NFI ([vakbijlage mitochondriaal DNA, 2025, p. 5](https://www.forensischinstituut.nl/vakbijlage/humaan-mitochondriaal-dna-onderzoek)). Alles boven 100 keer is hier één vak. De [ENFSI-richtlijn](https://roebuckforensics.com.au/wp-content/uploads/2024/07/ENFSI-Guideline.pdf) legt uit waarom een rapport de kans op de bevinding geeft, en niet de kans op de hypothese.

## Internet en updates

Het spel stuurt niets over jou of je antwoorden weg. Het kijkt hoogstens één keer per dag bij GitHub of er een nieuwe versie is; uitzetten kan bij *Uitleg*. Met *Bijwerken* vervangt het zichzelf in Chrome en Edge. In andere browsers download je zo het nieuwe bestand.

## Waar je op moet letten

- Alle zaken, mensen, prijzen en kansen zijn verzonnen. Gebruik de getallen niet in echt werk. De bronnen gaan over het onderwerp, niet over deze getallen.
- Het spel rekent met twee hypothesen en met losse uitslagen. Echte zaken hebben vaak meer verklaringen en meer samenhang.
- Bij twee metingen aan hetzelfde monster telt alleen de sterkste. Dat is een vereenvoudiging.
- Nog niet nagekeken door een docent of forensisch deskundige.
- Getest in Chromium, op computer- en telefoonformaat. Niet getest in Firefox en Safari.

## Voor ontwikkelaars

JavaScript in één HTML-bestand, omdat het spel dan op elke computer opent zonder installatie. Er zijn geen dependencies. `cases.js` bevat de zaken, `packs.js` de grote zaken met meerdere plekken, `game.js` de spelregels, `app.js` het scherm, `own.js` de controle en het bestand van eigen zaken, `editor.js` de zaakmaker en `text.js` de overige teksten. De bestanden die met `kit` beginnen komen uit [tool-starter](https://github.com/svgbml/tool-starter).

```
node --test       # tests
node build.js     # maakt dist/Forensic-Case-Game.html
node look.js      # speelt een zaak in een browser en maakt schermafbeeldingen (heeft Playwright nodig)
```

Een zaak toevoegen aan het spel zelf: zet die achteraan in `CASES`. De tests controleren of de kansen kloppen, of de getallen in de tekst staan en of het budget krap genoeg is. Andere kansen in een bestaande zaak veranderen het verloop van codes die al gedeeld zijn.

Nieuwe versie uitbrengen: verhoog `version` in `tool.js`, schrijf in `RELEASE.md` wat er nieuw is en start bij *Actions* de workflow *Release*. Die maakt de release en zet het programma op de branch `program`, waar de updater kijkt. De updater werkt alleen als de repository openbaar is.
