<template>
    <div class="server-asset-details mb-3">
        <div class="asset-card shadow-box">
            <h2 class="h4 mb-3">Server Asset Card</h2>
            <dl class="asset-grid mb-0">
                <div>
                    <dt>IP Lokal</dt>
                    <dd>{{ valueOrPlaceholder(config.localIp) }}</dd>
                </div>
                <div>
                    <dt>IP Tailscale / VPN</dt>
                    <dd>{{ valueOrPlaceholder(config.tailscaleIp) }}</dd>
                </div>
                <div>
                    <dt>OS / Sistem Operasi</dt>
                    <dd>{{ valueOrPlaceholder(config.operatingSystem) }}</dd>
                </div>
                <div>
                    <dt>Host / Lokasi VM</dt>
                    <dd>{{ valueOrPlaceholder(config.hostLocation) }}</dd>
                </div>
                <div class="asset-grid-full">
                    <dt>PIC Aplikasi</dt>
                    <dd>{{ valueOrPlaceholder(config.applicationPic) }}</dd>
                </div>
            </dl>
        </div>

        <div class="runbook-card shadow-box mt-3">
            <div class="runbook-tabs" role="tablist">
                <button
                    type="button"
                    class="btn btn-sm"
                    :class="activeTab === 'runbook' ? 'btn-primary active' : 'btn-outline-normal'"
                    role="tab"
                    :aria-selected="activeTab === 'runbook'"
                    @click="activeTab = 'runbook'"
                >
                    Runbook / SOP
                </button>
            </div>
            <div v-if="runbook" class="runbook-content">{{ runbook }}</div>
            <div v-else class="runbook-placeholder text-secondary">
                Runbook / SOP belum diisi. Tambahkan langkah penanganan melalui halaman edit monitor.
            </div>
        </div>
    </div>
</template>

<script>
export default {
    name: "ServerAssetDetails",
    props: {
        config: {
            type: Object,
            default: () => ({}),
        },
    },
    data() {
        return {
            activeTab: "runbook",
        };
    },
    computed: {
        runbook() {
            return typeof this.config.runbook === "string" ? this.config.runbook.trim() : "";
        },
    },
    methods: {
        valueOrPlaceholder(value) {
            return typeof value === "string" && value.trim() ? value : "Belum diisi";
        },
    },
};
</script>

<style lang="scss" scoped>
.asset-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;

    dt {
        font-size: 0.78rem;
        opacity: 0.75;
    }

    dd {
        margin: 2px 0 0;
        overflow-wrap: anywhere;
    }
}

.asset-grid-full {
    grid-column: 1 / -1;
}

.runbook-content,
.runbook-placeholder {
    margin-top: 12px;
}

.runbook-content {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.runbook-tabs {
    display: flex;
}

.runbook-tabs .btn {
    border-radius: 50rem;
}

.runbook-tabs .btn-primary {
    color: #064e3b;
    background-color: #5cdd8b;
    border-color: #5cdd8b;
    font-weight: 600;
}

@media (max-width: 767.98px) {
    .asset-grid {
        grid-template-columns: 1fr;
    }

    .asset-grid-full {
        grid-column: auto;
    }
}
</style>
