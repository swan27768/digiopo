# 09 – Ylläpitorutiinit

Mitä järjestelmä tekee itsestään, mitä sinun pitää tehdä, ja mistä näet onko
kaikki kunnossa.

---

## 0. Lukuvuoden ylläpitorytmi – yhteenveto

### Mitä järjestelmä tekee itsestään

| Milloin | Mitä |
|---|---|
| Joka yö 09:00 | Laitepiikin tarkistus – hälytys jos koodilla yli 50 uutta laitetta vrk:ssa |
| Joka yö 10:00 | Virhekooste edellisen vuorokauden API-virheistä |
| 1. ja 15. päivä 03:00 | **Rutiinisiivous** |
| 1.8. klo 04:00 | **Suursiivous** – lukuvuoden vaihde |

Sähköpostia tulee vain jos on jotain kerrottavaa. Hiljaisuus tarkoittaa että
kaikki on kunnossa – mutta myös sitä, ettet huomaa jos sähköpostit lakkaavat
toimimasta. Siksi virhelokien viikkotarkistus on listalla.

### Rutiinisiivous – 2× kuussa

| Mitä poistetaan | Raja |
|---|---|
| Menneet kalenteritapahtumat | heti kun päivä on ohi |
| API-virhelokit | 90 pv |
| Hyväksymättä jääneet oppilastyöt | 30 pv |
| Pelien tulostaulurivit | 3 kk |
| Koskemattomat opetusryhmät | 24 kk |
| Kirjautumislokit | 12 kk |
| Massaviestilokit | 24 kk |
| **Päättyneen asiakkuuden tiedot** | 6 kk viimeisestä voimassa olleesta lisenssistä |

### Suursiivous – 1.8.

Tekee ensin rutiinisiivouksen, sitten lukuvuoden vaihteen työt:

- **luokkataulut tyhjiksi** (fake-insta, maailma-taulu) – myös hyväksytyt
- **pelien tulostaulut nollataan**
- käyntidata yli 12 kk
- laiteseuranta yli 12 kk

### Mitä jatkavalle koululle jää

| Säilyy | Poistuu |
|---|---|
| Opetusryhmät | Oppilastyöt |
| Osiojärjestykset | Pelien tulostaulut |
| Tulevat kalenteritapahtumat | Menneet kalenteritapahtumat |
| Lisenssirivit (myyntihistoria) | Vanhan koodin laiteseuranta |

Opettaja säilyttää siis työnsä, oppilaat aloittavat puhtaalta pöydältä.

### Mitä sinun on tehtävä itse

| Milloin | Mitä | Missä |
|---|---|---|
| Viikoittain | Tietokannan varmuuskopio | `varmuuskopio.command` |
| Viikoittain | Virhelokit | Paneeli → Vikatilanteet |
| Kuukausittain | Koodin varmuuskopio | GitHub → Download ZIP |
| Kuukausittain | Pian vanhenevat lisenssit | Paneeli → Live-tilastot |
| Kuukausittain | Maksamattomat tilaukset | Paneeli → Odottaa maksua |
| 6 kk välein | Avainten vaihto | Vercel + Supabase |
| Elokuussa | Lukuvuoden aloitustarkistus | Ks. kohta 4 |

Muistutukset ja niiden tila löytyvät hallintapaneelin **Ylläpitorytmi**-osiosta.

---

## 1. Hallintapaneeli

Osoitteessa **digiopo.fi/admin-paneeli.html** (markkinointisivustolla, eri
projekti). Se kutsuu `app.digiopo.fi`-rajapintoja `x-admin-key`-otsakkeella,
jonka arvo on `ADMIN_DASHBOARD_KEY`.

| Näkymä | Rajapinta | Sisältö |
|---|---|---|
| Tilastot | `/api/admin-tilastot` | Lisenssit, käyntimäärät, viimeisimmät virheet, Vercelin julkaisutila |
| Massaviesti | `/api/admin-viesti` | Tiedote lisenssinhaltijoille |
| Ryhmät | `/api/jarjestys` | Opetusryhmien hallinta |

Tärkein osa on **Vikatilanteet**, joka näyttää `api_virheet`-taulun tuoreimmat
rivit. Se on ainoa paikka, jossa palvelinvirheet näkyvät ilman että kaivaa
tietokantaa.

---

## 2. Automaattiset ajot

### Vercel Cron (`vercel.json`)

