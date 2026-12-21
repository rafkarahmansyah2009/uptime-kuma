<template>
    <div class="incident-ops-wrapper mb-3">
        <!-- Panel Tiket Aktif -->
        <div v-if="isDown || incident" class="incident-acknowledgement shadow-box mb-3">
            <div class="incident-header">
                <div>
                    <h2 class="h5 mb-1">Incident Operations</h2>
                    <span v-if="incident?.acknowledgedAt" class="badge bg-success">
                        Acknowledged — {{ incident.acknowledgedBy }} · {{ formatDate(incident.acknowledgedAt) }}
                    </span>
                    <span v-else-if="escalated" class="badge bg-warning text-dark">Escalated</span>
                    <span v-else-if="isDown" class="badge bg-danger">Down — unacknowledged</span>
                </div>

                <button
                    v-if="isDown && !incident?.acknowledgedAt && canOperate"
                    type="button"
                    class="btn btn-danger"
                    :disabled="loading"
                    @click="acknowledge"
                >
                    Acknowledge Ticket
                </button>
            </div>

            <div v-if="incident?.acknowledgedAt" class="rca-section">
                <label class="form-label" for="incident-rca">RCA Notes (Root Cause Analysis)</label>
                <textarea
                    id="incident-rca"
                    v-model="rcaDraft"
                    class="form-control"
                    rows="4"
                    :readonly="!canOperate"
                    placeholder="Root cause, impact, and resolution steps..."
                />
                <div class="rca-actions">
                    <button
                        v-if="canOperate"
                        type="button"
                        class="btn btn-primary btn-sm"
                        :disabled="loading"
                        @click="saveRca"
                    >
                        Save RCA
                    </button>
                    <button
                        v-if="canOperate && incident && !incident.resolvedAt"
                        type="button"
                        class="btn btn-outline-normal btn-sm"
                        :disabled="loading"
                        @click="resolveIncident"
                    >
                        Mark as Resolved
                    </button>
                </div>
                <div v-if="incident.rcaUpdatedAt" class="muted-meta rca-updated">
                    Last updated {{ formatDate(incident.rcaUpdatedAt) }}
                </div>
            </div>

            <div v-if="timelineSteps.length > 0" class="timeline-section">
                <h3 class="h6 mb-2 timeline-heading">Ticket Activity Timeline</h3>
                <ul class="timeline-list">
                    <li
                        v-for="step in timelineSteps"
                        :key="step.key"
                        class="timeline-item"
                        :class="'is-' + step.tone"
                    >
                        <span class="timeline-dot" aria-hidden="true" />
                        <div class="timeline-content">
                            <div class="timeline-title-row">
                                <span class="timeline-title">{{ step.label }}</span>
                                <span v-if="step.time" class="timeline-time">{{ step.time }}</span>
                            </div>
                            <div v-if="step.detail" class="timeline-detail">{{ step.detail }}</div>
                        </div>
                    </li>
                </ul>
            </div>
        </div>

        <!-- Incident History Panel -->
        <div class="incident-history shadow-box">
            <div class="history-header">
                <div>
                    <h2 class="h5 mb-1">Incident / Ticket History</h2>
                    <div class="muted-meta">
                        <template v-if="history.length > 0">
                            Showing {{ history.length }} recent ticket{{ history.length === 1 ? "" : "s" }} (WIB)
                        </template>
                        <template v-else>
                            Showing up to 100 recent tickets (WIB)
                        </template>
                    </div>
                </div>

                <button
                    type="button"
                    class="btn btn-outline-normal btn-sm"
                    :disabled="history.length === 0"
                    @click="exportCsv"
                >
                    Export CSV (Excel)
                </button>
            </div>

            <div v-if="historyLoading && history.length === 0" class="empty-state">
                Loading incident history...
            </div>
            <div v-else-if="history.length === 0" class="empty-state">
                No incident history yet.
            </div>
            <div v-else class="table-responsive history-table-wrap">
                <table class="table table-hover align-middle mb-0 history-table">
                    <thead>
                        <tr>
                            <th>Status</th>
                            <th>Start Time (WIB)</th>
                            <th>PIC &amp; Ack Time</th>
                            <th>Resolved Time (WIB)</th>
                            <th>Recovery Duration</th>
                            <th>RCA Notes</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="item in paginatedHistory" :key="item.id">
                            <td>
                                <span class="badge" :class="statusBadgeClass(item)">
                                    {{ statusLabel(item) }}
                                </span>
                            </td>
                            <td class="text-nowrap">{{ formatDate(item.createdAt) || "-" }}</td>
                            <td class="text-nowrap">{{ formatPicAck(item) }}</td>
                            <td class="text-nowrap">{{ item.resolvedAt ? formatDate(item.resolvedAt) : "-" }}</td>
                            <td class="text-nowrap">{{ formatDuration(item.createdAt, item.resolvedAt) }}</td>
                            <td class="rca-cell">{{ item.rca || "-" }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div v-if="history.length > pageSize" class="history-pagination">
                <button
                    type="button"
                    class="btn btn-outline-normal btn-sm"
                    :disabled="currentPage <= 1"
                    @click="currentPage--"
                >
                    Previous
                </button>
                <span class="pagination-info">
                    Page {{ currentPage }} of {{ totalPages }}
                </span>
                <button
                    type="button"
                    class="btn btn-outline-normal btn-sm"
                    :disabled="currentPage >= totalPages"
                    @click="currentPage++"
                >
                    Next
                </button>
            </div>
        </div>
    </div>
</template>

<script>
export default {
    name: "IncidentAcknowledgement",
    props: {
        monitorId: {
            type: Number,
            required: true,
        },
        monitorName: {
            type: String,
            default: "",
        },
        isDown: {
            type: Boolean,
            default: false,
        },
        defaultPic: {
            type: String,
            default: "",
        },
    },
    data() {
        return {
            incident: null,
            rcaDraft: "",
            loading: false,
            loadSequence: 0,
            historySequence: 0,
            historyLoading: false,
            history: [],
            currentPage: 1,
            pageSize: 10,
            escalated: false,
        };
    },
    computed: {
        canOperate() {
            return this.$root.opsRole !== "viewer";
        },
        totalPages() {
            return Math.max(1, Math.ceil(this.history.length / this.pageSize));
        },
        paginatedHistory() {
            const start = (this.currentPage - 1) * this.pageSize;
            return this.history.slice(start, start + this.pageSize);
        },
        resolvedMonitorName() {
            return (
                this.monitorName
                || this.$root.monitorList?.[this.monitorId]?.name
                || `monitor-${this.monitorId}`
            );
        },
        timelineSteps() {
            if (!this.incident) {
                return [];
            }

            const steps = [];
            if (this.incident.createdAt) {
                steps.push({
                    key: "open",
                    label: "Open",
                    time: this.formatDate(this.incident.createdAt),
                    detail: "Incident ticket opened when monitor went down",
                    tone: "danger",
                });
            }

            if (this.incident.acknowledgedAt) {
                steps.push({
                    key: "ack",
                    label: "Acknowledged by PIC",
                    time: this.formatDate(this.incident.acknowledgedAt),
                    detail: `PIC: ${this.incident.acknowledgedBy || "Technician"}`,
                    tone: "info",
                });
            }

            if (this.escalated || this.incident.escalated) {
                steps.push({
                    key: "escalated",
                    label: "Escalated",
                    time: "",
                    detail: "Escalation threshold exceeded",
                    tone: "warning",
                });
            }

            if (this.incident.rcaUpdatedAt) {
                steps.push({
                    key: "rca",
                    label: "RCA Updated",
                    time: this.formatDate(this.incident.rcaUpdatedAt),
                    detail: this.incident.rca ? "RCA notes saved" : "RCA updated",
                    tone: "primary",
                });
            }

            if (this.incident.resolvedAt) {
                steps.push({
                    key: "resolved",
                    label: "Resolved",
                    time: this.formatDate(this.incident.resolvedAt),
                    detail: `Recovery duration: ${this.formatDuration(this.incident.createdAt, this.incident.resolvedAt)}`,
                    tone: "success",
                });
            }

            return steps;
        },
    },
    watch: {
        monitorId: {
            immediate: true,
            handler() {
                this.incident = null;
                this.rcaDraft = "";
                this.loading = false;
                this.escalated = false;
                this.history = [];
                this.currentPage = 1;
                this.refreshAll();
            },
        },
        isDown(newVal, oldVal) {
            if (newVal !== oldVal) {
                this.refreshAll();
            }
        },
    },
    methods: {
        socketCallback(callback) {
            const socket = this.$root.getSocket();
            if (!socket) {
                callback({ ok: false, msg: "Socket is not ready" });
                return null;
            }
            return socket;
        },

        refreshAll() {
            this.loadSequence++;
            this.historySequence++;
            this.loadIncident(this.monitorId, this.loadSequence);
            this.loadHistory(this.monitorId, this.historySequence);
        },

        loadIncident(monitorID, sequence) {
            const socket = this.socketCallback(() => {});
            if (!socket) {
                setTimeout(() => {
                    if (this.monitorId === monitorID && sequence === this.loadSequence) {
                        this.loadIncident(monitorID, sequence);
                    }
                }, 250);
                return;
            }

            socket.emit("getMonitorOpsIncident", monitorID, this.isDown, (res) => {
                if (this.monitorId !== monitorID || sequence !== this.loadSequence) {
                    return;
                }
                if (res.ok) {
                    this.incident = res.incident;
                    this.rcaDraft = res.incident?.rca || "";
                    this.escalated = !!res.escalated;
                } else if (res.msg) {
                    this.$root.toastError(res.msg);
                }
            });
        },

        loadHistory(monitorID, sequence) {
            const socket = this.socketCallback(() => {});
            if (!socket) {
                setTimeout(() => {
                    if (this.monitorId === monitorID && sequence === this.historySequence) {
                        this.loadHistory(monitorID, sequence);
                    }
                }, 250);
                return;
            }

            this.historyLoading = true;
            socket.emit("getMonitorOpsIncidentHistory", monitorID, 100, (res) => {
                if (this.monitorId !== monitorID || sequence !== this.historySequence) {
                    return;
                }
                this.historyLoading = false;
                if (res.ok) {
                    this.history = Array.isArray(res.history) ? res.history : [];
                    if (this.currentPage > this.totalPages) {
                        this.currentPage = this.totalPages;
                    }
                } else if (res.msg) {
                    this.$root.toastError(res.msg);
                }
            });
        },

        acknowledge() {
            const socket = this.socketCallback(() => {});
            if (!socket) {
                return;
            }

            const monitorID = this.monitorId;
            this.loading = true;
            socket.emit("acknowledgeMonitorIncident", monitorID, this.defaultPic, (res) => {
                this.loading = false;
                if (this.monitorId !== monitorID) {
                    return;
                }
                if (res.ok) {
                    this.incident = res.incident;
                    this.rcaDraft = res.incident?.rca || "";
                    this.escalated = !!res.incident?.escalated;
                    this.historySequence++;
                    this.loadHistory(monitorID, this.historySequence);
                } else if (res.msg) {
                    this.$root.toastError(res.msg);
                }
            });
        },

        saveRca() {
            const socket = this.socketCallback(() => {});
            if (!socket) {
                return;
            }

            const monitorID = this.monitorId;
            this.loading = true;
            socket.emit("saveMonitorIncidentRca", monitorID, this.rcaDraft, (res) => {
                this.loading = false;
                if (this.monitorId !== monitorID) {
                    return;
                }
                if (res.ok) {
                    this.incident = res.incident;
                    this.historySequence++;
                    this.loadHistory(monitorID, this.historySequence);
                } else if (res.msg) {
                    this.$root.toastError(res.msg);
                }
            });
        },

        resolveIncident() {
            const socket = this.socketCallback(() => {});
            if (!socket) {
                return;
            }

            const monitorID = this.monitorId;
            this.loading = true;
            socket.emit("resolveMonitorIncident", monitorID, (res) => {
                this.loading = false;
                if (this.monitorId !== monitorID) {
                    return;
                }
                if (res.ok) {
                    this.incident = null;
                    this.rcaDraft = "";
                    this.escalated = false;
                    this.historySequence++;
                    this.loadHistory(monitorID, this.historySequence);
                } else if (res.msg) {
                    this.$root.toastError(res.msg);
                }
            });
        },

        parseDate(value) {
            if (!value) {
                return null;
            }
            const normalizedValue = typeof value === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
                ? value.replace(" ", "T") + "Z"
                : value;
            const date = new Date(normalizedValue);
            return Number.isNaN(date.getTime()) ? null : date;
        },

        formatDate(value) {
            if (!value) {
                return "";
            }
            const date = this.parseDate(value);
            if (!date) {
                return String(value);
            }

            const formatted = new Intl.DateTimeFormat("id-ID", {
                timeZone: "Asia/Jakarta",
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: false,
            }).format(date);

            return `${formatted} WIB`;
        },

        formatDuration(startValue, endValue) {
            const start = this.parseDate(startValue);
            const end = this.parseDate(endValue);
            if (!start || !end) {
                return "-";
            }

            const totalSeconds = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
            const days = Math.floor(totalSeconds / 86400);
            const hours = Math.floor((totalSeconds % 86400) / 3600);
            const minutes = Math.floor((totalSeconds % 3600) / 60);
            const seconds = totalSeconds % 60;

            const parts = [];
            if (days > 0) {
                parts.push(`${days}d`);
            }
            if (hours > 0) {
                parts.push(`${hours}h`);
            }
            if (minutes > 0) {
                parts.push(`${minutes}m`);
            }
            if (seconds > 0 || parts.length === 0) {
                parts.push(`${seconds}s`);
            }
            return parts.join(" ");
        },

        formatPicAck(item) {
            if (!item?.acknowledgedAt) {
                return "-";
            }
            const pic = item.acknowledgedBy || "Technician";
            return `${pic} · ${this.formatDate(item.acknowledgedAt)}`;
        },

        statusLabel(item) {
            if (item?.resolvedAt) {
                return "Resolved";
            }
            if (item?.acknowledgedAt) {
                return "Acknowledged";
            }
            if (item?.escalated) {
                return "Escalated";
            }
            return "Open";
        },

        statusBadgeClass(item) {
            if (item?.resolvedAt) {
                return "bg-secondary";
            }
            if (item?.acknowledgedAt) {
                return "bg-success";
            }
            if (item?.escalated) {
                return "bg-warning text-dark";
            }
            return "bg-danger";
        },

        escapeCsvCell(value) {
            let text = value === null || value === undefined ? "" : String(value);
            if (text.length > 1 && /^[=+\-@\t\r]/.test(text)) {
                text = `'${text}`;
            }
            if (/[",\n\r]/.test(text)) {
                return `"${text.replace(/"/g, "\"\"")}"`;
            }
            return text;
        },

        getWibDateStamp() {
            const parts = new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Jakarta",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
            }).formatToParts(new Date());
            const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
            return `${map.year}${map.month}${map.day}`;
        },

        exportCsv() {
            if (this.history.length === 0) {
                return;
            }

            const headers = [
                "Status",
                "Start Time (WIB)",
                "PIC & Ack Time",
                "Resolved Time (WIB)",
                "Recovery Duration",
                "RCA Notes",
            ];

            const rows = this.history.map((item) => [
                this.statusLabel(item),
                this.formatDate(item.createdAt) || "-",
                this.formatPicAck(item),
                item.resolvedAt ? this.formatDate(item.resolvedAt) : "-",
                this.formatDuration(item.createdAt, item.resolvedAt),
                item.rca || "-",
            ]);

            const csvLines = [
                headers.map((cell) => this.escapeCsvCell(cell)).join(","),
                ...rows.map((row) => row.map((cell) => this.escapeCsvCell(cell)).join(",")),
            ];

            const csvContent = "\uFEFF" + csvLines.join("\r\n");
            const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);

            const safeMonitorName = this.resolvedMonitorName
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-+|-+$/g, "") || `monitor-${this.monitorId}`;
            const fileName = `incident-history-${safeMonitorName}-${this.getWibDateStamp()}.csv`;

            const link = document.createElement("a");
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        },
    },
};
</script>

