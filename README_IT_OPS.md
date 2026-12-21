# IT Ops Upgrade — Uptime Kuma

Dokumentasi ini menjelaskan upgrade IT Operations/Network Operations Center (NOC) pada branch `feat/it-ops-upgrade` dari fork pribadi repo Uptime Kuma. Fokusnya adalah tampilan operasional, pencatatan aset/runbook, incident workflow, pelaporan SLA/MTTR, audit, eskalasi, dan RBAC ringan.

> [!IMPORTANT]
> Dokumen ini untuk penggunaan challenge/internal PKL. Jangan gunakan file database, token, password, `.env`, atau alamat jaringan internal asli pada issue, screenshot publik, atau commit.

## Ringkasan

Branch ini menambahkan lapisan frontend dan dukungan backend tanpa mengganti sistem autentikasi bawaan Uptime Kuma. Waktu operasional ditampilkan dalam WIB (`Asia/Jakarta`) pada area fitur IT Ops. Peran operasional ringan disimpan terpisah dari tabel autentikasi bawaan.

## Peta fitur per tahap

| Tahap | Fitur | Ringkasan |
|---|---|---|
| 1 | Executive Dashboard | KPI strip, filter/ pencarian cepat, wallboard grid, dan notifikasi suara/mute. |
| 2 | CMDB Mini & Runbook/SOP | Metadata aset pada edit/detail monitor dan panel runbook/SOP. |
| 3 | Incident Operations | Acknowledge/ambil tiket, PIC/waktu, RCA, resolved incident, serta isolasi state berdasarkan `monitor_id`. |
| 4 | Laporan SLA & MTTR | Route `/sla-report`, filter bulan/tahun/monitor, ringkasan, rekap tabel, CSV, dan print/PDF. |
| 5 | Audit, Eskalasi & RBAC | Route `/audit-log`, audit log SQLite, aturan eskalasi, dan role `admin`/`operator`/`viewer`. |

### RBAC `viewer`

- `admin` dan `operator` boleh membaca serta mengubah monitor, setelan, notifikasi, maintenance, status page/insiden, proxy, docker host, remote browser, API key, Cloudflare tunnel, timezone server, dan aksi maintenance database.
- `viewer` hanya boleh membaca dashboard, detail monitor, laporan SLA, dan Audit Log. Menu navigasi tulis (Status Pages, Maintenance, Settings) serta tombol aksi tulis (Pause/Resume, Clear All Events, Edit/Clone/Delete) disembunyikan di frontend.
- Backend tetap menjadi sumber kebenaran: semua handler tulis non-monitor memanggil helper terpusat `assertNotViewer(socket, action)` dari `server/socket-handlers/it-ops-socket-handler.js`, yang menolak `viewer` dengan pesan `Viewer role cannot <action>`. Guard monitor/tag yang sudah ada memakai pola pesan yang sama.
- `getItOpsState` hanya mengembalikan `username`, `role`, dan daftar `{ username, role }`; tidak ada password hash, token, atau field Better Auth sensitif. `getItOpsAuditLogs` hanya mengembalikan tabel `it_ops_audit_log` dan boleh dibaca oleh `viewer`.
- Perubahan role hanya oleh `admin`; admin terakhir tidak dapat diturunkan, dan admin tidak dapat menurunkan role-nya sendiri agar tidak terkunci.
- Perubahan role yang tidak mengubah apa pun (no-op) tidak menulis ke database dan tidak menambah entri audit; API mengembalikan `{ ok: true, unchanged: true }`.

## QA & smoke test terbaru

Catatan berikut mencakup perbaikan QA pada commit `ca82f562` dan pembaruan terbaru pada commit `2115815b` (`fix(it-ops): fix monthly SLA aggregation, viewer RBAC guards, and UI/audio polish`) di branch `feat/it-ops-upgrade`:

- Audit Log dibuat refresh otomatis setelah perubahan role atau aturan eskalasi, sehingga daftar aktivitas tidak perlu reload manual.
- Penyimpanan aturan eskalasi memakai pola upsert aman untuk insert maupun update, sehingga aturan yang sudah ada tidak gagal saat disimpan ulang.
- Styling global `select` diperbaiki untuk menghindari double caret pada kontrol `<select>`.
- Badge/tombol Runbook/SOP disesuaikan agar kontras pada Light Mode.
- Tabel Audit Log memiliki wrapper dengan scroll horizontal dan minimum width, sehingga nyaman pada layar mobile.

## File utama per tahap

Daftar berikut dihitung dari `git diff --name-only master...HEAD` pada branch `feat/it-ops-upgrade`, termasuk pembaruan pada commit `2115815b`.

### Tahap 1 — Dashboard IT Ops

