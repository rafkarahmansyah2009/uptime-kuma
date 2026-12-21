<template>
    <div v-if="filteredMonitors.length > 0" class="noc-wallboard">
        <router-link
            v-for="monitor in filteredMonitors"
            :key="monitor.id"
            :to="`/dashboard/${monitor.id}`"
            class="wallboard-card shadow-box"
        >
            <div class="wallboard-card-header">
                <div class="monitor-name">{{ monitor.name }}</div>
                <span class="badge status-badge" :class="statusClass(monitor.id)">
                    {{ statusText(monitor.id) }}
                </span>
            </div>

            <div v-if="getGroupName(monitor)" class="group-name">
                <span class="text-secondary">Grup:</span> {{ getGroupName(monitor) }}
            </div>

            <div class="wallboard-metrics">
                <div>
                    <span class="metric-label">Latency</span>
                    <strong>{{ formatLatency(monitor.id) }}</strong>
                </div>
                <div>
                    <span class="metric-label">Uptime 24 jam</span>
                    <strong>{{ formatUptime(monitor.id) }}</strong>
                </div>
            </div>
        </router-link>
    </div>
    <div v-else class="wallboard-empty text-center text-secondary py-5">
        Tidak ada monitor yang cocok
    </div>
</template>

<script>
import { DOWN, MAINTENANCE, PENDING, UP } from "../util.ts";

export default {
    name: "NocWallboard",
    props: {
        monitors: {
            type: Object,
            default: () => ({}),
        },
        activeFilter: {
            type: String,
            default: "all",
        },
        searchText: {
            type: String,
            default: "",
        },
    },
    computed: {
        filteredMonitors() {
            const query = this.searchText.trim().toLowerCase();

            return Object.values(this.monitors).filter((monitor) => {
                if (monitor.type === "group" || monitor.active === false) {
                    return false;
                }
                const status = this.$root.lastHeartbeatList?.[monitor.id]?.status;

                if (this.activeFilter === "down" && status !== DOWN) {
                    return false;
                }
                if (this.activeFilter === "pending" && status !== PENDING) {
                    return false;
                }
                if (this.activeFilter === "maintenance" && status !== MAINTENANCE) {
                    return false;
                }

                if (!query) {
                    return true;
                }

                const tags = (monitor.tags || [])
                    .map((tag) => [tag.name, tag.value])
                    .flat()
                    .filter((value) => value != null)
                    .join(" ");
                const searchableText = [monitor.name, this.getGroupName(monitor), tags]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();

                return searchableText.includes(query);
            });
        },
    },
    methods: {
        getGroupName(monitor) {
            if (monitor.parent == null) {
                return "";
            }
            return this.monitors[monitor.parent]?.name || "";
        },

        statusText(monitorID) {
            const status = this.$root.lastHeartbeatList?.[monitorID]?.status;

            if (status === UP) {
                return "Up";
            }
            if (status === DOWN) {
                return "Down";
            }
            if (status === PENDING) {
                return "Pending";
            }
            if (status === MAINTENANCE) {
                return "Maintenance";
            }
            return "Unknown";
        },

        statusClass(monitorID) {
            const status = this.$root.lastHeartbeatList?.[monitorID]?.status;

            if (status === UP) {
                return "bg-primary";
            }
            if (status === DOWN) {
                return "bg-danger";
            }
            if (status === PENDING) {
                return "bg-warning text-dark";
            }
            if (status === MAINTENANCE) {
                return "bg-maintenance";
            }
            return "bg-secondary";
        },

        formatLatency(monitorID) {
            const raw = this.$root.avgPingList?.[monitorID];
            if (raw === null || raw === undefined || raw === "") {
                return "—";
            }
            const value = Number(raw);
            return Number.isFinite(value) && value >= 0 ? `${Math.round(value)} ms` : "—";
        },

        formatUptime(monitorID) {
            const raw = this.$root.uptimeList?.[`${monitorID}_24`];
            if (raw === null || raw === undefined || raw === "") {
                return "—";
            }
            const value = Number(raw);
            if (!Number.isFinite(value)) {
                return "—";
            }
            const percentage = Math.min(100, Math.max(0, value * 100));
            return `${Number.isInteger(percentage) ? percentage : percentage.toFixed(1)}%`;
        },
    },
};
</script>

<style lang="scss" scoped>
.noc-wallboard {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 16px;
}

.wallboard-card {
    color: inherit;
    text-decoration: none;
    min-height: 150px;
    padding: 16px;
    transition: transform 120ms ease, box-shadow 120ms ease;

    &:hover,
    &:focus-visible {
        color: inherit;
        transform: translateY(-2px);
    }
}

.wallboard-card-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
}

.monitor-name {
    font-size: 1.05rem;
    font-weight: 700;
    overflow-wrap: anywhere;
}

.status-badge {
    flex: 0 0 auto;
}

.group-name {
    margin-top: 8px;
    font-size: 0.85rem;
}

.wallboard-metrics {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-top: 18px;

    strong {
        display: block;
        font-size: 1.15rem;
    }
}

.metric-label {
    display: block;
    font-size: 0.75rem;
    opacity: 0.75;
}
</style>
