<template>
    <div class="sla-report">
        <div class="report-header no-print">
            <div>
                <h1 class="mb-1">Laporan SLA &amp; MTTR</h1>
                <div class="text-secondary">Periode {{ periodLabel }}</div>
            </div>
            <div class="report-actions">
                <button type="button" class="btn btn-outline-normal" :disabled="loading" @click="exportCsv">Export CSV</button>
                <button type="button" class="btn btn-primary" :disabled="loading" @click="printReport">Cetak / Export PDF</button>
            </div>
        </div>

        <div class="filters shadow-box no-print">
            <div class="row g-3">
                <div class="col-sm-6 col-lg-3">
                    <label class="form-label" for="sla-month">Bulan</label>
                    <select id="sla-month" v-model.number="month" class="form-select" :disabled="loading" @change="loadReport">
                        <option v-for="item in monthOptions" :key="item.value" :value="item.value">
                            {{ item.label }}
                        </option>
                    </select>
                </div>
                <div class="col-sm-6 col-lg-3">
                    <label class="form-label" for="sla-year">Tahun</label>
                    <input id="sla-year" v-model.number="year" type="number" min="2000" max="2100" class="form-control" :disabled="loading" @change="loadReport" />
                </div>
                <div class="col-sm-12 col-lg-6">
                    <label class="form-label" for="sla-monitor">Monitor</label>
                    <select id="sla-monitor" v-model="selectedMonitor" class="form-select" :disabled="loading" @change="loadReport">
                        <option value="">Semua Monitor</option>
                        <option v-for="monitor in monitors" :key="monitor.id" :value="String(monitor.id)">
                            {{ monitor.name }}
                        </option>
                    </select>
                </div>
            </div>
        </div>

        <div class="print-title">
            <h1>Laporan SLA &amp; MTTR</h1>
            <div>{{ periodLabel }}</div>
        </div>

        <div class="summary-grid">
            <div class="summary-card shadow-box">
                <div class="summary-label">Rata-rata SLA</div>
                <div class="summary-value">{{ formatPercent(summary.averageSla) }}</div>
            </div>
            <div class="summary-card shadow-box">
                <div class="summary-label">Total Insiden</div>
                <div class="summary-value">{{ summary.totalIncidents }}</div>
            </div>
            <div class="summary-card shadow-box">
                <div class="summary-label">Total Downtime</div>
                <div class="summary-value">{{ formatDuration(summary.totalDowntimeSeconds) }}</div>
            </div>
            <div class="summary-card shadow-box">
                <div class="summary-label">Rata-rata MTTR</div>
                <div class="summary-value">{{ formatDuration(summary.averageMttrSeconds) }}</div>
            </div>
        </div>

        <div class="shadow-box report-table-wrapper">
            <div v-if="loading" class="text-center text-secondary py-5">
                <span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Memuat laporan...
            </div>
            <table v-else-if="reports.length > 0" class="table table-borderless report-table">
                <thead>
                    <tr>
                        <th>Nama Monitor</th>
                        <th>Uptime / SLA</th>
                        <th>Jumlah Insiden</th>
                        <th>Total Downtime</th>
                        <th>MTTR</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="report in reports" :key="report.monitorID">
                        <td>{{ report.monitorName }}</td>
                        <td>{{ formatPercent(report.sla) }}</td>
                        <td>{{ report.incidentCount }}</td>
                        <td>{{ formatDuration(report.downtimeSeconds) }}</td>
                        <td>{{ formatDuration(report.mttrSeconds) }}</td>
                    </tr>
                </tbody>
            </table>
            <div v-else class="text-center text-secondary py-5">
                Tidak ada data laporan untuk periode ini.
            </div>
        </div>
    </div>
</template>

