# ⛩️ Dojo Arcade

Modulární portál denních výzev a 2D arkádových miniher (CZ / EN) navržený přímo pro **GitHub Pages** bez backendu — s regionálním filtrem vlajek (Japonsko / Itálie).

## Japonská kolekce
1. **🍔🏹 Burger Shot** — Současná samurajská dělostřelba na kopcích pod Mt. Fuji se sakurami (3 úrovně + Denní duel + Nekonečný režim). Hovězí burger (LMB), rozpadající se kuřecí burger na žemli/strips/salát (RMB) a neutralizace projektilů ve vzduchu.
2. **⚔️🥊 1-Hit Dojo** — Taktická 2D bojovka na 1 zásah (Light > Heavy > Block > Parry) se 7 arénami a Denním Gauntletem.
3. **🏐🥋 Beach Dojo** — 1v1 plážový volejbal se smeč-kopy, dashem, Ki speciály a adaptivní AI na 6 plážích + Denní Boss.

## Italská kolekce
4. **🛵🍕 Vespa Pizza Express** — Rozvážka horké pizzy na červené Vespě Neapolí, Amalfi i Římem s wheelie turbem a házením pizzy zákazníkům (3 úrovně + Denní rozvážka + Endless).
5. **🐟⚓ Mercato del Pesce** — Benátský/sicilský rybí trh: chytání čerstvých ryb podle objednávek Nonny a šéfkuchařů, zlatý tuňák, staré boty a inkoust chobotnic (3 úrovně + Denní úlovek + Endless).
6. **🏛️⚔️ Arena Roma: Gladiátor** — Top-down arénový souboj v Koloseu proti vlnám gladiátorů (meč, oštep, Shield Bash odrážející šípy, pasti v písku a dary císaře při 100 % přízně davu).

Před spuštěním každé hry se automaticky zobrazí stručný návod a ovládání (CZ / EN).

## Lokální spuštění
```bash
npm install
npm run dev
```

## Testy a build
```bash
npm test
npm run build
```

## Nasazení na GitHub Pages
1. Nahraj repozitář na GitHub (větev `main`).
2. V repozitáři otevři **Settings → Pages → Build and deployment → Source** a vyber **GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` při každém pushi automaticky spustí `npm test`, `npm run build` a publikuje `dist/`.
