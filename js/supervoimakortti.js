/* Supervoimakortti – 7. luokan opo-tuntien lopuksi annettava onnittelukortti.
 * Yksipuolinen kortti, 4 korttia A4-arkille. Opettaja kirjoittaa nimen ja
 * kolme supervoimaa käsin oppilaan palauttamien tehtävien perusteella.
 * Asetukset (määrä, ryhmä, lukuvuosi) pysyvät vain tämän selaimen localStoragessa.
 */
(function () {
  "use strict";

  /* Väliaikainen kuva: vaihda tähän uuden kuvan polku, kun se on valmis. */
  var KUVA = "../images/vahvuudet_peili.webp";
  var AVAIN = "supervoimakortti.v2";
  var KORTTEJA_ARKILLA = 4;
  var MAKS = 200;

  var tila = { maara: 4, ryhma: "", vuosi: "" };
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, luokka, teksti) {
    var e = document.createElement(tag);
    if (luokka) e.className = luokka;
    if (teksti != null) e.textContent = teksti;
    return e;
  }
  function viiva(luokka) { return el("span", "sk-viiva" + (luokka ? " " + luokka : "")); }

  function tallenna() {
    try { localStorage.setItem(AVAIN, JSON.stringify(tila)); } catch (e) { /* ei tallennusta */ }
  }
  function lataa() {
    try {
      var d = JSON.parse(localStorage.getItem(AVAIN) || "null");
      if (!d) return;
      tila.maara = rajaa(d.maara);
      tila.ryhma = String(d.ryhma || "");
      tila.vuosi = String(d.vuosi || "");
    } catch (e) { /* vioittunut tallenne: oletukset */ }
  }
  function rajaa(n) {
    n = parseInt(n, 10);
    if (!isFinite(n) || n < 1) return 1;
    return Math.min(n, MAKS);
  }

  function kortti() {
    var k = el("article", "sk-kortti");

    var yla = el("div", "sk-yla");
    var kuva = el("div", "sk-kuva");
    var img = document.createElement("img");
    img.src = KUVA; img.alt = ""; img.width = 1448; img.height = 1086;
    kuva.appendChild(img);
    yla.appendChild(kuva);

    var s = el("div", "sk-sisalto");
    s.appendChild(el("p", "sk-merkki", "Supervoimakortti"));
    var otsikko = el("p", "sk-onnittelu");
    otsikko.appendChild(el("span", null, "Onneksi olkoon,"));
    otsikko.appendChild(viiva("sk-viiva--nimi"));
    otsikko.appendChild(el("span", null, "!"));
    s.appendChild(otsikko);
    s.appendChild(el("p", "sk-teksti", "Selvisit yläkoulun ensimmäisestä syksystä! Uusi koulu, uudet opettajat ja loputtomat käytävät – ja silti löysit perille. Ainakin useimmiten."));
    s.appendChild(el("p", "sk-teksti", "Opo-tunneilla huomasit, miten opit parhaiten ja mikä saa sinut innostumaan. Sait vinkkejä yläkoulusta selviytymiseen ja opit tuntemaan itsesi vähän paremmin."));
    yla.appendChild(s);
    k.appendChild(yla);

    var alue = el("div", "sk-voimat-alue");
    alue.appendChild(el("p", "sk-voimat-otsikko", "Kaikki tämä onnistui supervoimiesi ansiosta:"));
    var ul = el("ul", "sk-voimat");
    for (var i = 0; i < 3; i++) { var li = el("li"); li.appendChild(viiva()); ul.appendChild(li); }
    alue.appendChild(ul);
    k.appendChild(alue);

    var ala = ["7. luokka"];
    if (tila.ryhma.trim()) ala.push(tila.ryhma.trim());
    if (tila.vuosi.trim()) ala.push(tila.vuosi.trim());
    k.appendChild(el("p", "sk-ala", ala.join(" · ")));
    return k;
  }

  function piirra() {
    var esi = $("sk-esikatselu"), tul = $("sk-tuloste");
    if (esi) { esi.textContent = ""; esi.appendChild(kortti()); }
    if (tul) {
      tul.textContent = "";
      for (var i = 0; i < tila.maara; i += KORTTEJA_ARKILLA) {
        var arkki = el("div", "sk-arkki");
        for (var j = i; j < Math.min(i + KORTTEJA_ARKILLA, tila.maara); j++) arkki.appendChild(kortti());
        tul.appendChild(arkki);
      }
    }
    if (typeof window.tkoKorttiMerkinnat === "function") window.tkoKorttiMerkinnat();
    var p = $("sk-tulostusohje");
    if (p) {
      var arkit = Math.ceil(tila.maara / KORTTEJA_ARKILLA);
      p.textContent = tila.maara + (tila.maara === 1 ? " kortti, " : " korttia, ") + arkit + (arkit === 1 ? " arkki" : " arkkia") +
        ". Tulosta yksipuolisena ja leikkaa kortit reunaviivoja pitkin.";
    }
  }

  var ajastin = null;
  function muuttui() {
    tallenna();
    clearTimeout(ajastin);
    ajastin = setTimeout(piirra, 150);
  }

  function kaynnista() {
    lataa();
    var maara = $("sk-maara"), ryhma = $("sk-ryhma"), vuosi = $("sk-vuosi");
    if (maara) {
      maara.value = tila.maara;
      maara.addEventListener("input", function () { if (maara.value !== "") { tila.maara = rajaa(maara.value); muuttui(); } });
      maara.addEventListener("change", function () { tila.maara = rajaa(maara.value); maara.value = tila.maara; muuttui(); });
    }
    if (ryhma) { ryhma.value = tila.ryhma; ryhma.addEventListener("input", function () { tila.ryhma = ryhma.value; muuttui(); }); }
    if (vuosi) { vuosi.value = tila.vuosi; vuosi.addEventListener("input", function () { tila.vuosi = vuosi.value; muuttui(); }); }

    var tulosta = $("sk-tulosta");
    if (tulosta) tulosta.addEventListener("click", function () { clearTimeout(ajastin); piirra(); window.print(); });
    window.addEventListener("beforeprint", function () { clearTimeout(ajastin); piirra(); });
    piirra();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", kaynnista);
  else kaynnista();
})();
