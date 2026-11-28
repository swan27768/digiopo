/* ============================================================
   DigiOpo – yhteinen PDF-lataus (js/lataa-pdf.js)

   Oppilas lataa vastauksensa PDF:nä omaan Drive-kansioonsa ja palauttaa
   sen Classroomin kautta. Mitään ei tallenneta palvelimelle.

   Käyttö:
     DigiOpoPDF.tekstista(teksti, "tiedosto.pdf", { vari: [15,118,110] })
       .then(function () { ...ladattu... })
       .catch(function () { ...virhe... });

     DigiOpoPDF.lataa({
       otsikko: "Miten minä opin?",
       ala: "9. luokka · TET",
       osiot: [{ otsikko: "Kysymys", teksti: "Vastaus" }, ...]
     }, "tiedosto.pdf", { vari: [...] });

   tekstista() muuttaa tehtävien valmiin tekstikoosteen siistiksi PDF:ksi:
     - ensimmäinen rivi = otsikko, sitä seuraavat rivit ennen ===-viivaa = alaotsikko
     - ISOILLA KIRJAIMILLA kirjoitettu rivi = väliotsikko
     - kaksoispisteeseen päättyvä lyhyt rivi = kysymys (lihavoitu)
     - "Nimi: arvo" -rivit = lihavoitu nimike + arvo
     - ===, --- -viivat = erotinviiva, sisennys säilyy

   Fontti: jsPDF:n Helvetica (latinalaiset kirjaimet, myös å ä ö é ü).
   Jos tekstissä on muita kirjaimia (esim. arabia, venäjä), sivut piirretään
   selaimen omalla fontilla kuvaksi, jotta kaikki kielet näkyvät oikein.
   ============================================================ */
