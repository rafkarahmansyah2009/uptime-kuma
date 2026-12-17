<template>
    <div class="server-asset-fields my-4">
        <h2 class="mb-2">Server Asset Metadata (CMDB Mini)</h2>
        <p class="text-secondary">Metadata opsional untuk membantu operasi dan pencatatan aset.</p>

        <div class="row g-3">
            <div class="col-md-6">
                <label class="form-label" for="asset-local-ip">IP Lokal</label>
                <input
                    id="asset-local-ip"
                    :value="modelValue.localIp || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('localIp', $event)"
                />
            </div>
            <div class="col-md-6">
                <label class="form-label" for="asset-vpn-ip">IP Tailscale / VPN</label>
                <input
                    id="asset-vpn-ip"
                    :value="modelValue.tailscaleIp || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('tailscaleIp', $event)"
                />
            </div>
            <div class="col-md-6">
                <label class="form-label" for="asset-os">OS / Sistem Operasi</label>
                <input
                    id="asset-os"
                    :value="modelValue.operatingSystem || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('operatingSystem', $event)"
                />
            </div>
            <div class="col-md-6">
                <label class="form-label" for="asset-location">Host / Lokasi VM</label>
                <input
                    id="asset-location"
                    :value="modelValue.hostLocation || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('hostLocation', $event)"
                />
            </div>
            <div class="col-12">
                <label class="form-label" for="asset-pic">PIC Aplikasi</label>
                <input
                    id="asset-pic"
                    :value="modelValue.applicationPic || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('applicationPic', $event)"
                />
            </div>
            <div class="col-12">
                <label class="form-label" for="asset-runbook">Runbook / SOP Penanganan</label>
                <textarea
                    id="asset-runbook"
                    :value="modelValue.runbook || ''"
                    class="form-control"
                    rows="7"
                    placeholder="Contoh: 1) SSH ke server&#10;2) Periksa service&#10;3) Restart container"
                    @input="updateField('runbook', $event)"
                />
            </div>
        </div>
    </div>
</template>

<script>
export default {
    name: "ServerAssetFields",
    props: {
        modelValue: {
            type: Object,
            default: () => ({}),
        },
    },
    emits: ["update:modelValue"],
    methods: {
        updateField(field, event) {
            this.$emit("update:modelValue", {
                ...this.modelValue,
                [field]: event.target.value,
            });
        },
    },
};
</script>
