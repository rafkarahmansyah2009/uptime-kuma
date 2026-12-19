<template>
    <div class="audit-log-page">
        <h1 class="mb-3">Audit Log &amp; IT Ops</h1>

        <div v-if="role === 'admin'" class="shadow-box mb-3">
            <h2 class="h5">Role Operasional</h2>
            <div class="table-responsive">
                <table class="table table-borderless">
                    <thead><tr><th>User</th><th>Role</th><th></th></tr></thead>
                    <tbody>
                        <tr v-for="user in users" :key="user.username">
                            <td>{{ user.username }}</td>
                            <td>
                                <select v-model="user.role" class="form-select form-select-sm" aria-label="Role">
                                    <option value="admin">admin</option>
                                    <option value="operator">operator</option>
                                    <option value="viewer">viewer</option>
                                </select>
                            </td>
                            <td>
                                <button type="button" class="btn btn-sm btn-primary" @click="saveRole(user)">Simpan</button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <div v-if="role !== 'viewer'" class="shadow-box mb-3">
            <h2 class="h5">Aturan Eskalasi</h2>
            <div class="row g-3 align-items-end">
                <div class="col-md-6">
                    <label class="form-label" for="escalation-monitor">Monitor</label>
                    <select id="escalation-monitor" v-model="selectedMonitor" class="form-select" @change="loadRule">
                        <option value="">Pilih monitor</option>
                        <option v-for="monitor in monitors" :key="monitor.id" :value="String(monitor.id)">
                            {{ monitor.name }}
                        </option>
                    </select>
                </div>
                <div class="col-md-3">
                    <label class="form-label" for="escalation-minutes">Escalate setelah (menit)</label>
                    <input id="escalation-minutes" v-model.number="thresholdMinutes" type="number" min="1" class="form-control" />
                </div>
                <div class="col-md-3">
                    <button type="button" class="btn btn-primary" :disabled="!selectedMonitor" @click="saveRule">Simpan Aturan</button>
                </div>
            </div>
        </div>

        <div class="shadow-box">
            <h2 class="h5">Audit Log Aktivitas IT Ops</h2>
            <div class="table-responsive audit-log-table-wrapper">
                <table v-if="logs.length > 0" class="table table-borderless mb-0 audit-log-table">
                    <thead><tr><th>Waktu WIB</th><th>User</th><th>Aksi</th><th>Target</th><th>Detail</th></tr></thead>
                    <tbody>
                        <tr v-for="log in logs" :key="log.id">
                            <td>{{ formatWib(log.created_at) }}</td>
                            <td>{{ log.username }}</td>
                            <td>{{ log.action }}</td>
                            <td>{{ log.target }}</td>
                            <td>{{ log.details }}</td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="text-secondary text-center py-4">Belum ada aktivitas audit.</div>
            </div>
        </div>
    </div>
</template>

<script>
export default {
    name: "AuditLog",
    data() {
        return {
            role: "viewer",
            users: [],
            logs: [],
            monitors: [],
            selectedMonitor: "",
            thresholdMinutes: 15,
        };
    },
    mounted() {
        this.monitors = Object.values(this.$root.monitorList || {})
            .filter((monitor) => monitor.type !== "group")
            .sort((a, b) => a.name.localeCompare(b.name));
        this.loadState();
    },
    methods: {
        socket(callback) {
            const socket = this.$root.getSocket();
            if (!socket) {
                setTimeout(callback, 250);
                return null;
            }
            return socket;
        },
        loadState() {
            const socket = this.socket(() => this.loadState());
            if (!socket) {
                return;
            }
            socket.emit("getItOpsState", (res) => {
                if (res.ok) {
                    this.role = res.role;
                    this.users = res.users || [];
                }
                this.loadLogs();
            });
        },
        loadLogs() {
            const socket = this.$root.getSocket();
            socket.emit("getItOpsAuditLogs", (res) => {
                if (res.ok) {
                    this.logs = res.logs || [];
                }
            });
        },
        saveRole(user) {
            this.$root.getSocket().emit("setItOpsUserRole", user.username, user.role, (res) => {
                if (!res.ok) {
                    this.$root.toastError(res.msg);
                    return;
                }
                this.loadLogs();
            });
        },
        loadRule() {
            if (!this.selectedMonitor) {
                return;
            }
            this.$root.getSocket().emit("getEscalationRule", Number(this.selectedMonitor), (res) => {
                if (res.ok && res.rule) {
                    this.thresholdMinutes = res.rule.thresholdMinutes;
                } else {
                    this.thresholdMinutes = 15;
                }
            });
        },
        saveRule() {
            this.$root.getSocket().emit("setEscalationRule", Number(this.selectedMonitor), this.thresholdMinutes, (res) => {
                if (!res.ok) {
                    this.$root.toastError(res.msg);
                    return;
                }
                this.loadLogs();
            });
        },
        formatWib(value) {
            if (!value) {
                return "-";
            }
            const normalized = String(value).includes("T") ? String(value) : String(value).replace(" ", "T") + "Z";
            const date = new Date(normalized);
            if (Number.isNaN(date.getTime())) {
                return value;
            }
            const formatted = new Intl.DateTimeFormat("id-ID", {
                timeZone: "Asia/Jakarta",
                dateStyle: "short",
                timeStyle: "medium",
                hour12: false,
            }).format(date);
            return `${formatted} WIB`;
        },
    },
};
</script>

<style lang="scss" scoped>
.audit-log-page {
    max-width: 1200px;
}

.audit-log-table-wrapper {
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
}

.audit-log-table {
    min-width: 560px;
}
</style>