| Ajo | Aika (UTC) | Suomen aikaa | Tekee |
|---|---|---|---|
| `/api/tarkista-kirjaukset` | 06:00 | 09:00 | Kirjautumispiikki (yli 50/h) ja lisenssien ylikäyttö |
| `/api/tarkista-virheet` | 07:00 | 10:00 | Kooste edellisen vuorokauden API-virheistä |

Molemmat lähettävät sähköpostia vain jos on jotain kerrottavaa. **Hiljaisuus
tarkoittaa että kaikki on kunnossa** – mutta myös sitä, ettet huomaa jos
sähköpostit lakkaavat toimimasta.

Hobby-taso sallii enintään kaksi cron-ajoa päivässä, ja molemmat ovat
käytössä. Uusi ajastettu tehtävä on siis tehtävä Supabasen pg_cronilla.

### Supabase pg_cron (`supabase_siivous_cron.sql`)

Pyörii tietokannan sisällä eikä kuluta Vercelin funktiokiintiötä.

| Ajo | Aika | Tekee |
|---|---|---|
| `digiopo_rutiinisiivous` | 1. ja 15. päivä klo 03:00 | Kevyt siivous |
| `digiopo_suursiivous` | 1.8. klo 04:00 | Lukuvuoden vaihto |

**Rutiinisiivous poistaa:**

- menneet `lukuvuosi_tapahtumat`
- yli 90 vrk vanhat `api_virheet`
- yli 30 vrk hyväksymättä jääneet oppilastyöt (`maailma_ratkaisut`,
  `fake_insta_profiilit`, tila `odottaa`)
- yli 3 kk vanhat pelitulokset
- yli 24 kk koskemattomat `opetusryhmat` (lisätty 19.7.2026)
- yli 12 kk vanhat `lisenssi_kirjaukset` (lisätty 19.7.2026)
- yli 24 kk vanhat `admin_viestit` (lisätty 19.7.2026)

⚠️ **Opetusryhmän poisto vie mukanaan järjestykset ja lukuvuosikalenterin**
(cascade). "Koskematon" lasketaan kolmesta aikaleimasta – ryhmä, järjestykset
ja kalenteritapahtumat – koska opettaja voi päivittää järjestystä muuttamatta
itse ryhmää. Pelkkä käyttö ei kuitenkaan päivitä mitään aikaleimaa, joten 24 kk
on tarkoituksella pitkä raja. Älä lyhennä sitä harkitsematta.

**Suursiivous** tekee edellisen ja lisäksi:

- **nollaa pelien tulostaulut kokonaan** – tuore kilpailu uudelle lukuvuodelle
- **tyhjentää luokkataulut** (`fake_insta_profiilit`, `maailma_ratkaisut`)
- poistaa yli 12 kk vanhan `page_views`-raakadatan
- poistaa yli 12 kk käyttämättömät `lisenssi_laitteet`-rivit

### ⚠️ Kaksi kohtaa, joista opettajille on kerrottava

**Hyväksymättä jääneet työt poistuvat 30 päivässä.** Jos opettaja ei moderoi
oppilaiden töitä ennen sitä, ne katoavat ilman ilmoitusta.

**Luokkataulut tyhjenevät 1.8.** Myös hyväksytyt työt. Uusi lukuvuosi alkaa
puhtaalta taululta – sama periaate kuin pelien tulostauluilla. Jos opettaja
haluaa säilyttää hyviä esimerkkejä, ne on otettava talteen ennen elokuuta
(kuvakaappaus tai tuloste).

Tykkäysten dedupe-taulut tyhjenevät automaattisesti cascade-säännöllä, joten
niitä ei tarvitse käsitellä erikseen.

### Päättyneen asiakkuuden tiedot

Kun koulun lisenssi vanhenee eikä sitä uusita, rutiinisiivous poistaa koulun
tiedot **6 kuukauden kuluttua**:

- oppilastyöt (`fake_insta_profiilit`, `maailma_ratkaisut`)
- opetusryhmät ja niiden järjestykset sekä aikataulut (cascade)
- laiteseuranta (`lisenssi_laitteet`)

**Lisenssirivi säilyy.** Se on myyntihistoriaa ja tarvitaan uusintamyyntiin.