| File | Peran |
|---|---|
| `src/pages/DashboardHome.vue` | Integrasi KPI, filter, dan toggle table/wallboard. |
| `src/components/ExecutiveKpiStrip.vue` | KPI total real-time. |
| `src/components/DashboardQuickFilters.vue` | Pills filter dan pencarian. |
| `src/components/NocWallboard.vue` | Card/wallboard monitor. |
| `src/components/CriticalAlertBanner.vue` | Banner DOWN dan mute/unmute alarm. |

### Tahap 2 — CMDB Mini & Runbook/SOP

| File | Peran |
|---|---|
| `src/pages/EditMonitor.vue` | Form metadata aset/runbook pada halaman edit. |
| `src/pages/Details.vue` | Render Server Asset Card dan Incident Operations. |
| `src/components/ServerAssetFields.vue` | Input CMDB dan runbook. |
| `src/components/ServerAssetDetails.vue` | Tampilan Server Asset Card serta panel Runbook/SOP. |
| `server/types.ts` | Schema allowlist field `config` monitor. |

### Tahap 3 — Incident Operations

| File | Peran |
|---|---|
| `src/pages/Details.vue` | Integrasi Incident Operations pada detail monitor. |
| `src/components/IncidentAcknowledgement.vue` | Ack, badge, RCA, resolved, isolasi state, dan WIB. |
| `server/server.js` | Registrasi incident handler. |
| `server/socket-handlers/incident-socket-handler.js` | Socket get/ack/RCA/resolve incident. |
| `db/knex_migrations/2026-12-17-0000-add-monitor-ops-incident.js` | Tabel incident operasional per monitor. |

### Tahap 4 — SLA & MTTR

| File | Peran |
|---|---|
| `src/pages/SlaReport.vue` | Filter, ringkasan, tabel, CSV, dan print/PDF. |
| `src/router.js` | Route `/sla-report` dan `/audit-log`. |
| `src/layouts/Layout.vue` | Tautan navigasi laporan/audit. |
| `src/icon.js` | Registrasi icon navigasi. |
| `server/server.js` | Registrasi handler laporan. |
| `server/socket-handlers/sla-report-socket-handler.js` | Query aggregate dan rekap laporan. |
| `server/socket-handlers/sla-report-utils.js` | Helper pemilihan bucket agregat SLA bulanan (`buildSlaQueryPlan`, WIB). |

### Tahap 5 — Audit, Eskalasi & RBAC

| File | Peran |
|---|---|
| `src/pages/AuditLog.vue` | Tampilan Audit Log, role, eskalasi, refresh, dan mobile table scroll. |
| `src/mixins/socket.js` | State role frontend. |
| `src/layouts/Layout.vue` | Navigasi Audit Log. |
| `src/router.js` | Route `/audit-log`. |
| `src/pages/Details.vue` | Guard aksi viewer dan integrasi incident. |
| `src/components/IncidentAcknowledgement.vue` | Indicator Escalated dan guard aksi. |
| `server/server.js` | Role socket, audit monitor, dan registrasi IT Ops handler. |
| `server/socket-handlers/it-ops-socket-handler.js` | RBAC, audit, eskalasi, dan upsert QA terbaru. |
| `server/socket-handlers/incident-socket-handler.js` | Audit incident dan eskalasi. |
| `db/knex_migrations/2026-12-18-0000-add-it-ops-rbac-escalation-audit.js` | Tabel audit, rule eskalasi, dan role operasional. |

Perubahan QA terbaru mencakup file berikut:

- `src/assets/app.scss`
- `src/components/ServerAssetDetails.vue`
- `src/pages/AuditLog.vue`
- `server/socket-handlers/it-ops-socket-handler.js`

## Penyimpanan & rumus

### SLA

`SLA = UP / (UP + DOWN) × 100`

Batas bulan laporan menggunakan `Asia/Jakarta` (WIB, UTC+7 tetap) dengan rentang `[start, end)`, sehingga data 00:00–06:59 WIB tanggal 1 tidak masuk ke bulan sebelumnya. Sumber agregat dipilih per hari oleh `buildSlaQueryPlan` di `server/socket-handlers/sla-report-utils.js`:

- `stat_daily` untuk hari UTC penuh yang sudah lewat (retensi 365 hari).
- `stat_hourly` untuk hari berjalan dan hari parsial di batas bulan (00:00 WIB = 17:00 UTC, selaras bucket jam; retensi 30 hari).
- `stat_daily` sebagai fallback untuk hari batas bulan yang bucket `stat_hourly`-nya sudah terhapus (bulan lebih lama dari retensi 30 hari).

Laporan tidak memuat seluruh riwayat heartbeat ke browser. Hari pertama dan terakhir bulan yang beririsan dengan batas bulan UTC memakai bucket jam agar tidak menghitung data di luar bulan WIB.

### Downtime

Setiap bucket `stat_daily`/`stat_hourly`/`stat_minutely` yang berstatus DOWN dikonversi ke detik sesuai ukuran bucket:

`Downtime = jumlah bucket DOWN × detik per bucket`