<style lang="scss" scoped>
@import "../assets/vars.scss";

.incident-header,
.history-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
}

.rca-section {
    margin-top: 16px;
}

.rca-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
}

.muted-meta {
    color: #5c6670;
    font-size: 0.85rem;
}

.rca-updated {
    margin-top: 8px;
}

.timeline-section {
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px solid #dee2e6;
}

.timeline-heading {
    color: #212529;
    font-weight: 600;
}

.timeline-list {
    list-style: none;
    margin: 0;
    padding: 0;
}

.timeline-item {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding-bottom: 12px;

    &:last-child {
        padding-bottom: 0;
    }

    &:not(:last-child)::before {
        content: "";
        position: absolute;
        left: 5px;
        top: 14px;
        bottom: 0;
        width: 2px;
        background-color: #dee2e6;
    }
}

.timeline-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    margin-top: 4px;
    flex-shrink: 0;
    background-color: #6c757d;
}

.timeline-item.is-danger .timeline-dot {
    background-color: $danger;
}

.timeline-item.is-info .timeline-dot {
    background-color: #0d6efd;
}

.timeline-item.is-warning .timeline-dot {
    background-color: $warning;
}

.timeline-item.is-primary .timeline-dot {
    background-color: $primary;
}

.timeline-item.is-success .timeline-dot {
    background-color: #198754;
}