⚠️ **Ehto katsoo voimassaoloa, ei rivin olemassaoloa.** Tämä on olennaista:
vanhentunut lisenssi jää tauluun, joten ehto "lisenssiriviä ei ole" ei
täyttyisi koskaan eivätkä tiedot poistuisi. Kriteeri on siksi *ei yhtään
aktiivista lisenssiä, joka olisi ollut voimassa viimeisen 6 kk aikana*.

| Tilanne | Tiedot |
|---|---|
| Lisenssi voimassa | säilyvät |
| Vanheni alle 6 kk sitten | säilyvät |
| Vanheni yli 6 kk sitten | **poistuvat** |
| `aktiivinen = false` yli 6 kk | **poistuvat** |
| Vanha ja uusi lisenssi, uusi voimassa | säilyvät |

Armonaika kattaa kaksi tilannetta: koulu uusii myöhässä (budjettikausi,
kesäloma), tai lisenssi poistetaan ja luodaan uudelleen korjauksen vuoksi.
Kumpikaan ei saa pyyhkiä luokan töitä.

Jos haluat poistaa koulun tiedot **heti**, käytä
`supabase_koulun_siivous.sql`-tiedoston funktioita:

```sql
select * from koulun_tiedot('Koulun nimi');   -- katso ensin
select * from poista_koulu('Koulun nimi');    -- poista kaikki
select * from oppilastyot_ilman_lisenssia;    -- listaa orvot
```

Tarkista ajastukset:

```sql
select jobname, schedule, active from cron.job;
```

---

### Pelien tulostaulujen tyhjennys käsin

Tulostaulut tyhjenevät itsestään vain suursiivouksessa (1.8.). Jos taulu pitää
tyhjentää muulloin (uusi luokka, testidata, vanhat oikeat nimet), tee se käsin.

| Peli | Taulu | Tyhjennys |
|---|---|---|
| Tiedon temppeli | `tiedontemppeli_tulostaulu` | SQL Editor |
| AmmattiSet | `ammattiset_tulostaulu` | SQL Editor tai API |

⚠️ **Poisto on pysyvä.** Ota halutessasi ensin varmuuskopio: Supabase →
Table Editor → taulu → Export CSV.

**SQL Editor (toimii molemmille):** Supabase → SQL Editor.

```sql
-- Tarkista rivimäärät (vapaaehtoinen)
select count(*) from tiedontemppeli_tulostaulu;
select count(*) from ammattiset_tulostaulu;

-- Tyhjennä
delete from tiedontemppeli_tulostaulu;   -- Tiedon temppeli
delete from ammattiset_tulostaulu;       -- AmmattiSet

-- Varmista (pitäisi olla 0)
select count(*) from tiedontemppeli_tulostaulu;
select count(*) from ammattiset_tulostaulu;
```

Tiedon temppelille on myös valmis tiedosto `supabase_tyhjenna_tiedontemppeli.sql`.

**AmmattiSet API:n kautta:** `api/ammattiset.js` tukee opettajan
tyhjennystoimintoa. Se kutsuu tietokannan funktiota
`ammattiset_tyhjenna_tulostaulu()` ja vaatii ympäristömuuttujan
`AMMATTISET_ADMIN_KEY` arvon:

```
POST /api/ammattiset
{ "toiminto": "tyhjenna_tulostaulu", "admin_key": "<AMMATTISET_ADMIN_KEY>" }
```

Tiedon temppelillä ei ole vastaavaa API-toimintoa. Pelien sivuilla ei ole
tyhjennyspainiketta näille kahdelle pelille. (Duuniskaba on poikkeus: siinä on
opettajan salasanalla toimiva "Tyhjennä tulostaulu" -painike.)

## 3. Hälytykset

| Hälytys | Laukeaa | Lähde |
|---|---|---|
| Laitepiikki | yli 50 uutta laitetta / koodi / vrk | `lisenssi_laitteet` |
| Lisenssien ylikäyttö | 30 pv laitteita enemmän kuin `paikat` | `lisenssi_kaytto` |
| Virhekooste | uusia rivejä `api_virheet`-taulussa | `api_virheet` |

