<template>
    <div class="server-asset-fields my-4">
        <h2 class="mb-2">Server Asset Metadata (Mini CMDB)</h2>
        <p class="text-secondary">Optional metadata to assist operations and asset tracking.</p>

        <div class="row g-3">
            <div class="col-md-6">
                <label class="form-label" for="asset-local-ip">Local IP</label>
                <input
                    id="asset-local-ip"
                    :value="modelValue.localIp || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('localIp', $event)"
                />
            </div>
            <div class="col-md-6">
                <label class="form-label" for="asset-vpn-ip">Tailscale / VPN IP</label>
                <input
                    id="asset-vpn-ip"
                    :value="modelValue.tailscaleIp || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('tailscaleIp', $event)"
                />
            </div>
            <div class="col-md-6">
                <label class="form-label" for="asset-os">Operating System</label>
                <input
                    id="asset-os"
                    :value="modelValue.operatingSystem || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('operatingSystem', $event)"
                />
            </div>
            <div class="col-md-6">
                <label class="form-label" for="asset-location">Host / VM Location</label>
                <input
                    id="asset-location"
                    :value="modelValue.hostLocation || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('hostLocation', $event)"
                />
            </div>
            <div class="col-12">
                <label class="form-label" for="asset-pic">Application PIC</label>
                <input
                    id="asset-pic"
                    :value="modelValue.applicationPic || ''"
                    type="text"
                    class="form-control"
                    @input="updateField('applicationPic', $event)"
                />
            </div>
            <div class="col-12">
                <label class="form-label" for="asset-runbook">Runbook / Troubleshooting SOP</label>
                <textarea
                    id="asset-runbook"
                    :value="modelValue.runbook || ''"
                    class="form-control"
                    rows="7"
                    placeholder="Example: 1) SSH to server&#10;2) Check service status&#10;3) Restart container"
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