(function (root) {
  "use strict";

  var JSPDF_URL = "/vendor/jspdf/jspdf.umd.min.js";
  var OLETUSVARI = [124, 58, 237];

  /* ── jsPDF:n lataus tarvittaessa ─────────────────────────────────── */
  function lataaJsPDF() {
    return new Promise(function (ok, ei) {
      if (root.jspdf && root.jspdf.jsPDF) { ok(); return; }
      if (typeof document === "undefined") { ei(new Error("jspdf puuttuu")); return; }
      var vanha = document.querySelector("script[data-digiopo-jspdf]") || document.querySelector("script[data-pk-jspdf]");
      if (vanha) {
        vanha.addEventListener("load", function () { ok(); });
        vanha.addEventListener("error", function () { ei(new Error("jspdf-lataus epäonnistui")); });
        return;
      }
      var s = document.createElement("script");
      s.src = JSPDF_URL;
      s.setAttribute("data-digiopo-jspdf", "1");
      s.onload = function () { ok(); };
      s.onerror = function () { ei(new Error("jspdf-lataus epäonnistui")); };
      document.head.appendChild(s);
    });
  }

  /* ── Merkistö ────────────────────────────────────────────────────── */
  // WinAnsi-merkit, jotka Helvetica osaa Latin-1:n lisäksi
  var WINANSI_LISA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
  var KORVAA = {
    "✓": "OK", "✔": "OK", "☑": "OK", "✗": "X", "✘": "X", "❌": "X", "✅": "OK",
    "→": "->", "←": "<-", "⇒": "=>", "★": "*", "☆": "*", "⭐": "*",
    "≥": ">=", "≤": "<=", "≠": "!=", "−": "-", "‐": "-", "‑": "-", "‒": "-",
    " ": " ", " ": " ", " ": " ", "​": "", "﻿": ""
  };
  function onHelvetica(ch) {
    var c = ch.charCodeAt(0);
    return (c >= 32 && c <= 126) || (c >= 160 && c <= 255) || WINANSI_LISA.indexOf(ch) !== -1;
  }
  function onKirjain(ch) {
    try { return /\p{L}/u.test(ch); } catch (e) { return ch.toLowerCase() !== ch.toUpperCase(); }
  }
  // Palauttaa siistityn tekstin. Merkit, joita Helvetica ei osaa ja jotka eivät
  // ole kirjaimia (emojit, kuvakkeet), poistetaan.
  function siistiMerkit(s, pidaKaikkiKirjaimet) {
    var out = "";
    var merkit = Array.from ? Array.from(String(s == null ? "" : s)) : String(s).split("");
    for (var i = 0; i < merkit.length; i++) {
      var ch = merkit[i];
      if (Object.prototype.hasOwnProperty.call(KORVAA, ch)) { out += KORVAA[ch]; continue; }
      if (ch === "\n" || ch === "\t") { out += ch === "\t" ? "    " : ch; continue; }
      if (onHelvetica(ch)) { out += ch; continue; }
      if (pidaKaikkiKirjaimet && (onKirjain(ch) || /[̀-ًͯ-ٟ٠-٩،؛؟۔]/.test(ch))) { out += ch; continue; }
      // muut (emojit, variaatiovalitsimet ym.) pois – samoin perässä oleva väli,
      // jos emoji oli rivin alussa tai välin jälkeen
      if (merkit[i + 1] === " " && (out === "" || /[\s]$/.test(out))) i++;
    }
    return out.replace(/[ ]{2,}(?=\S)/g, function (m, o, koko) {
      // säilytä rivin alun sisennys, tiivistä muualla
      return (o === 0 || koko[o - 1] === "\n") ? m : " ";
    });
  }
  function tarvitseeKuvatilan(teksti) {
    var merkit = Array.from ? Array.from(teksti) : teksti.split("");
    for (var i = 0; i < merkit.length; i++) {
      var ch = merkit[i];
      if (!onHelvetica(ch) && !Object.prototype.hasOwnProperty.call(KORVAA, ch) && onKirjain(ch)) return true;
    }
    return false;
  }
  function onRTL(teksti) { return /[֐-ࣿיִ-﷿ﹰ-﻿]/.test(teksti); }

  /* ── Tekstikoosteen jäsennys lohkoiksi ───────────────────────────── */
  function onViiva(r) { return /^\s*([=\-_*~·.])\1{2,}\s*$/.test(r); }
  function onIsot(r) {
    var k = r.replace(/\([^)]*\)/g, "").replace(/[^\p{L}]/gu, "");
    return k.length >= 4 && k === k.toUpperCase() && k !== k.toLowerCase() && r.trim().length <= 90;
  }
  function jasenna(teksti) {
    var rivit = String(teksti).replace(/\r\n?/g, "\n").split("\n");
    var lohkot = [], i = 0;
    while (i < rivit.length && !rivit[i].trim()) i++;
    var otsikko = i < rivit.length ? rivit[i].trim() : "";
    i++;
    var ala = [];
    // Alaotsikko: rivit ennen ensimmäistä viivaa tai tyhjää riviä (max 3)
    while (i < rivit.length && rivit[i].trim() && !onViiva(rivit[i]) && ala.length < 3) { ala.push(rivit[i].trim()); i++; }
    if (ala.length === 3 && i < rivit.length && rivit[i].trim() && !onViiva(rivit[i])) { i -= 3; ala = []; }
    while (i < rivit.length && (onViiva(rivit[i]) || !rivit[i].trim())) i++;

    var edellinenTyhja = false;
    for (; i < rivit.length; i++) {
      var r = rivit[i].replace(/\s+$/, "");
      if (!r.trim()) { if (!edellinenTyhja && lohkot.length) lohkot.push({ t: "vali" }); edellinenTyhja = true; continue; }
      edellinenTyhja = false;
      if (onViiva(r)) {
        // Otsikon alleviivaus (---) ei tarvitse omaa viivaa
        var ed = lohkot[lohkot.length - 1];
        if (ed && ed.t === "h" && /-/.test(r)) continue;
        lohkot.push({ t: "viiva" });
        continue;
      }
      var sisennys = (r.match(/^ */) || [""])[0].length;
      var s = r.trim();
      if (onIsot(s) && sisennys === 0) { lohkot.push({ t: "h", s: s }); continue; }
      if (/:$/.test(s) && s.length <= 110 && sisennys === 0) { lohkot.push({ t: "kys", s: s }); continue; }
      var kv = s.match(/^([^:]{2,34}):[ ]+(\S.*)$/);
      if (kv && kv[1].length <= 30 && !/[.!?]|\s[–—-]\s/.test(kv[1])) { lohkot.push({ t: "kv", k: kv[1] + ":", v: kv[2], sis: sisennys }); continue; }
      lohkot.push({ t: "p", s: s, sis: sisennys });
    }
    // Poista loppuun jäävät välit/viivat ja tyhjät vali-parit
    while (lohkot.length && (lohkot[lohkot.length - 1].t === "vali" || lohkot[lohkot.length - 1].t === "viiva")) lohkot.pop();
    return { otsikko: otsikko, ala: ala, lohkot: lohkot };
  }

  function rakenteesta(data) {
    var lohkot = [];
    (data.tiedot || []).forEach(function (x) { lohkot.push({ t: "kv", k: x[0] + ":", v: String(x[1]), sis: 0 }); });
    if (data.tiedot && data.tiedot.length) lohkot.push({ t: "viiva" });
    (data.osiot || []).forEach(function (o, n) {
      if (n) lohkot.push({ t: "vali" });
      if (o.otsikko) lohkot.push({ t: "kys", s: o.otsikko });
      var rivit = String(o.teksti == null ? "" : o.teksti).split("\n").filter(function (rr) { return rr.trim(); });
      if (!rivit.length) rivit = [data.tyhja || "(ei vastausta)"];
      rivit.forEach(function (rr) { lohkot.push({ t: "p", s: rr.trim(), sis: 0 }); });
    });
    return { otsikko: data.otsikko || "", ala: data.ala ? [].concat(data.ala) : [], lohkot: lohkot };
  }

  function pvmTanaan() {
    var d = new Date();
    return d.getDate() + "." + (d.getMonth() + 1) + "." + d.getFullYear();
  }

  /* ── Vektoritila: jsPDF + Helvetica ──────────────────────────────── */
  function teeVektori(rak, vari) {
    var doc = new root.jspdf.jsPDF({ unit: "pt", format: "a4" });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    var M = 56, maxW = W - M * 2, ALA = H - 60, y;
    var tumma = [Math.round(vari[0] * 0.55), Math.round(vari[1] * 0.55), Math.round(vari[2] * 0.55)];

    // Otsikkopalkki
    doc.setFont("helvetica", "bold"); doc.setFontSize(20);
    var otsRivit = doc.splitTextToSize(siistiMerkit(rak.otsikko) || "DigiOpo", maxW);
    var palkkiK = 40 + otsRivit.length * 24 + rak.ala.length * 15 + 14;
    doc.setFillColor(vari[0], vari[1], vari[2]); doc.rect(0, 0, W, palkkiK, "F");
    doc.setTextColor(255, 255, 255);
    y = 44;
    doc.text(otsRivit, M, y); y += otsRivit.length * 24 - 4;
    doc.setFont("helvetica", "normal"); doc.setFontSize(11);
    rak.ala.forEach(function (a) { y += 15; doc.text(doc.splitTextToSize(siistiMerkit(a), maxW)[0] || "", M, y); });
    y = palkkiK + 30;

    function uusiSivu(k) { if (y + k > ALA) { doc.addPage(); y = M; } }
    function kirjoita(rivit, x, rivK) {
      for (var i = 0; i < rivit.length; i++) { uusiSivu(rivK); doc.text(rivit[i], x, y); y += rivK; }
    }

    rak.lohkot.forEach(function (b) {
      if (b.t === "vali") { y += 8; return; }
      if (b.t === "viiva") {
        uusiSivu(16); y += 2; doc.setDrawColor(215, 215, 225); doc.setLineWidth(0.8); doc.line(M, y, W - M, y); y += 18; return;
      }
      if (b.t === "h") {
        y += 6; uusiSivu(40);
        doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(vari[0], vari[1], vari[2]);
        kirjoita(doc.splitTextToSize(siistiMerkit(b.s), maxW), M, 17); y += 4; return;
      }
      if (b.t === "kys") {
        uusiSivu(34);
        doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(tumma[0], tumma[1], tumma[2]);
        kirjoita(doc.splitTextToSize(siistiMerkit(b.s), maxW), M, 15); y += 2; return;
      }
      var x = M + Math.min(b.sis || 0, 12) * 4, w = W - M - x;
      if (b.t === "kv") {
        doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.setTextColor(60, 60, 70);
        var k = siistiMerkit(b.k), kw = doc.getTextWidth(k + " ");
        if (kw > w * 0.45) { kirjoita(doc.splitTextToSize(k, w), x, 15); doc.setFont("helvetica", "normal"); doc.setTextColor(30, 30, 30); kirjoita(doc.splitTextToSize(siistiMerkit(b.v), w), x, 15); return; }
        uusiSivu(15); doc.text(k, x, y);
        doc.setFont("helvetica", "normal"); doc.setTextColor(30, 30, 30);
        var vr = doc.splitTextToSize(siistiMerkit(b.v), w - kw);
        doc.text(vr[0] || "", x + kw, y); y += 15;
        if (vr.length > 1) kirjoita(doc.splitTextToSize(vr.slice(1).join(" "), w - kw), x + kw, 15);
        return;
      }
      doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(30, 30, 30);
      kirjoita(doc.splitTextToSize(siistiMerkit(b.s), w), x, 15);
    });

    alatunnisteet(doc, function (d, n, kaikki) {
      d.setFont("helvetica", "normal"); d.setFontSize(8.5); d.setTextColor(140, 140, 150);
      d.text("DigiOpo · " + pvmTanaan(), M, H - 28);
      var t = n + " / " + kaikki; d.text(t, W - M - d.getTextWidth(t), H - 28);
    });
    return doc;
  }

  function alatunnisteet(doc, piirra) {
    var n = doc.internal.getNumberOfPages();
    for (var i = 1; i <= n; i++) { doc.setPage(i); piirra(doc, i, n); }
  }

  /* ── Kuvatila: selaimen fontti canvasille (kaikki kielet) ────────── */
  function teeKuva(rak, vari) {
    var S = 2, W = 595 * S, H = 842 * S, M = 56 * S, ALA = H - 60 * S;
    var rtl = onRTL(rak.otsikko + rak.lohkot.map(function (b) { return (b.s || "") + (b.k || "") + (b.v || ""); }).join(""));
    var FONTTI = 'Roboto, "Noto Sans", Arial, sans-serif';
    var tumma = "rgb(" + Math.round(vari[0] * 0.55) + "," + Math.round(vari[1] * 0.55) + "," + Math.round(vari[2] * 0.55) + ")";
    var sivut = [], c, ctx, y;

    function uusi() {
      c = document.createElement("canvas"); c.width = W; c.height = H;
      ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = "alphabetic";
      if (rtl) { try { ctx.direction = "rtl"; } catch (e) {} ctx.textAlign = "right"; } else ctx.textAlign = "left";
      sivut.push(c); y = M;
    }
    function fontti(koko, liha) { ctx.font = (liha ? "bold " : "") + Math.round(koko * S) + "px " + FONTTI; }
    function kaari(s, w) {
      var sanat = s.split(/\s+/), rivit = [], nyt = "";
      sanat.forEach(function (sana) {
        var koe = nyt ? nyt + " " + sana : sana;
        if (ctx.measureText(koe).width <= w || !nyt) nyt = koe; else { rivit.push(nyt); nyt = sana; }
      });
      if (nyt) rivit.push(nyt);
      return rivit;
    }
    function xKohta(sis) { return rtl ? W - M - sis : M + sis; }
    function kirjoita(s, sis, rivK) {
      var rivit = kaari(s, W - 2 * M - sis);
      rivit.forEach(function (r) { if (y + rivK > ALA) uusi(); ctx.fillText(r, xKohta(sis), y); y += rivK; });
    }

    uusi();
    // Otsikkopalkki
    fontti(20, true);
    var otsR = kaari(siistiMerkit(rak.otsikko, true) || "DigiOpo", W - 2 * M);
    var palkkiK = (40 + otsR.length * 24 + rak.ala.length * 15 + 14) * S;
    ctx.fillStyle = "rgb(" + vari.join(",") + ")"; ctx.fillRect(0, 0, W, palkkiK);
    ctx.fillStyle = "#fff"; y = 44 * S;
    otsR.forEach(function (r) { ctx.fillText(r, xKohta(0), y); y += 24 * S; });
    y -= 4 * S; fontti(11, false);
    rak.ala.forEach(function (a) { y += 15 * S; ctx.fillText(siistiMerkit(a, true), xKohta(0), y); });
    y = palkkiK + 30 * S;

    rak.lohkot.forEach(function (b) {
      if (b.t === "vali") { y += 8 * S; return; }
      if (b.t === "viiva") {
        if (y + 16 * S > ALA) uusi();
        y += 2 * S; ctx.strokeStyle = "#d7d7e1"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke(); y += 18 * S; return;
      }
      if (b.t === "h") { y += 6 * S; if (y + 40 * S > ALA) uusi(); fontti(13, true); ctx.fillStyle = "rgb(" + vari.join(",") + ")"; kirjoita(siistiMerkit(b.s, true), 0, 17 * S); y += 4 * S; return; }
      if (b.t === "kys") { if (y + 34 * S > ALA) uusi(); fontti(11.5, true); ctx.fillStyle = tumma; kirjoita(siistiMerkit(b.s, true), 0, 15 * S); y += 2 * S; return; }
      var sis = Math.min(b.sis || 0, 12) * 4 * S;
      if (b.t === "kv") {
        fontti(11, true); ctx.fillStyle = "rgb(60,60,70)"; kirjoita(siistiMerkit(b.k, true), sis, 15 * S);
        y -= 15 * S; // arvo samalle riville, jos mahtuu
        var kw = ctx.measureText(siistiMerkit(b.k, true) + " ").width;
        fontti(11, false); ctx.fillStyle = "rgb(30,30,30)";
        var v = siistiMerkit(b.v, true);
        if (kw < (W - 2 * M) * 0.45) kirjoita(v, sis + kw, 15 * S);
        else { y += 15 * S; kirjoita(v, sis, 15 * S); }
        return;
      }
      fontti(11, false); ctx.fillStyle = "rgb(30,30,30)"; kirjoita(siistiMerkit(b.s, true), sis, 15 * S);
    });

    var doc = new root.jspdf.jsPDF({ unit: "pt", format: "a4", compress: true });
    sivut.forEach(function (cv, i) {
      // alatunniste
      var g = cv.getContext("2d");
      g.font = Math.round(8.5 * S) + "px " + FONTTI; g.fillStyle = "rgb(140,140,150)";
      g.textAlign = "left"; try { g.direction = "ltr"; } catch (e) {}
      g.fillText("DigiOpo · " + pvmTanaan(), M, H - 28 * S);
      g.textAlign = "right"; g.fillText((i + 1) + " / " + sivut.length, W - M, H - 28 * S);
      if (i) doc.addPage();
      doc.addImage(cv.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 595.28, 841.89);
    });
    return doc;
  }

  /* ── Julkinen rajapinta ──────────────────────────────────────────── */
  function tiedostonimi(nimi) {
    var n = String(nimi || "digiopo").replace(/\.(txt|pdf)$/i, "");
    n = n.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
    return (n || "digiopo") + ".pdf";
  }

  function teeJaTallenna(rak, nimi, asetukset) {
    var vari = (asetukset && asetukset.vari) || OLETUSVARI;
    return lataaJsPDF().then(function () {
      var kaikki = rak.otsikko + "\n" + rak.ala.join("\n") + "\n" +
        rak.lohkot.map(function (b) { return [b.s, b.k, b.v].join(" "); }).join("\n");
      var doc = (typeof document !== "undefined" && tarvitseeKuvatilan(kaikki)) ? teeKuva(rak, vari) : teeVektori(rak, vari);
      var tn = tiedostonimi(nimi);
      if (asetukset && asetukset.palautaDoc) return doc;
      doc.save(tn);
      return tn;
    });
  }

  root.DigiOpoPDF = {
    tekstista: function (teksti, nimi, asetukset) { return teeJaTallenna(jasenna(siistiMerkit(teksti, true)), nimi, asetukset); },
    lataa: function (data, nimi, asetukset) { return teeJaTallenna(rakenteesta(data), nimi, asetukset); },
    _jasenna: jasenna,
    _siisti: siistiMerkit
  };
})(typeof window !== "undefined" ? window : globalThis);
