<template>
    <div v-if="downMonitors.length > 0" class="critical-alert-banner mb-3" role="alert">
        <div class="alert-main">
            <div class="alert-title">
                <strong>Critical Alert:</strong>
                {{ downMonitors.length }} monitor{{ downMonitors.length === 1 ? "" : "s" }} DOWN
            </div>
            <div v-if="displayNames" class="alert-names">{{ displayNames }}</div>
        </div>

        <div class="alert-actions">
            <button type="button" class="btn btn-light btn-sm" @click="$emit('view-down')">
                Lihat Monitor Down
            </button>
            <button type="button" class="btn btn-outline-light btn-sm" @click="toggleMuted">
                {{ muted ? "Unmute Alarm" : "Mute Alarm" }}
            </button>
        </div>
    </div>
</template>

<script>
export default {
    name: "CriticalAlertBanner",
    props: {
        downMonitors: {
            type: Array,
            default: () => [],
        },
    },
    emits: ["view-down"],
    data() {
        return {
            muted: localStorage.getItem("dashboardAlertMuted") === "true",
            previousDownIDs: [],
            initialized: false,
            audioContext: null,
        };
    },
    computed: {
        displayNames() {
            const names = this.downMonitors.map((monitor) => monitor.name).filter(Boolean);
            const shown = names.slice(0, 3);
            if (names.length > shown.length) {
                shown.push(`+${names.length - shown.length} lagi`);
            }
            return shown.join(", ");
        },
    },
    watch: {
        downMonitors: {
            immediate: true,
            handler(monitors) {
                const downIDs = monitors.map((monitor) => String(monitor.id));

                if (!this.initialized) {
                    this.previousDownIDs = downIDs;
                    this.initialized = true;
                    return;
                }

                const newDown = downIDs.some((id) => !this.previousDownIDs.includes(id));
                this.previousDownIDs = downIDs;

                if (newDown && !this.muted) {
                    this.playAlarm();
                }
            },
        },
    },
    beforeUnmount() {
        if (this.audioContext) {
            try {
                this.audioContext.close();
            } catch (error) {
                // Browser may already have closed the audio context.
            }
        }
    },
    methods: {
        toggleMuted() {
            this.muted = !this.muted;
            localStorage.setItem("dashboardAlertMuted", String(this.muted));

            if (!this.muted) {
                this.prepareAudioContext();
            }
        },

        prepareAudioContext() {
            try {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                if (!AudioContext) {
                    return;
                }
                if (!this.audioContext) {
                    this.audioContext = new AudioContext();
                }
                if (this.audioContext.state === "suspended") {
                    this.audioContext.resume().catch(() => {});
                }
            } catch (error) {
                // Autoplay policies or unavailable audio hardware should not break the dashboard.
            }
        },

        async playAlarm() {
            try {
                this.prepareAudioContext();
                if (!this.audioContext || this.audioContext.state !== "running") {
                    return;
                }

                const oscillator = this.audioContext.createOscillator();
                const gain = this.audioContext.createGain();
                const now = this.audioContext.currentTime;

                oscillator.frequency.setValueAtTime(880, now);
                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
                oscillator.connect(gain);
                gain.connect(this.audioContext.destination);
                oscillator.start(now);
                oscillator.stop(now + 0.19);
            } catch (error) {
                // Keep dashboard and console free of autoplay/audio-device failures.
            }
        },
    },
};
</script>

<style lang="scss" scoped>
.critical-alert-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 14px 16px;
    border-radius: 10px;
    color: #fff;
    background: #b42318;
    border: 1px solid rgba(255, 255, 255, 0.35);
    box-shadow: 0 8px 24px rgba(180, 35, 24, 0.25);
}

.alert-title {
    font-size: 1.05rem;
}

.alert-names {
    margin-top: 2px;
    font-size: 0.85rem;
    opacity: 0.9;
}

.alert-actions {
    display: flex;
    flex: 0 0 auto;
    gap: 8px;
}

@media (max-width: 767.98px) {
    .critical-alert-banner {
        align-items: stretch;
        flex-direction: column;
    }

    .alert-actions {
        flex-wrap: wrap;
    }
}
</style>