Bucket `stat_daily` = 86400 detik, `stat_hourly` = 3600 detik, dan `stat_minutely` = 60 detik. SLA dihitung dari total detik UP dibagi total detik UP + DOWN sehingga bucket harian, jam, dan menit pada bulan yang sama dapat dibandingkan secara adil.

Untuk data agregat yang tidak lengkap, nilai ringkasan ditampilkan `-` atau `0` sesuai konteks dan tidak dihitung sebagai `NaN`.

### MTTR

`MTTR = rata-rata(resolved_at - created_at)` untuk incident resolved dalam periode laporan.

Secara sederhana: SLA adalah persentase lampu hijau, downtime adalah akumulasi lampu merah, dan MTTR adalah rata-rata waktu pulih dari insiden.

### Alarm audio

- Mode preset memutar pola suara via Web Audio API; mode custom memutar file audio dari IndexedDB memakai `HTMLAudioElement`.
- Autoplay browser: `playCustomAudio` memanggil `prepareAudioContext()` terlebih dahulu. Jika `AudioContext` masih `suspended` atau `play()` gagal dengan `NotAllowedError`, banner menampilkan indikator "Alarm audio ditahan browser" dan tidak menampilkan pesan file rusak.
- Error selain `NotAllowedError` (mis. file korup) memunculkan pesan fallback dan memutar preset Soft Beep.
- Custom audio di-restore dari IndexedDB setelah mount dengan guard `disposed` agar `objectURL` tidak dibuat setelah komponen di-unmount.

### Known limitation

- `getMonitorOpsIncident` masih membuat baris `monitor_ops_incident` saat pertama kali dipanggil untuk monitor yang sedang DOWN (write-on-read) supaya badge `Escalated` dan tombol acknowledge langsung tersedia. Perilaku ini sengaja tidak diubah agar tidak menyentuh alur heartbeat inti; duplikat dicegah oleh `getActiveIncident(monitorID)` yang hanya mengambil insiden terbuka. Jika kelak dipindahkan, pembuatan insiden sebaiknya dilakukan di handler perubahan status monitor (heartbeat) agar operasi baca murni.

### Database

- Tahap 3: tabel `monitor_ops_incident`.
- Tahap 5: `it_ops_audit_log`, `it_ops_escalation_rule`, dan `it_ops_user_role`.
- Role operasional disimpan terpisah dan tidak merombak tabel login Better Auth bawaan.

## Menjalankan lokal

> Gunakan kredensial lokal, jangan commit kredensial publik.

Frontend dan backend development Uptime Kuma dapat dijalankan terpisah:

```powershell
npm run start-frontend-dev
npm run start-server-dev
```

Atau jalankan dua proses gabungan:

```powershell
npm run dev
```

Jangan jalankan `npm run setup` untuk workflow challenge ini.

### Validasi

```powershell
npx eslint <file-vue/js>
npx stylelint "<file-vue/scss>"
npm run build
```

Lint seluruh proyek juga dapat dijalankan jika diperlukan:

```powershell
npm run lint
```

## Rute pengujian

| Rute | Pengujian |
|---|---|
| `/dashboard` | KPI, filter, wallboard, dan alarm. |
| `/dashboard/<id>` | Incident Operations, Server Asset Card, dan Runbook. |
| `/edit/<id>` | Metadata CMDB dan Runbook/SOP. |
| `/sla-report` | Filter laporan, ringkasan, CSV, dan print/PDF. |
| `/audit-log` | Audit Log, role, dan aturan eskalasi. |

Contoh: gunakan `/dashboard/5`, `/edit/5`, atau ID monitor lokal yang tersedia. Hindari menyebut IP/VPN internal pada screenshot atau dokumentasi publik.

## Screenshots

Folder: `docs/screenshots/`

### 1. Executive Dashboard (Wallboard, KPI Strip, Quick Filters & Critical Alert Banner)

![Dashboard KPI & Wallboard](docs/screenshots/dashboard-kpi-wallboard.png)

### 2. Server Asset Card & Runbook/SOP

![Server Asset Card & Runbook/SOP](docs/screenshots/server-assets-runbook.png)

### 3. Incident Operations (Acknowledge, RCA & Status)

![Incident Operations](docs/screenshots/incident-operations.png)

### 4. Laporan SLA & MTTR

![Laporan SLA & MTTR](docs/screenshots/sla-report.png)

### 5. Audit Log, Role Operasional & Aturan Eskalasi

![Audit Log & IT Ops](docs/screenshots/audit-log.png)

## Catatan keamanan

- Tidak ada password/token/kredensial database yang dibutuhkan dalam dokumen ini.
- Jangan commit folder database atau file `.db`.
- Jangan commit `.env`, secret, cookie, atau kredensial.
- Gunakan placeholder seperti `<IP-TAILSCALE-VM>` atau `<HOST-NAME-LAB>` untuk deployment internal.
