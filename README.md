# HLS přehrávač pro Samsung TV

<img src="tv/logo.svg" alt="" width="96" align="right">

Přehrávač živých přenosů pro Samsung Smart TV s Tizenem 3.0.
Při prvním spuštění zadáte adresu playlistu `.m3u8`. Příště se přenos
otevře automaticky na celé obrazovce. Televize se připojuje přímo ke zdroji,
počítač může být vypnutý.

Jde o nezávislý, neoficiální projekt bez vazby na společnost Samsung,
projekt Rezidence Rybářka nebo poskytovatele přenosů. Veřejná verze
neobsahuje žádný přednastavený přenos. Používejte pouze zdroje, k jejichž
přehrávání máte oprávnění, a respektujte podmínky jejich provozovatelů.

## Sestavení

V kořeni projektu s Node.js 24 a npm spusťte

```sh
npm ci
npm test
npm run build
```

Výstupem je nepodepsaný soubor `dist/RybarkaTV.wgt` bez adresy přenosu,
i když máte vyplněný soubor `.env.local`. Podpis a instalace na TV jsou
samostatné kroky, například pomocí [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung/wiki/FAQ).

## Adresa přenosu

1. Při prvním spuštění se otevře nastavení. Později ho otevřete šipkou **→**.
2. Na [klávesnici TV](https://developer.samsung.com/smarttv/develop/guides/user-interaction/keyboardime.html)
   zadejte celou adresu HTTP nebo HTTPS s cestou končící na `.m3u8`.
   Může obsahovat port a parametry za `?`. Upřednostněte HTTPS.
3. Na klávesnici vyberte **Hotovo**. Potvrďte **Uložit a přehrát**.
   Šipka **↑** vás vrátí do pole, šipky **← →** vybírají mezi tlačítky.

Celá adresa včetně případných tokenů se ukládá do `localStorage` na TV
a v nastavení je viditelná. [Odinstalací aplikace se smaže](https://developer.samsung.com/smarttv/develop/faq/data-and-file-handling.html).
Změna adresy nevyžaduje novou instalaci.

### Volitelná výchozí adresa pro vlastní TV

Pokud chcete vynechat psaní na televizi, zkopírujte [`.env.example`](.env.example)
do `.env.local` v kořeni projektu, nastavte vlastní `STREAM_URL` a spusťte

```sh
npm run build:local
```

**Soubor `dist/local/RybarkaTV.wgt` obsahuje adresu v čitelné podobě.**
Nesdílejte ho ani soubor `.env.local`. Oba Git standardně ignoruje.
Adresa dříve uložená na TV má přednost. Pro návrat k výchozí adrese
zvolte v nastavení **Původní adresa** a poté **Uložit a přehrát**.

## Ovládání

| Tlačítko | Funkce |
| --- | --- |
| OK | Znovu otevře přenos ve stejném přehrávači. |
| ← | Přepne mezi Samsung AVPlay a hls.js, pokud jsou oba dostupné. |
| → | Otevře nastavení adresy i při chybě připojení. |
| ↑ | Zobrazí nebo skryje jméno přehrávače a poslední chybu. |
| ↓ | Zapne nebo vypne zvuk v hls.js, který začíná ztlumený. AVPlay využívá hlasitost TV. |
| Zpět | Zavře nastavení bez uložení nebo ukončí aplikaci. |

## Přehrávání a testy

První volbou je Samsung AVPlay. Pokud se přenos do 30 sekund nespustí,
čas videa se 25 sekund nepohne nebo přehrávač ohlásí chybu či konec,
aplikace přenos znovu otevře. Pokud může, automaticky zkusí druhý
přehrávač. Mezi pokusy čeká nejvýše 30 sekund.

Testy v Node.js simulují rozhraní TV a kontrolují obsah balíčků bez
připojení ke streamu. Na modelu UE55MU6172 s Tizenem 3.0 jsme v původní
verzi ověřili přehrávání Full HD v AVPlay a uložení adresy po restartu.
Oba přehrávače závisejí na [podporovaných formátech televizoru](https://developer.samsung.com/smarttv/develop/specifications/media-specifications/2017-tv-video-specifications.html).

## Licence

Vlastní kód, dokumentace a grafika projektu jsou dostupné pod [licencí MIT](LICENSE).
Součástí WGT je také [hls.js](https://github.com/video-dev/hls.js) s jeho
autorskými údaji a [licencí Apache 2.0](tv/Apache-2.0.txt).
[fflate](https://github.com/101arrowz/fflate) (MIT) se používá pouze při sestavení.
Licence projektu se nevztahuje na obsah přenosů ani na ochranné známky třetích stran.
