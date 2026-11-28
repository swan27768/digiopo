// DigiOpo – Routing Middleware (Vercel Edge)
//
// Palvelinpuolinen maksumuuri: tarkistaa allekirjoitetun lisenssievästeen
// ENNEN kuin suojattu sisältö tarjoillaan. Ilman evästettä pyyntö ohjataan
// liity.html-portille (sivut) tai estetään 401:llä (data).
//
// HUOM: tiedostonimi on middleware.js (EI .mjs) – Vercel tunnistaa middlewaren
// vain .js/.ts-päätteellä.
//
// FAIL-CLOSED: jos LISENSSI_JWT_SECRET puuttuu, suojattu sisältö on KIINNI
// kaikilta ja näytetään huoltosivu (503). Kadonnut tai väärin asetettu muuttuja
// ei siis koskaan avaa sisältöä vahingossa.
//
// HÄTÄKATKAISU: jos muuri rikkoutuu kesken koulupäivän, aseta Verceliin
// MAKSUMUURI_POIS=1 ja tee uusi julkaisu (Redeploy). Sisältö avautuu kaikille,
// mutta salaisuus pysyy, joten opettajan kirjautuminen toimii edelleen.
// Palautus: poista MAKSUMUURI_POIS ja julkaise uudelleen.
//
// Paikallinen kehitys (dev-server.cjs) ei aja tätä tiedostoa lainkaan.

import { next } from '@vercel/functions';
import { tarkistaToken } from './api/_lib/token.js';

export const config = {
  matcher: [
    '/sivut/:path*',
    '/pelit/:path*',
    '/tehtavat/:path*',
    '/robo-peli/:path*',
    '/audio/:path*',
    '/7luokka',
    '/8luokka',
    '/9luokka',
    '/js/osio-data-7lk.js',
    '/js/osio-data-8lk.js',
    '/js/osio-data-8lk-amispolku.js',
    '/js/osio-data-8lk-lukiopolku.js',
    '/js/osio-data-9lk.js',
    '/js/tehtavat.json',
  ],
};

// Pelikohtaiset lukot: näille poluille vaaditaan lisenssin LISÄKSI
// voimassa oleva pelikoodi-eväste (digiopo_peli). Lisää uusia pelejä tähän.
const PELILUKKO = new Set(['/pelit/duuniskaba.html', '/pelit/duuniskaba-tehtavat.json']);

function haeEvaste(req, nimi) {
  const cookie = req.headers.get('cookie') || '';
  for (const osa of cookie.split(';')) {
    const vali = osa.indexOf('=');
    if (vali === -1) continue;
    if (osa.slice(0, vali).trim() === nimi) return osa.slice(vali + 1).trim();
  }
  return null;
}

// Huoltosivu, kun maksumuurin salaisuus puuttuu (fail-closed).
const HUOLTOSIVU = `<!DOCTYPE html>
<html lang="fi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>DigiOpo – huoltokatko</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
    font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f5f3ff;color:#1e1b4b;padding:24px;box-sizing:border-box}
  main{max-width:520px;background:#fff;border:1.5px solid #ddd6fe;border-radius:16px;padding:28px 26px;text-align:center}
  h1{font-size:1.4rem;margin:0 0 10px;color:#5b21b6}
  p{line-height:1.6;margin:0 0 10px}
  .pieni{font-size:.9rem;color:#6b7280}
  a{color:#6d28d9;font-weight:600}
</style>
</head>
<body>
<main>
  <h1>DigiOpo on hetken huollossa</h1>
  <p>Materiaali ei ole juuri nyt käytettävissä. Vika on tiedossa, ja sitä korjataan.</p>
  <p>Kokeile hetken päästä uudelleen.</p>
  <p class="pieni">Opettaja: tarvittaessa ota yhteyttä DigiOpon ylläpitoon.</p>
  <p><a href="/">Etusivulle</a></p>
</main>
</body>
</html>`;

function huoltokatko(url) {
  const otsakkeet = { 'cache-control': 'no-store', 'retry-after': '600' };
  if (url.pathname.startsWith('/js/') || url.pathname.endsWith('.json')) {
    return new Response(JSON.stringify({ ok: false, virhe: 'huoltokatko' }), {
      status: 503,
      headers: { ...otsakkeet, 'content-type': 'application/json; charset=utf-8' },
    });
  }
  return new Response(HUOLTOSIVU, {
    status: 503,
    headers: { ...otsakkeet, 'content-type': 'text/html; charset=utf-8' },
  });
}

export default async function middleware(req) {
  // Hätäkatkaisu: muuri tarkoituksella pois päältä (ks. tiedoston alku).
  if (process.env.MAKSUMUURI_POIS === '1') return next();

  const url = new URL(req.url);
  const secret = process.env.LISENSSI_JWT_SECRET;

  // Fail-closed: ilman salaisuutta suojattu sisältö on kiinni.
  if (!secret) return huoltokatko(url);
  const token = haeEvaste(req, 'digiopo_lisenssi');
  const payload = token ? await tarkistaToken(token, secret) : null;

  if (payload) {
    // Lisenssi kunnossa – tarkista lisäksi pelikohtainen lukko tietyillä poluilla
    if (PELILUKKO.has(url.pathname)) {
      const pelitoken = haeEvaste(req, 'digiopo_peli');
      const pelip = pelitoken ? await tarkistaToken(pelitoken, secret) : null;
      if (!pelip || pelip.typ !== 'peli') {
        // JSON-data: fetch ei hyödy redirectistä → 401 (tehtävät eivät avaudu ilman pelikoodia)
        if (url.pathname.endsWith('.json')) {
          return new Response(JSON.stringify({ ok: false, virhe: 'ei_pelikoodia' }), {
            status: 401,
            headers: { 'content-type': 'application/json; charset=utf-8' },
          });
        }
        const portti = new URL('/sivut/peliportti.html', req.url);
        portti.searchParams.set('redirect', url.pathname + url.search);
        return Response.redirect(portti, 302);
      }
    }
    return next(); // valtuutus kunnossa
  }

  // Data-/JSON-pyynnöt: fetch ei hyödy redirectistä → estetään 401:llä.
  if (url.pathname.startsWith('/js/') || url.pathname.endsWith('.json')) {
    return new Response(JSON.stringify({ ok: false, virhe: 'ei_lisenssia' }), {
      status: 401,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }

  // Sivupyynnöt: ohjaa portille ja muista alkuperäinen osoite.
  const portti = new URL('/liity.html', req.url);
  portti.searchParams.set('redirect', url.pathname + url.search);
  return Response.redirect(portti, 302);
}