> **Korjattu 19.7.2026.** Laitepiikki oli aiemmin "kirjautumispiikki" ja luki
> `lisenssi_kirjaukset`-taulua, johon **mikään ei koskaan kirjoittanut** –
> hälytys ei siis voinut laueta kertaakaan. Laiteseuranta oli korvannut
> kirjautumislokin, mutta lukupuoli jäi osoittamaan vanhaan tauluun.
>
> Samalla ikkuna muuttui tunnista vuorokauteen. Cron ajetaan kerran päivässä,
> joten tunnin ikkuna näytti aina samaa kellonaikaa (08–09 Suomen aikaa) eli
> täsmälleen koulujen aloitushetkeä. Vuorokausi kattaa koko välin edellisestä
> ajosta.
>
> Laitetunniste on deduplikoitu, joten sivua päivittävä oppilas ei näy
> piikkinä – vuotanut koodi näkyy.

Sähköpostit lähtevät **vain jos sekä `RESEND_API_KEY` että `ADMIN_EMAIL` on
asetettu.** Toisen puuttuminen sammuttaa ne kokonaan ilman virheilmoitusta.

Ylikäyttöhälytys vaatii lisäksi, että lisenssillä on `paikat`-arvo. Ilman sitä
vertailua ei tehdä. Ks. [06 – Lisenssit](06-lisenssit.md).

### Kun hälytys tulee

**Kirjautumispiikki** on useimmiten normaali: koko koulu aloittaa yhtä aikaa
lukuvuoden alussa tai uusi kunta otti tuotteen käyttöön. Tarkista
`kirjautumiset_koodittain`-näkymästä mikä koodi piikin aiheutti. Jos yksi
koodi tuottaa satoja kirjautumisia lyhyessä ajassa, se on voinut vuotaa.

**Ylikäyttö** tarkoittaa että koodia käyttää useampi laite kuin on myyty
paikkoja. Muista että laitemäärä on suuntaa-antava, ei päälukumäärä – kaksi
laitetta per oppilas on tavallista. Merkittävä ylitys on myyntikeskustelun
aihe, ei syytös.

**Virhekooste** kertoo endpointeittain mitä kaatui. Yksittäinen virhe on
yleensä ohimenevä verkkokatkos. Toistuva sama virhe vaatii selvittelyä.

---

## 4. Säännölliset tarkistukset

### Viikoittain

Avaa hallintapaneeli ja vilkaise **Vikatilanteet**. Jos lista on tyhjä, ei
tarvita muuta.

### Kuukausittain

```sql
-- Pian vanhenevat lisenssit (uusintamyynti)
select koodi, koulu, yhteyshenkilö, email, voimassa_asti
from lisenssit
where aktiivinen and voimassa_asti between current_date and current_date + 30
order by voimassa_asti;

-- Käyttö vs. myydyt paikat
select * from lisenssi_kaytto order by laitteita_30pv desc;

-- Virheet endpointeittain
select endpoint, count(*) as kpl, max(luotu_at) as tuorein
from api_virheet
group by endpoint order by kpl desc;
```

### Lukuvuoden alussa (elokuu)

- [ ] Suursiivous ajettiin 1.8. – tarkista `select * from cron.job;`
- [ ] Pelien tulostaulut nollautuivat
- [ ] Lisenssit voimassa alkavalle lukuvuodelle
- [ ] Skeemavertailu ei palauta rivejä (ks. [03](03-tietokanta.md))
- [ ] Node-versio yhä Vercelin tukema (`package.json` → `engines`)

### Kun kosket tietokannan rajoitteisiin

Tarkista **molemmat projektit**. `digiopo-home/api/tilaus.js` kirjoittaa
samaan `lisenssit`-tauluun, ja sen rikkoutuminen näkyy vain siten, että
asiakas saa "Palvelinvirhe – yritä uudelleen".

---

## 5. Kun jokin ei toimi

| Oire | Todennäköisin syy |
|---|---|
| Muutos ei näy tuotannossa | Välimuisti – ks. [08](08-julkaisu.md) |
| Suojattu sivu näyttää huoltosivun (503) | `LISENSSI_JWT_SECRET` puuttuu → lisää se Verceliin ja julkaise |
| Suojattu sivu aukeaa ilman porttia | Hätäkatkaisu `MAKSUMUURI_POIS=1` on päällä |
| Opettaja ei näe oppilaiden töitä | Koulunimet eivät täsmää – ks. [06](06-lisenssit.md) |
| `liikaa_yrityksia` kesken tunnin | Rate limit, koko koulu jakaa IP:n – ks. [05](05-api.md) |
| Hälytyssähköpostit lakkasivat | `RESEND_API_KEY` tai `ADMIN_EMAIL` |
| Rajapinta palauttaa 404 | Taulu tai näkymä puuttuu kannasta – aja skeemavertailu |
| Tilaus kaatuu "Palvelinvirheeseen" | `api_virheet`-taulu kertoo syyn |

