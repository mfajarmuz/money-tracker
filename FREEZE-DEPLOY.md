# Bekukan saldo — staging

Basis: revisi publik `92fa8b8`. `bekukan` mengalokasikan dana, bukan arus kas. Beranda memisahkan total, beku dan tersedia; laporan dan PDF tidak menganggap pembekuan pengeluaran. Buka **Saldo Beku** di beranda dan pilih entri. **Jadikan Pengeluaran** mengubah entri yang sama menjadi pengeluaran pada waktu konfirmasi; saldo tersedia tidak berubah. **Kembalikan Saldo** menghapus alokasi, bukan menambahkan penerimaan. CSV tetap memuat baris pembekuan. Perilaku lama saldo negatif tetap diizinkan selama tidak ada saldo beku.

## Sebelum rilis

1. Cadangkan DB produksi dan cek nama/definisi CHECK, tipe `user_id`, indeks `user_id`, kepemilikan tabel dan kebijakan RLS. `supabase_schema.sql` adalah skema awal lama, dengan kebijakan akses permisif dan tanpa `transactions.user_id`; jangan gunakan file lama itu untuk merekonstruksi produksi. Verifikasi tidak ada transaksi ber-`user_id` kosong yang harus dimiliki pengguna aktif; kode ini sengaja tidak memasukkan baris tanpa pemilik ke saldo akun. Jangan menebak kepemilikan atau mengubah data tersebut tanpa persetujuan.
2. Uji pada staging Supabase: dua akun, isolasi RLS untuk baca/tulis, serta dua koneksi paralel dengan pembekuan/pengeluaran yang secara total melebihi saldo tersedia. Migrasi memvalidasi mutasi pada READ COMMITTED, standar PostgREST. Tes lokal PGlite memakai satu koneksi dan belum membuktikan perilaku paralel, RLS produksi, konfigurasi API, atau performa ledger besar.
3. Terapkan `migrations/001-freeze-balance.sql` dengan persetujuan, lalu terbitkan perubahan frontend dalam satu jadwal rilis. Frontend lama akan salah membaca entri `bekukan`; minimalkan akses dari tab lama atau minta pengguna memuat ulang sebelum mengizinkan pembekuan.
4. Verifikasi tampilan di browser dan lakukan pembekuan / lepas beku di akun uji; jangan memakai saldo riil untuk smoke test. Rollback setelah ada saldo beku perlu rencana data; jangan sekadar mengembalikan frontend lama atau menghapus data.

Tes lokal: `node --test --test-concurrency=1 tests/balance.cjs tests/freeze-db.cjs tests/freeze-ui.cjs` dengan `@electric-sql/pglite@0.6.1` dan `linkedom@0.18.15` tersedia melalui `NODE_PATH`. Tes UI memakai DOM simulasi dan API fixture, bukan browser atau Supabase produksi.