.timeline-content {
    flex: 1;
    min-width: 0;
}

.timeline-title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
}

.timeline-title {
    font-weight: 600;
    color: #212529;
}

.timeline-time {
    font-size: 0.85rem;
    color: #5c6670;
}

.timeline-detail {
    font-size: 0.875rem;
    color: #495057;
    margin-top: 2px;
}

.empty-state {
    margin-top: 14px;
    padding: 16px;
    border-radius: 8px;
    background-color: #f8f9fa;
    color: #495057;
    font-size: 0.92rem;
}

.history-table-wrap {
    margin-top: 14px;
    -webkit-overflow-scrolling: touch;
}

.history-pagination {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid #dee2e6;
}

.pagination-info {
    font-size: 0.875rem;
    color: #495057;
    font-weight: 500;
}

.history-table {
    min-width: 720px;
    color: #212529;

    thead th {
        font-size: 0.85rem;
        font-weight: 600;
        color: #495057;
        border-bottom-color: #dee2e6;
        white-space: nowrap;
    }

    tbody td {
        font-size: 0.9rem;
        border-color: #e9ecef;
        vertical-align: top;
    }

    .rca-cell {
        min-width: 200px;
        max-width: 340px;
        white-space: pre-wrap;
        word-break: break-word;
    }
}

