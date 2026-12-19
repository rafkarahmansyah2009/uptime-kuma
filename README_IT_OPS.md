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

## QA & smoke test terbaru

Catatan berikut berdasarkan perubahan terbaru pada working tree branch:

- Audit Log dibuat refresh otomatis setelah perubahan role atau aturan eskalasi, sehingga daftar aktivitas tidak perlu reload manual.
- Penyimpanan aturan eskalasi memakai pola upsert aman untuk insert maupun update, sehingga aturan yang sudah ada tidak gagal saat disimpan ulang.
- Styling global `select` diperbaiki untuk menghindari double caret pada kontrol `<select>`.
- Badge/tombol Runbook/SOP disesuaikan agar kontras pada Light Mode.
- Tabel Audit Log memiliki wrapper dengan scroll horizontal dan minimum width, sehingga nyaman pada layar mobile.

## File utama per tahap

Daftar berikut dihitung dari `git diff --name-only master...HEAD` pada branch `feat/it-ops-upgrade`, ditambah file yang merupakan perubahan QA belum committed pada saat dokumentasi ini dibuat.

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

Perubahan QA belum diurutkan sebagai tahap terpisah; file berikut juga terlibat pada working tree saat dokumen ini dibuat:

- `src/assets/app.scss`
- `src/components/ServerAssetDetails.vue`
- `src/pages/AuditLog.vue`
- `server/socket-handlers/it-ops-socket-handler.js`

## Penyimpanan & rumus

### SLA

`SLA = UP / (UP + DOWN) × 100`

Bucket `stat_minutely` dipakai untuk periode bulanan, sehingga laporan tidak perlu memuat seluruh riwayat heartbeat ke browser.

### Downtime

Setiap bucket DOWN minutely diperkirakan sebagai 60 detik downtime:

`Downtime = jumlah bucket DOWN × 60 detik`

Untuk data agregat yang tidak lengkap, nilai ringkasan ditampilkan `-` atau `0` sesuai konteks dan tidak dihitung sebagai `NaN`.

### MTTR

`MTTR = rata-rata(resolved_at - created_at)` untuk incident resolved dalam periode laporan.

Secara sederhana: SLA adalah persentase lampu hijau, downtime adalah akumulasi lampu merah, dan MTTR adalah rata-rata waktu pulih dari insiden.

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

Folder default: `docs/screenshots/`

Placeholder:

- `docs/screenshots/dashboard-kpi-wallboard.png`
- `docs/screenshots/server-assets-runbook.png`
- `docs/screenshots/incident-operations.png`
- `docs/screenshots/sla-report.png`
- `docs/screenshots/audit-log.png`

Folder tersebut dapat dibuat saat gambar UI sudah siap ditambahkan.

## Catatan keamanan

- Tidak ada password/token/kredensial database yang dibutuhkan dalam dokumen ini.
- Jangan commit folder database atau file `.db`.
- Jangan commit `.env`, secret, cookie, atau kredensial.
- Gunakan placeholder seperti `<IP-TAILSCALE-VM>` atau `<HOST-NAME-LAB>` untuk deployment internal.
