<template>
    <div class="audit-log-page">
        <h1 class="mb-3">Audit Log &amp; IT Ops</h1>

        <div v-if="effectiveRole === 'admin'" class="shadow-box mb-3">
            <h2 class="h5">Operational Roles</h2>
            <div class="table-responsive">
                <div class="roles-list-scroll">
                    <table class="table table-borderless">
                        <thead><tr><th>User</th><th>Role</th><th></th></tr></thead>
                        <tbody>
                            <tr v-for="user in users" :key="user.username">
                                <td>
                                    {{ user.username }}
                                    <span v-if="user.username === currentUsername" class="text-secondary">(You)</span>
                                </td>
                                <td>
                                    <select
                                        v-model="user.draftRole"
                                        class="form-select form-select-sm"
                                        aria-label="Role"
                                        :disabled="user.username === currentUsername || user.saving"
                                    >
                                        <option value="admin">admin</option>
                                        <option value="operator">operator</option>
                                        <option value="viewer">viewer</option>
                                    </select>
                                </td>
                                <td>
                                    <button
                                        type="button"
                                        class="btn btn-sm btn-primary"
                                        :disabled="user.username === currentUsername || user.saving || user.draftRole === user.role"
                                        @click="saveRole(user)"
                                    >
                                        Save
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
            <hr />
            <h3 class="h6">Tambah Akun Baru</h3>
            <form class="row g-3 align-items-end" @submit.prevent="createUser">
                <div class="col-md-4">
                    <label class="form-label" for="new-it-ops-username">Username</label>
                    <input id="new-it-ops-username" v-model="newUser.username" type="text" class="form-control" autocomplete="username" />
                </div>
                <div class="col-md-4">
                    <label class="form-label" for="new-it-ops-password">Password</label>
                    <input id="new-it-ops-password" v-model="newUser.password" type="password" class="form-control" minlength="8" autocomplete="new-password" />
                </div>
                <div class="col-md-2">
                    <label class="form-label" for="new-it-ops-role">Role</label>
                    <select id="new-it-ops-role" v-model="newUser.role" class="form-select">
                        <option value="admin">admin</option>
                        <option value="operator">operator</option>
                        <option value="viewer">viewer</option>
                    </select>
                </div>
                <div class="col-md-2">
                    <button type="submit" class="btn btn-primary w-100" :disabled="creatingUser">
                        {{ creatingUser ? "Creating..." : "Tambah Akun" }}
                    </button>
                </div>
            </form>
            <div v-if="createUserMessage" class="mt-3" :class="createUserMessageClass" role="status">
                {{ createUserMessage }}
            </div>
        </div>

        <div v-if="effectiveRole !== 'viewer'" class="shadow-box mb-3">
            <h2 class="h5">Escalation Rules</h2>
            <div class="row g-3 align-items-end">
                <div class="col-md-6">
                    <label class="form-label" for="escalation-monitor">Monitor</label>
                    <select id="escalation-monitor" v-model="selectedMonitor" class="form-select" @change="loadRule">
                        <option value="">Select monitor</option>
                        <option v-for="monitor in monitors" :key="monitor.id" :value="String(monitor.id)">
                            {{ monitor.name }}
                        </option>
                    </select>
                </div>
                <div class="col-md-3">
                    <label class="form-label" for="escalation-minutes">Escalate after (minutes)</label>
                    <input id="escalation-minutes" v-model.number="thresholdMinutes" type="number" min="1" class="form-control" />
                </div>
                <div class="col-md-3">
                    <button
                        type="button"
                        class="btn btn-primary"
                        :disabled="!selectedMonitor || savingRule || !ruleDirty"
                        @click="saveRule"
                    >
                        Save Rule
                    </button>
                </div>
            </div>
        </div>

        <div class="shadow-box">
            <h2 class="h5">IT Ops Activity Audit Log</h2>
            <div class="table-responsive audit-log-table-wrapper">
                <table v-if="logs.length > 0" class="table table-borderless mb-0 audit-log-table">
                    <thead><tr><th>Time (WIB)</th><th>User</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
                    <tbody>
                        <tr v-for="log in paginatedLogs" :key="log.id">
                            <td>{{ formatWib(log.created_at) }}</td>
                            <td>{{ log.username }}</td>
                            <td>{{ log.action }}</td>
                            <td>{{ log.target }}</td>
                            <td>{{ log.details }}</td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="text-secondary text-center py-4">No audit activity yet.</div>
            </div>
            <div
                v-if="logs.length > pageSize"
                class="audit-log-pagination mt-3 d-flex align-items-center"
            >
                <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary me-2"
                    :disabled="currentPage === 1"
                    @click="previousPage"
                >
                    Previous
                </button>
                <span class="text-secondary me-1">Page {{ currentPage }} of {{ totalPages }}</span>
                <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary"
                    :disabled="currentPage === totalPages"
                    @click="nextPage"
                >
                    Next
                </button>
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
            currentUsername: "",
            users: [],
            logs: [],
            monitors: [],
            selectedMonitor: "",
            thresholdMinutes: 15,
            savedThresholdMinutes: null,
            savingRule: false,
            currentPage: 1,
            pageSize: 10,
            newUser: {
                username: "",
                password: "",
                role: "viewer",
            },
            creatingUser: false,
            createUserMessage: "",
            createUserMessageClass: "",
        };
    },
    computed: {
        effectiveRole() {
            return this.$root.opsRole || this.role;
        },
        ruleDirty() {
            if (!this.selectedMonitor) {
                return false;
            }
            if (this.savedThresholdMinutes === null) {
                return true;
            }
            return Number(this.thresholdMinutes) !== Number(this.savedThresholdMinutes);
        },
        totalPages() {
            return Math.max(1, Math.ceil(this.logs.length / this.pageSize));
        },
        paginatedLogs() {
            const start = (this.currentPage - 1) * this.pageSize;
            return this.logs.slice(start, start + this.pageSize);
        },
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
                if (res && res.ok) {
                    this.role = res.role;
                    this.currentUsername = res.username || this.$root.username || "";
                    if (this.$root.opsRole !== res.role) {
                        this.$root.opsRole = res.role;
                    }
                    this.users = (res.users || []).map((user) => ({
                        username: user.username,
                        role: user.role,
                        draftRole: user.role,
                        saving: false,
                    }));
                }
                this.loadLogs();
            });
        },
        loadLogs() {
            const socket = this.$root.getSocket();
            socket.emit("getItOpsAuditLogs", (res) => {
                if (res.ok) {
                    this.logs = res.logs || [];
                    // Mulai ulang dari halaman 1 agar aktivitas terbaru langsung muncul
                    this.currentPage = 1;
                }
            });
        },
        previousPage() {
            if (this.currentPage > 1) {
                this.currentPage--;
            }
        },
        nextPage() {
            if (this.currentPage < this.totalPages) {
                this.currentPage++;
            }
        },
        saveRole(user) {
            const newRole = user.draftRole;
            if (!["admin", "operator", "viewer"].includes(newRole)) {
                this.$root.toastError("Invalid role");
                return;
            }
            if (newRole === user.role) {
                return;
            }
            if (user.username === this.currentUsername) {
                this.$root.toastError("Cannot change your own account role");
                return;
            }
            if (user.saving) {
                return;
            }
            user.saving = true;
            this.$root.getSocket().emit("setItOpsUserRole", user.username, newRole, (res) => {
                user.saving = false;
                if (!res || !res.ok) {
                    user.draftRole = user.role;
                    this.$root.toastError((res && res.msg) || "Failed to update role");
                    return;
                }
                user.role = newRole;
                this.loadLogs();
            });
        },
        createUser() {
            const username = this.newUser.username.trim();
            const password = this.newUser.password;
            if (!username) {
                this.showCreateUserMessage("Username tidak boleh kosong", false);
                return;
            }
            if (password.length < 8) {
                this.showCreateUserMessage("Password minimal 8 karakter", false);
                return;
            }
            if (!["admin", "operator", "viewer"].includes(this.newUser.role) || this.creatingUser) {
                return;
            }

            this.creatingUser = true;
            this.createUserMessage = "";
            this.$root.getSocket().emit("createItOpsUser", username, password, this.newUser.role, (res) => {
                this.creatingUser = false;
                if (!res || !res.ok) {
                    this.showCreateUserMessage((res && res.msg) || "Gagal membuat akun", false);
                    return;
                }
                this.showCreateUserMessage(`Akun ${res.username} berhasil dibuat`, true);
                this.newUser = {
                    username: "",
                    password: "",
                    role: "viewer",
                };
                this.loadState();
            });
        },
        showCreateUserMessage(message, success) {
            this.createUserMessage = message;
            this.createUserMessageClass = success ? "text-success" : "text-danger";
            if (success) {
                this.$root.toastSuccess(message);
            } else {
                this.$root.toastError(message);
            }
        },
        loadRule() {
            if (!this.selectedMonitor) {
                return;
            }
            this.savedThresholdMinutes = null;
            this.$root.getSocket().emit("getEscalationRule", Number(this.selectedMonitor), (res) => {
                if (res && res.ok && res.rule) {
                    this.thresholdMinutes = res.rule.thresholdMinutes;
                    this.savedThresholdMinutes = Number(res.rule.thresholdMinutes);
                } else {
                    this.thresholdMinutes = 15;
                    this.savedThresholdMinutes = null;
                }
            });
        },
        saveRule() {
            if (!this.selectedMonitor || this.savingRule) {
                return;
            }
            const threshold = Number(this.thresholdMinutes);
            if (!Number.isInteger(threshold) || threshold < 1) {
                this.$root.toastError("Invalid escalation threshold");
                return;
            }
            if (this.savedThresholdMinutes !== null && threshold === this.savedThresholdMinutes) {
                return;
            }
            this.savingRule = true;
            this.$root.getSocket().emit("setEscalationRule", Number(this.selectedMonitor), threshold, (res) => {
                this.savingRule = false;
                if (!res || !res.ok) {
                    this.$root.toastError((res && res.msg) || "Failed to save escalation rule");
                    return;
                }
                this.savedThresholdMinutes = threshold;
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

.roles-list-scroll {
    max-height: 280px;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    border: 1px solid #dee2e6;
    border-radius: 0.25rem;
}
</style>