.dark {
    .muted-meta,
    .timeline-time {
        color: #9aa4b2;
    }

    .timeline-section {
        border-top-color: $dark-border-color;
    }

    .timeline-heading,
    .timeline-title {
        color: #e6edf3;
    }

    .timeline-detail {
        color: $dark-font-color;
    }

    .timeline-item:not(:last-child)::before {
        background-color: $dark-border-color;
    }

    .empty-state {
        background-color: $dark-bg2;
        color: $dark-font-color;
        border: 1px solid $dark-border-color;
    }

    .history-table {
        color: #e6edf3;

        --bs-table-bg: transparent;
        --bs-table-color: #e6edf3;
        --bs-table-hover-color: #ffffff;
        --bs-table-hover-bg: #{$dark-bg2};

        thead th {
            color: $dark-font-color;
            border-bottom-color: $dark-border-color;
        }

        tbody td {
            color: #e6edf3;
            border-color: $dark-border-color;
        }
    }

    .history-pagination {
        border-top-color: $dark-border-color;
    }

    .pagination-info {
        color: $dark-font-color;
    }
}

@media (max-width: 767.98px) {
    .incident-header,
    .history-header {
        align-items: stretch;
        flex-direction: column;
    }

    .history-pagination {
        justify-content: space-between;
    }
}
</style>
