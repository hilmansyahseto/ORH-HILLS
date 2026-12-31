# RoutePro — Gabungan Optimasi Rute & Odoo Transport Scheduling

Aplikasi web statis (tanpa build step) untuk optimasi rute pengiriman.

## Struktur

```
index.html          Halaman utama (layout, menu, panel)
css/app.css         Seluruh gaya aplikasi utama
js/app.js           Logika aplikasi utama (Optimasi Rute, GPS, Analisis, dll.)
odoo/index.html     Modul Odoo Transport Scheduling (dimuat dalam iframe)
cek-toko/index.html Modul Cek Toko Dilewati: KML sopir vs data toko (iframe)
```

Modul Odoo berjalan di iframe terpisah dan berkomunikasi dengan halaman utama lewat `window.postMessage`:

- Modul meminta parameter ke halaman utama: `ROUTEPRO_ODOO_REQ_CONFIG`
- Halaman utama membalas: `ROUTEPRO_ODOO_CONFIG`
- Modul mengirim SCH terpilih ke halaman utama: `ROUTEPRO_ODDO_SCH`

Jika mengubah format pesan ini, ubah di kedua sisi (`js/app.js` dan `odoo/index.html`).

## Menjalankan secara lokal

Buka dengan server lokal (disarankan, agar iframe dan fetch berjalan normal):

```bash
python3 -m http.server 8000
```

Lalu buka `http://localhost:8000`.

Membuka `index.html` langsung dari file system juga bisa, tetapi beberapa fitur browser bisa dibatasi.

## Dependensi (CDN)

Dimuat dari CDN saat runtime, tidak perlu instalasi:

- Leaflet 1.9.4, MapLibre GL 4.7.1, maplibre-gl-leaflet 0.0.20 (peta)
- SheetJS xlsx 0.18.5 (Excel)
- PapaParse 5.4.1 (CSV)

Layanan eksternal: OSRM (`router.project-osrm.org` atau server sendiri), GraphHopper (opsional, untuk jalur tol), OpenFreeMap (tile peta).

## Pengembangan

- Logika optimasi Odoo (`odoo/index.html`) dan Optimasi Rute (`js/app.js`) memakai algoritma yang sama. Jika mengubah algoritma di satu tempat, pertimbangkan untuk menyamakannya di tempat lain.
- Modul Odoo punya CSS dan JS sendiri di dalam `odoo/index.html` agar tidak bentrok dengan aplikasi utama.
