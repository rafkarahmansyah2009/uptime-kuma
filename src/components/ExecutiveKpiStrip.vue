<template>
    <div class="executive-kpi-strip shadow-box mb-3">
        <div class="row g-0">
            <div class="kpi-item col-6 col-lg-3">
                <div class="kpi-label">Services Up</div>
                <div class="kpi-value text-primary">{{ servicesUp }}</div>
            </div>
            <div class="kpi-item col-6 col-lg-3">
                <div class="kpi-label">Active Incident</div>
                <div class="kpi-value" :class="activeIncident > 0 ? 'text-danger' : 'text-secondary'">
                    {{ activeIncident }}
                </div>
            </div>
            <div class="kpi-item col-6 col-lg-3">
                <div class="kpi-label">Avg Latency</div>
                <div class="kpi-value">{{ formattedAverageLatency }}</div>
            </div>
            <div class="kpi-item col-6 col-lg-3">
                <div class="kpi-label">Overall Uptime</div>
                <div class="kpi-value">{{ formattedOverallUptime }}</div>
            </div>
        </div>
    </div>
</template>

<script>
export default {
    name: "ExecutiveKpiStrip",
    computed: {
        servicesUp() {
            return this.safeCount(this.$root.stats?.up);
        },

        activeIncident() {
            return this.safeCount(this.$root.stats?.down);
        },

        averageLatency() {
            const values = Object.values(this.$root.avgPingList || {})
                .filter((value) => value !== null && value !== undefined && value !== "")
                .map((value) => Number(value))
                .filter((value) => Number.isFinite(value) && value >= 0);

            if (values.length === 0) {
                return null;
            }

            return values.reduce((sum, value) => sum + value, 0) / values.length;
        },

        formattedAverageLatency() {
            if (this.averageLatency === null) {
                return "-";
            }
            return `${Math.round(this.averageLatency)} ms`;
        },

        overallUptime() {
            const monitors = this.$root.monitorList || {};
            const uptimeValues = Object.entries(this.$root.uptimeList || {})
                .filter(([key]) => key.endsWith("_24"))
                .filter(([key]) => {
                    const monitor = monitors[key.slice(0, -3)];
                    return monitor && monitor.type !== "group" && monitor.active !== false;
                })
                .map(([, value]) => value)
                .filter((value) => value !== null && value !== undefined && value !== "")
                .map((value) => Number(value))
                .filter((value) => Number.isFinite(value));

            if (uptimeValues.length === 0) {
                return null;
            }

            const averageRatio = uptimeValues.reduce((sum, value) => sum + value, 0) / uptimeValues.length;
            return Math.min(100, Math.max(0, averageRatio * 100));
        },

        formattedOverallUptime() {
            const uptime = this.overallUptime;
            if (uptime === null) {
                return "-";
            }
            return `${Number.isInteger(uptime) ? uptime : uptime.toFixed(1)}%`;
        },
    },

    methods: {
        safeCount(value) {
            const count = Number(value);
            return Number.isFinite(count) && count >= 0 ? count : 0;
        },
    },
};
</script>

<style lang="scss" scoped>
.executive-kpi-strip {
    padding: 8px 0;
}

.kpi-item {
    padding: 12px 16px;
    text-align: center;
    border-right: 1px solid var(--bs-border-color);

    &:nth-child(2n) {
        border-right: 0;
    }

    &:nth-last-child(-n + 2) {
        margin-top: 8px;
    }
}

.kpi-label {
    font-size: 0.85rem;
    opacity: 0.75;
}

.kpi-value {
    font-size: 1.65rem;
    font-weight: 700;
    line-height: 1.2;
}

@media (min-width: 992px) {
    .kpi-item {
        border-right: 1px solid var(--bs-border-color);

        &:nth-last-child(-n + 2) {
            margin-top: 0;
        }

        &:last-child {
            border-right: 0;
        }
    }
}
</style>
