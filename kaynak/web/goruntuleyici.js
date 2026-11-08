(function () {
  'use strict';

  const K = window.KATALOG;
  const N = K.sayfaSayisi;

  const METIN = {
    tr: {
      baslik: 'Ürün Kataloğu',
      ara: 'Ürün kodu ara (örn. EVE-302)',
      pdf: 'PDF İndir',
      bulunamadi: 'Bu kodla ürün bulunamadı',
      onceki: 'Önceki sayfa', sonraki: 'Sonraki sayfa', sayfa: 'Sayfa',
      yakinlas: 'Yakınlaştır', uzaklas: 'Uzaklaştır'
    },
    en: {
      baslik: 'Product Catalogue',
      ara: 'Search product code (e.g. EVE-302)',
      pdf: 'Download PDF',
      bulunamadi: 'No product found with this code',
      onceki: 'Previous page', sonraki: 'Next page', sayfa: 'Page',
      yakinlas: 'Zoom in', uzaklas: 'Zoom out'
    },
    de: {
      baslik: 'Produktkatalog',
      ara: 'Produktcode suchen (z. B. EVE-302)',
      pdf: 'PDF herunterladen',
      bulunamadi: 'Kein Produkt mit diesem Code gefunden',
      onceki: 'Vorherige Seite', sonraki: 'Nächste Seite', sayfa: 'Seite',
      yakinlas: 'Vergrößern', uzaklas: 'Verkleinern'
    }
  };

  const DILLER = Object.keys(METIN);
  const $ = (s) => document.querySelector(s);
  const alan = $('.kitap-alani');
  const girdi = $('.ara input');
  const hata = $('.ara-hata');
  const sayac = $('.sayac');
  const oncekiBtn = $('.ok.onceki');
  const sonrakiBtn = $('.ok.sonraki');

  let dil = ilkDil();
  let pf = null;
  let mod = null;
  let simdiki = 0;

  function ilkDil() {
    const p = new URLSearchParams(location.search).get('dil');
    if (DILLER.includes(p)) return p;
    try {
      const s = localStorage.getItem('eve-katalog-dil');
      if (DILLER.includes(s)) return s;
    } catch (e) { /* depolama kapalı olabilir */ }
    const t = (navigator.language || '').toLowerCase().slice(0, 2);
    return DILLER.includes(t) ? t : 'en';
  }

  const iki = (n) => String(n).padStart(2, '0');

  // Geniş ekranda çift sayfa, telefonda ve dikey ekranda tek sayfa
  function modSec() {
    const r = alan.getBoundingClientRect();
    const tekGenislik = Math.min(r.width, r.height * 794 / 1123);
    const ciftGenislik = Math.min(r.width / 2, r.height * 794 / 1123);
    return r.width >= 720 && ciftGenislik >= tekGenislik * 0.8 ? 'cift' : 'tek';
  }

  function kur(baslangic) {
    if (pf) { pf.destroy(); pf = null; }
    mod = modSec();

    const kitap = document.createElement('div');
    kitap.className = 'kitap';
    alan.appendChild(kitap);

    const sayfalar = [];
    for (let i = 1; i <= N; i++) {
      const d = document.createElement('div');
      d.className = 'kitap-sayfa';
      const img = document.createElement('img');
      img.alt = `${METIN[dil].sayfa} ${i}`;
      img.dataset.src = `sayfalar/${dil}/${iki(i)}.${K.uzanti || 'jpg'}?v=${K.surum}`;
      d.appendChild(img);
      kitap.appendChild(d);
      sayfalar.push(d);
    }
    yukle(baslangic, sayfalar);

    pf = new St.PageFlip(kitap, {
      width: 794, height: 1123, size: 'stretch',
      minWidth: mod === 'cift' ? 100 : 5000, maxWidth: 6000,
      minHeight: 100, maxHeight: 6000,
      autoSize: false, showCover: true,
      usePortrait: mod === 'tek',
      startPage: baslangic,
      flippingTime: mod === 'tek' ? 450 : 700,
      maxShadowOpacity: 0.35,
      mobileScrollSupport: false,
      showPageCorners: mod === 'cift'
    });
    pf.loadFromHTML(sayfalar);
    // showCover ilk ve son sayfayı "sert kapak" yapıyor: kapak (ve arkasındaki sayfa) 3B pano gibi
    // dönüp kitaptan taşıyor. Katalog bir broşür olduğu için tüm sayfaları kağıt gibi çeviriyoruz.
    pf.getPageCollection().getPages().forEach((p) => { p.setDensity('soft'); p.setDrawingDensity('soft'); });
    pf.on('flip', (e) => guncelle(e.data));
    // Sayfa tutulup çevrilmeye başlarken ilerideki sayfaları hazırlamaya başla (çevirme bitmesini bekleme)
    pf.on('changeState', (e) => { if (e.data !== 'read') yukle(pf.getCurrentPageIndex()); });
    pf.on('init', () => guncelle(baslangic));
  }

  // Görünen sayfanın çevresindeki görselleri, en yakından başlayarak az sayıda eşzamanlı indir.
  // İleri yönde daha çok sayfa hazırlanır; inen görsel ekrana gelmeden çözülür (çevirirken takılmasın).
  const GERI = 2, ILERI = 8, ESZAMANLI = 3;
  let kuyruk = [], inen = 0;

  function yukle(i, liste) {
    const sayfalar = liste || alan.querySelectorAll('.kitap-sayfa');
    const sira = [];
    for (let j = Math.max(0, i - GERI); j <= Math.min(N - 1, i + ILERI); j++) sira.push(j);
    sira.sort((a, b) => Math.abs(a - i) - Math.abs(b - i) || a - b);
    kuyruk = sira.map((j) => sayfalar[j] && sayfalar[j].querySelector('img'))
      .filter((img) => img && !img.getAttribute('src'));
    // Ekranda görünecek sayfalar beklemeden, öncelikli istenir
    gorunenler(i).forEach((j) => {
      const img = sayfalar[j] && sayfalar[j].querySelector('img');
      if (img && !img.getAttribute('src')) { img.fetchPriority = 'high'; indir(img); }
    });
    kuyrukIsle();
  }

  function indir(img) {
    kuyruk = kuyruk.filter((x) => x !== img);
    inen++;
    // Kuyruk indirme bitince ilerler; çözme beklenmez (görünmeyen sayfada çözme sinyali gecikebilir)
    const bitti = () => {
      img.onload = img.onerror = null;
      inen--;
      if (img.decode) img.decode().catch(() => {});
      kuyrukIsle();
    };
    img.onload = img.onerror = bitti;
    img.src = img.dataset.src;
  }

  function kuyrukIsle() {
    while (inen < ESZAMANLI && kuyruk.length) indir(kuyruk[0]);
  }

  function gorunenler(i) {
    if (mod === 'tek' || i === 0) return [i];
    const bas = i % 2 === 1 ? i : i - 1;
    return bas + 1 < N ? [bas, bas + 1] : [bas];
  }

  function guncelle(i) {
    simdiki = i;
    yukle(i);
    const g = gorunenler(i);
    sayac.textContent = g.length === 2 ? `${g[0] + 1}–${g[1] + 1} / ${N}` : `${g[0] + 1} / ${N}`;
    oncekiBtn.disabled = g[0] === 0;
    sonrakiBtn.disabled = g[g.length - 1] === N - 1;

    const urun = K.urunler.find((u) => g.includes(u.sayfa - 1));
    const hash = urun ? `#${urun.kod}` : (g[0] > 0 ? `#s${g[0] + 1}` : '');
    history.replaceState(null, '', `?dil=${dil}${hash}`);
  }

  function git(sayfaNo) {
    const i = Math.max(0, Math.min(N - 1, sayfaNo - 1));
    if (!pf || gorunenler(simdiki).includes(i)) return;
    if (Math.abs(i - simdiki) <= 2) pf.flip(i);
    else { pf.turnToPage(i); guncelle(i); }
  }

  // ---------- Büyüteç ----------
  // Yakınlaştırınca açık sayfa(lar) büyütülmüş olarak kaydırılabilir bir katmanda gösterilir;
  // kitap (sayfa çevirme) bu sırada altta bekler. Telefonda tarayıcının iki parmak yakınlaştırması da çalışır.
  const SEVIYELER = [1, 1.5, 2, 2.5, 3];
  const yakin = $('.yakin');
  const yakinIc = $('.yakin-ic');
  let seviye = 1;

  function sigan() {
    // Sahnede bir sayfanın sığdığı genişlik (kitaptaki boyutla aynı)
    const r = alan.getBoundingClientRect();
    return mod === 'cift' ? Math.min(r.width / 2, r.height * 794 / 1123) : Math.min(r.width, r.height * 794 / 1123);
  }

  function yakinlastir(yeni, odak) {
    yeni = Math.max(1, Math.min(SEVIYELER[SEVIYELER.length - 1], yeni));
    if (yeni === 1) return yakinKapat();
    const ilk = yakin.hidden;
    // Odak noktası (varsayılan: ekranın ortası) yakınlaştırmadan sonra aynı yerde kalsın
    const r = $('.sahne').getBoundingClientRect();  // katman kapalıyken de ölçülebilsin
    const ox = odak ? odak.x - r.left : r.width / 2, oy = odak ? odak.y - r.top : r.height / 2;
    const oranX = ilk ? (odak ? ox / r.width : 0.5) : (yakin.scrollLeft + ox) / yakinIc.scrollWidth;
    const oranY = ilk ? (odak ? oy / r.height : 0.5) : (yakin.scrollTop + oy) / yakinIc.scrollHeight;
    if (ilk) {
      yakinIc.innerHTML = '';
      gorunenler(simdiki).forEach((i) => {
        const img = document.createElement('img');
        img.alt = `${METIN[dil].sayfa} ${i + 1}`;
        img.src = `sayfalar/${dil}/${iki(i + 1)}.${K.uzanti || 'jpg'}?v=${K.surum}`;
        yakinIc.appendChild(img);
      });
      yakin.hidden = false;
    }
    seviye = yeni;
    const g = Math.round(sigan() * seviye);
    yakinIc.querySelectorAll('img').forEach((img) => { img.style.width = `${g}px`; });
    yakin.scrollLeft = oranX * yakinIc.scrollWidth - ox;
    yakin.scrollTop = oranY * yakinIc.scrollHeight - oy;
    zoomGoster();
  }

  function yakinKapat() {
    seviye = 1;
    yakin.hidden = true;
    yakinIc.innerHTML = '';
    zoomGoster();
  }

  function zoomGoster() {
    $('.zoom-deger span').textContent = `${Math.round(seviye * 100)}%`;
    $('.uzaklas').disabled = seviye === 1;
    $('.yakinlas').disabled = seviye === SEVIYELER[SEVIYELER.length - 1];
  }

  const sonraki = () => SEVIYELER.find((s) => s > seviye) || seviye;
  const onceki = () => [...SEVIYELER].reverse().find((s) => s < seviye) || 1;

  function bul(q) {
    const t = q.trim().toLocaleUpperCase('tr').replace(/\s+/g, '');
    if (!t) return null;
    return K.urunler.find((u) => u.kod.toUpperCase() === t)
      || K.urunler.find((u) => u.kod.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(t.replace(/[^A-Z0-9]/g, '')))
      || K.urunler.find((u) => u.ad[dil].toLocaleLowerCase(dil).includes(q.trim().toLocaleLowerCase(dil)));
  }

  function ara(e) {
    if (e) e.preventDefault();
    const u = bul(girdi.value);
    if (!u) {
      hata.textContent = METIN[dil].bulunamadi;
      setTimeout(() => { hata.textContent = ''; }, 2500);
      return;
    }
    hata.textContent = '';
    girdi.value = u.kod;
    girdi.blur();
    document.body.classList.remove('ara-acik');
    git(u.sayfa);
  }

  function dilUygula() {
    const m = METIN[dil];
    document.documentElement.lang = dil;
    document.title = `EVE Tekstil — ${m.baslik}`;
    $('[data-t="baslik"]').textContent = m.baslik;
    $('[data-t="pdf"]').textContent = m.pdf;
    girdi.placeholder = m.ara;
    girdi.setAttribute('aria-label', m.ara);
    oncekiBtn.setAttribute('aria-label', m.onceki);
    sonrakiBtn.setAttribute('aria-label', m.sonraki);
    const pdf = $('.pdf');
    pdf.href = `${K.pdf[dil]}?v=${K.surum}`;
    pdf.setAttribute('download', K.pdf[dil].split('/').pop());
    pdf.setAttribute('aria-label', m.pdf);
    document.querySelectorAll('.dil button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.dil === dil)));
    $('#kodlar').innerHTML = K.urunler.map((u) => `<option value="${u.kod}">${u.ad[dil]}</option>`).join('');
    $('.yakinlas').setAttribute('aria-label', m.yakinlas);
    $('.zoom-deger').setAttribute('aria-label', m.yakinlas);
    $('.uzaklas').setAttribute('aria-label', m.uzaklas);
  }

  function baslangicSayfasi() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) return 0;
    const s = /^s(\d+)$/i.exec(h);
    if (s) return Math.max(0, Math.min(N - 1, Number(s[1]) - 1));
    const u = K.urunler.find((x) => x.kod.toUpperCase() === h.toUpperCase());
    return u ? u.sayfa - 1 : 0;
  }

  // ---------- Olaylar ----------

  $('.ara').addEventListener('submit', ara);
  girdi.addEventListener('change', () => { if (K.urunler.some((u) => u.kod === girdi.value)) ara(); });
  $('.ara-ac').addEventListener('click', () => {
    document.body.classList.toggle('ara-acik');
    if (document.body.classList.contains('ara-acik')) girdi.focus();
  });

  document.querySelectorAll('.dil button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.dil === dil) return;
    dil = b.dataset.dil;
    try { localStorage.setItem('eve-katalog-dil', dil); } catch (e) { /* yok say */ }
    yakinKapat();
    dilUygula();
    kur(simdiki);
  }));

  oncekiBtn.addEventListener('click', () => { yakinKapat(); if (pf) pf.flipPrev(); });
  sonrakiBtn.addEventListener('click', () => { yakinKapat(); if (pf) pf.flipNext(); });

  $('.yakinlas').addEventListener('click', () => yakinlastir(sonraki()));
  $('.uzaklas').addEventListener('click', () => yakinlastir(onceki()));
  $('.zoom-deger').addEventListener('click', () => (seviye === 1 ? yakinlastir(2) : yakinKapat()));
  // Sayfaya çift tıklayınca tıklanan yere yakınlaş; yakınken çift tıklayınca çık
  alan.addEventListener('dblclick', (e) => yakinlastir(2, { x: e.clientX, y: e.clientY }));
  yakin.addEventListener('dblclick', yakinKapat);
  // Fareyle sürükleyerek gezinme (dokunmatikte tarayıcının kendi kaydırması kullanılır)
  let surukle = null;
  yakin.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    surukle = { x: e.clientX, y: e.clientY, l: yakin.scrollLeft, t: yakin.scrollTop };
    yakin.classList.add('suruklen');
  });
  window.addEventListener('pointermove', (e) => {
    if (!surukle) return;
    yakin.scrollLeft = surukle.l - (e.clientX - surukle.x);
    yakin.scrollTop = surukle.t - (e.clientY - surukle.y);
  });
  window.addEventListener('pointerup', () => { surukle = null; yakin.classList.remove('suruklen'); });
  // Ctrl/⌘ + tekerlek ya da dokunmatik yüzeyde iki parmak: yakınlaştır / uzaklaştır
  yakin.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    yakinlastir(seviye * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { x: e.clientX, y: e.clientY });
  }, { passive: false });

  document.addEventListener('keydown', (e) => {
    if (e.target === girdi || !pf) return;
    if (e.key === 'Escape' && seviye > 1) return yakinKapat();
    if (e.key === '+' || e.key === '=') return yakinlastir(sonraki());
    if (e.key === '-') return yakinlastir(onceki());
    if (seviye > 1) return;  // yakınken oklar sayfayı kaydırır, çevirmez
    if (e.key === 'ArrowLeft') pf.flipPrev();
    if (e.key === 'ArrowRight') pf.flipNext();
  });

  let zamanlayici;
  window.addEventListener('resize', () => {
    clearTimeout(zamanlayici);
    zamanlayici = setTimeout(() => {
      if (modSec() !== mod) { yakinKapat(); kur(simdiki); } else if (seviye > 1) yakinlastir(seviye);
    }, 150);
  });

  dilUygula();
  zoomGoster();
  kur(baslangicSayfasi());
})();