<script>
export default {
    name: "SlaReport",
    data() {
        const nowParts = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Jakarta",
            year: "numeric",
            month: "2-digit",
        }).formatToParts(new Date());
        const year = Number(nowParts.find((part) => part.type === "year")?.value);
        const month = Number(nowParts.find((part) => part.type === "month")?.value);

        return {
            year,
            month,
            selectedMonitor: "",
            monitors: [],
            reports: [],
            summary: {
                averageSla: null,
                totalIncidents: 0,
                totalDowntimeSeconds: 0,
                averageMttrSeconds: null,
            },
            reportRequestId: 0,
            loading: false,
            monthOptions: [
                { value: 1, label: "Januari" },
                { value: 2, label: "Februari" },
                { value: 3, label: "Maret" },
                { value: 4, label: "April" },
                { value: 5, label: "Mei" },
                { value: 6, label: "Juni" },
                { value: 7, label: "Juli" },
                { value: 8, label: "Agustus" },
                { value: 9, label: "September" },
                { value: 10, label: "Oktober" },
                { value: 11, label: "November" },
                { value: 12, label: "Desember" },
            ],
        };
    },
    computed: {
        periodLabel() {
            const monthName = this.monthOptions.find((item) => item.value === this.month)?.label || "";
            return `${monthName} ${this.year} WIB`;
        },
    },
    mounted() {
        this.loadMonitors();
        this.loadReport();
    },
    methods: {
        loadMonitors() {
            this.monitors = Object.values(this.$root.monitorList || {})
                .filter((monitor) => monitor.type !== "group")
                .map((monitor) => ({ id: monitor.id, name: monitor.name }))
                .sort((a, b) => a.name.localeCompare(b.name));
        },

        loadReport() {
            const socket = this.$root.getSocket();
            if (!socket) {
                setTimeout(() => this.loadReport(), 250);
                return;
            }

            this.loading = true;
            const requestID = ++this.reportRequestId;
            socket.emit("getSlaReport", {
                year: this.year,
                month: this.month,
                monitorID: this.selectedMonitor || null,
            }, (res) => {
                if (requestID !== this.reportRequestId) {
                    return;
                }
                this.loading = false;
                if (res.ok) {
                    this.reports = res.reports || [];
                    this.summary = res.summary || {
                        averageSla: null,
                        totalIncidents: 0,
                        totalDowntimeSeconds: 0,
                        averageMttrSeconds: null,
                    };
                } else {
                    this.reports = [];
                    this.summary = {
                        averageSla: null,
                        totalIncidents: 0,
                        totalDowntimeSeconds: 0,
                        averageMttrSeconds: null,
                    };
                    this.$root.toastError(res.msg);
                }
            });
        },

        formatPercent(value) {
            return value === null || value === undefined || !Number.isFinite(value) ? "-" : `${value.toFixed(2)}%`;
        },

        formatDuration(seconds) {
            if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
                return "-";
            }

            const rounded = Math.round(seconds);
            if (rounded <= 0) {
                return "<1s";
            }
            if (rounded < 60) {
                return `${rounded}s`;
            }
            const hours = Math.floor(rounded / 3600);
            const minutes = Math.floor((rounded % 3600) / 60);
            if (hours > 0) {
                return `${hours}j ${minutes}m`;
            }
            return `${minutes}m`;
        },

        exportCsv() {
            const rows = [
                ["Nama Monitor", "Uptime/SLA (%)", "Jumlah Insiden", "Total Downtime", "MTTR"],
                ...this.reports.map((report) => [
                    report.monitorName,
                    report.sla === null ? "-" : report.sla.toFixed(2),
                    report.incidentCount,
                    this.formatDuration(report.downtimeSeconds),
                    this.formatDuration(report.mttrSeconds),
                ]),
            ];
            const csv = rows.map((row) => row.map((value) => {
                const text = String(value ?? "");
                return `"${text.replaceAll('"', '""')}"`;
            }).join(",")).join("\r\n");
            const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `sla-mttr-${this.year}-${String(this.month).padStart(2, "0")}.csv`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        },

        printReport() {
            window.print();
        },
    },
};
</script>

<style lang="scss" scoped>
/* eslint-disable vue-scoped-css/no-unused-selector -- Print selectors target Layout ancestors. */
.report-header,
.report-actions {
    display: flex;
    align-items: center;
    gap: 12px;
}

.report-header {
    justify-content: space-between;
    margin-bottom: 16px;
}

.filters {
    margin-bottom: 16px;
}

.summary-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
    margin-bottom: 16px;
}

.summary-card {
    text-align: center;
}

.summary-label {
    font-size: 0.85rem;
    opacity: 0.75;
}

.summary-value {
    font-size: 1.5rem;
    font-weight: 700;
}

.report-table-wrapper {
    overflow-x: auto;
}

.report-table {
    min-width: 720px;
}

.print-title {
    display: none;
}

@media (max-width: 991.98px) {
    .summary-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 575.98px) {
    .report-header {
        align-items: stretch;
        flex-direction: column;
    }

    .report-actions {
        flex-wrap: wrap;
    }

    .summary-grid {
        grid-template-columns: 1fr;
    }
}

@media print {
    .no-print,
    header,
    nav,
    .bottom-nav {
        display: none !important;
    }

    .print-title {
        display: block;
        margin-bottom: 16px;
    }

    .sla-report {
        width: 100%;
    }

    .shadow-box {
        box-shadow: none;
        border: 1px solid #ccc;
    }

    .summary-grid {
        grid-template-columns: repeat(4, 1fr);
    }
}
</style>