Ensimmäinen askel on lähes aina **`api_virheet`-taulu tai selaimen konsoli**.
Ne kertovat suoraan mikä meni pieleen, ja säästävät arvailulta.

---

## 6. Mitä ei ole automatisoitu

Rehellisyyden vuoksi – nämä ovat käsityötä:

- **Lisenssien luonti** ilman laskutusta – hallintapaneelin lomakkeella
- **Laskujen seuranta** – laskunumeroa ei tallenneta kantaan
- **Uusintamyynti** – pian vanhenevat on haettava kyselyllä tai paneelista
- **Varmuuskopiot** – käsin, muistutusten varassa (ks. alla)
- **Käännösten päivitys** – uusi avain lisättävä 11 tiedostoon käsin
- **Sisältömuutokset** – tiedostoja editoimalla, ei hallintapaneelista

---

## 7. Varmuuskopiot ja avainten vaihto

Hallintapaneelissa on **Ylläpitorytmi — muistutukset** -osio, joka seuraa
toistuvia tehtäviä ja laskee seuraavan eräpäivän. Väri kertoo tilan.

| Tehtävä | Väli | Miten |
|---|---|---|
| Tietokannan varmuuskopio | viikoittain | `pg_dump` → `Documents/Varmuuskopiot`, nimeä päivämäärällä |
| Koodin varmuuskopio | kuukausittain | GitHub → Code → Download ZIP, talleta myös koneen ulkopuolelle |
| Pian vanhenevat lisenssit | kuukausittain | Live-tilastot → "Vanhenee 30 pv" |
| API-virhelokit | viikoittain | Live-tilastot → Vikatilanteet |
| Admin- ja API-avainten vaihto | 6 kk | `ADMIN_DASHBOARD_KEY`, DB-salasana, API-avaimet → päivitä Verceliin |

⚠️ **Muistutusten tila tallentuu vain yhden selaimen `localStorage`-muistiin.**
Jos vaihdat selainta, tyhjennät selaustiedot tai avaat paneelin eri polusta,
merkinnät katoavat – itse varmuuskopiot eivät, mutta tieto siitä milloin ne on
viimeksi tehty katoaa.

⚠️ **Supabasen ilmaistasolla ei ole varmuuskopioita lainkaan** – ei ajastettuja
eikä palautusta ajassa taaksepäin. Käsin tehty `pg_dump` on siis ainoa turva,
ei lisäturva. Jos se jää tekemättä ja kanta menetetään, mitään ei ole mistä
palata.

### Näin varmuuskopio tehdään

Suora yhteys (`db.<projekti>.supabase.co`) on **IPv6-only**, eikä se toimi
IPv4-verkosta. Käytä **Session pooleria**, joka on ilmainen ja IPv4-yhteensopiva.
Osoite löytyy Supabasen **Connect**-painikkeesta → Session pooler.

```bash
cd ~/Documents/Varmuuskopiot

export PGPASSWORD='salasana'

pg_dump \
  -h aws-0-<alue>.pooler.supabase.com \
  -p 5432 \
  -U postgres.<projektitunnus> \
  -d postgres \
  --clean --if-exists --no-owner --no-privileges \
  -f digiopo_$(date +%Y-%m-%d).sql

unset PGPASSWORD
```

Kaksi kohtaa, joissa erehtyy helposti:

- **Käyttäjänimi on `postgres.<projektitunnus>`**, ei pelkkä `postgres`.
  Poolerissa se on eri kuin suorassa yhteydessä.
- **Alue on luettava Connect-ikkunasta.** Väärä alue antaa virheen
  `(EAUTHQUERY) user not found in the database`, vaikka tunnus olisi oikein.

Tarkista aina että kopio ei ole tyhjä:

```bash
grep -c "CREATE TABLE" digiopo_$(date +%Y-%m-%d).sql   # pitäisi olla 17
```

Ja vie kopio koneen ulkopuolelle. Kopio samalla koneella suojaa vahingossa
tehdyltä poistolta, ei koneen hajoamiselta.

Kestävämpi ratkaisu olisi ajastettu vienti Supabasesta ulkoiseen tallennukseen.
Se on kirjattu osion [10 – Rajoitteet](10-rajoitteet.md) korjauslistan
ykköseksi.
