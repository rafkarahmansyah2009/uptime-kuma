<template>
    <div v-if="isDown || incident" class="incident-acknowledgement shadow-box mb-3">
        <div class="incident-header">
            <div>
                <h2 class="h5 mb-1">Incident Operations</h2>
                <span v-if="incident?.acknowledgedAt" class="badge bg-success">
                    Acknowledged — {{ incident.acknowledgedBy }} · {{ formatDate(incident.acknowledgedAt) }}
                </span>
                    <span v-else-if="escalated" class="badge bg-warning text-dark">Escalated</span>
                <span v-else-if="isDown" class="badge bg-danger">Down — belum acknowledged</span>
            </div>

            <button
                    v-if="isDown && !incident?.acknowledgedAt && canOperate"
                type="button"
                class="btn btn-danger"
                :disabled="loading"
                @click="acknowledge"
            >
                Acknowledge / Ambil Tiket
            </button>
        </div>

        <div v-if="incident?.acknowledgedAt" class="rca-section">
            <label class="form-label" for="incident-rca">Catatan RCA (Root Cause Analysis)</label>
            <textarea
                id="incident-rca"
                v-model="rcaDraft"
                class="form-control"
                rows="5"
                placeholder="Akar masalah, dampak, dan langkah solusi..."
            />
            <div class="rca-actions">
                <button v-if="canOperate" type="button" class="btn btn-primary btn-sm" :disabled="loading" @click="saveRca">
                    Simpan RCA
                </button>
                <button
                    v-if="isDown && canOperate"
                    type="button"
                    class="btn btn-outline-normal btn-sm"
                    :disabled="loading"
                    @click="resolveIncident"
                >
                    Tandai Selesai
                </button>
            </div>
            <div v-if="incident.rcaUpdatedAt" class="text-secondary rca-updated">
                Terakhir diperbarui {{ formatDate(incident.rcaUpdatedAt) }}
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
            escalated: false,
        };
    },
    computed: {
        canOperate() {
            return this.$root.opsRole !== "viewer";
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
                this.loadSequence++;
                this.loadIncident(this.monitorId, this.loadSequence);
            },
        },
    },
    methods: {
        socketCallback(callback) {
            const socket = this.$root.getSocket();
            if (!socket) {
                callback({ ok: false, msg: "Socket belum siap" });
                return null;
            }
            return socket;
        },

        loadIncident(monitorID, sequence) {
            const socket = this.socketCallback(() => {});
            if (!socket) {
                setTimeout(() => {
                    if (this.monitorId === monitorID) {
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
                }
            });
        },

        formatDate(value) {
            if (!value) {
                return "";
            }

            const normalizedValue = typeof value === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
                ? value.replace(" ", "T") + "Z"
                : value;
            const date = new Date(normalizedValue);

            if (Number.isNaN(date.getTime())) {
                return value;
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
    },
};
</script>

<style lang="scss" scoped>
.incident-header {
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
    gap: 8px;
    margin-top: 10px;
}

.rca-updated {
    margin-top: 8px;
    font-size: 0.85rem;
}

@media (max-width: 767.98px) {
    .incident-header {
        align-items: stretch;
        flex-direction: column;
    }
}
</style>
