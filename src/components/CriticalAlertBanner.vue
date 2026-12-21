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
            <span v-if="audioState === 'suspended'" class="audio-status">Alarm audio ditahan browser</span>
            <span v-if="fallbackNotice" class="audio-status audio-status-warn">{{ fallbackNotice }}</span>
            <button
                type="button"
                class="btn btn-light btn-sm alarm-settings-btn"
                title="Pengaturan alarm"
                aria-label="Pengaturan alarm"
                @click="settingsOpen = true"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <circle cx="12" cy="12" r="3" />
                    <path
                        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
                    />
                </svg>
            </button>
            <button type="button" class="btn btn-light btn-sm" @click="$emit('view-down')">
                Lihat Monitor Down
            </button>
            <button type="button" class="btn btn-outline-light btn-sm" @click="testAlarm">
                Test Alarm
            </button>
            <button
                v-if="downMonitors.length > 0 && !acknowledged"
                type="button"
                class="btn btn-outline-light btn-sm"
                @click="acknowledgeAlarm"
            >
                Acknowledge
            </button>
            <button type="button" class="btn btn-outline-light btn-sm" @click="toggleMuted">
                {{ muted ? "Unmute Alarm" : "Mute Alarm" }}
            </button>
        </div>

        <div v-if="settingsOpen" class="alarm-settings-overlay" @click.self="settingsOpen = false">
            <div class="alarm-settings-modal" role="dialog" aria-modal="true" aria-label="Pengaturan Alarm">
                <div class="alarm-settings-header">
                    <strong>Pengaturan Alarm</strong>
                    <button type="button" class="alarm-settings-close" aria-label="Tutup" @click="settingsOpen = false">
                        &times;
                    </button>
                </div>

                <div class="alarm-settings-body">
                    <div class="alarm-field">
                        <label class="alarm-label">Mode Sumber Suara</label>
                        <div class="alarm-mode-options">
                            <label class="alarm-radio">
                                <input v-model="settings.mode" type="radio" value="preset" @change="onSettingsChanged" />
                                Preset Bawaan
                            </label>
                            <label class="alarm-radio">
                                <input v-model="settings.mode" type="radio" value="custom" @change="onSettingsChanged" />
                                Upload Audio Custom
                            </label>
                        </div>
                    </div>

                    <div v-if="settings.mode === 'preset'" class="alarm-field">
                        <label class="alarm-label" for="alarm-preset">Preset Suara</label>
                        <select
                            id="alarm-preset"
                            v-model="settings.preset"
                            class="form-control form-control-sm"
                            @change="onSettingsChanged"
                        >
                            <option value="soft-beep">Soft Beep (1 beep lembut)</option>
                            <option value="double-alert">Double Alert (2 beep cepat)</option>
                            <option value="noc-siren">NOC Siren (nada naik-turun)</option>
                            <option value="urgent-pulse">Urgent Pulse (3 beep pendek)</option>
                        </select>
                    </div>

                    <div v-else class="alarm-field">
                        <label class="alarm-label" for="alarm-custom-file">File Audio Custom (.mp3 / .wav / .ogg, maks 2 MB)</label>
                        <input
                            id="alarm-custom-file"
                            type="file"
                            accept="audio/*"
                            class="form-control form-control-sm"
                            @change="onCustomFileSelected"
                        />
                        <div v-if="customFileError" class="alarm-error">{{ customFileError }}</div>
                        <div v-else-if="customFileName" class="alarm-file-row">
                            <span class="alarm-file-name" :title="customFileName">{{ customFileName }}</span>
                            <button type="button" class="btn btn-outline-danger btn-sm" @click="removeCustomAudio">
                                Hapus Audio Custom
                            </button>
                        </div>
                        <div v-else class="alarm-hint">Belum ada audio custom. Pilih file untuk mengunggah.</div>
                    </div>

                    <div class="alarm-field">
                        <label class="alarm-label" for="alarm-volume">
                            Volume: {{ settings.volume }}%
                        </label>
                        <input
                            id="alarm-volume"
                            v-model.number="settings.volume"
                            type="range"
                            min="0"
                            max="100"
                            step="1"
                            class="alarm-slider"
                            @input="onSettingsChanged"
                        />
                    </div>

                    <div class="alarm-field">
                        <label class="alarm-label" for="alarm-interval">Interval Pengulangan</label>
                        <select
                            id="alarm-interval"
                            v-model.number="settings.intervalMs"
                            class="form-control form-control-sm"
                            @change="onSettingsChanged"
                        >
                            <option :value="1500">Setiap 1.5 detik</option>
                            <option :value="3000">Setiap 3 detik</option>
                            <option :value="5000">Setiap 5 detik</option>
                            <option :value="10000">Setiap 10 detik</option>
                        </select>
                    </div>
                </div>

                <div class="alarm-settings-footer">
                    <span v-if="settingsNotice" class="alarm-hint">{{ settingsNotice }}</span>
                    <div class="alarm-settings-actions">
                        <button type="button" class="btn btn-outline-secondary btn-sm" @click="resetAlarmSettings">
                            Reset Default
                        </button>
                        <button type="button" class="btn btn-primary btn-sm" @click="testAlarm">
                            Coba Suara
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" @click="settingsOpen = false">
                            Tutup
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
let sharedAudioContext = null;

const SETTINGS_STORAGE_KEY = "criticalAlertSettings";
const CUSTOM_AUDIO_DB_NAME = "CriticalAlertAudio";
const CUSTOM_AUDIO_STORE = "files";
const CUSTOM_AUDIO_KEY = "custom";
const MAX_CUSTOM_AUDIO_SIZE = 2 * 1024 * 1024;
const DEFAULT_SETTINGS = {
    mode: "preset",
    preset: "soft-beep",
    volume: 70,
    intervalMs: 3000,
};
const VALID_INTERVALS = [1500, 3000, 5000, 10000];

const PRESET_PATTERNS = {
    "soft-beep": [{ freq: 880, type: "sine", start: 0, duration: 0.22 }],
    "double-alert": [
        { freq: 660, type: "triangle", start: 0, duration: 0.16 },
        { freq: 880, type: "triangle", start: 0.22, duration: 0.16 },
    ],
    "noc-siren": [
        { freq: 520, type: "sawtooth", start: 0, duration: 0.28 },
        { freq: 780, type: "sawtooth", start: 0.3, duration: 0.28 },
        { freq: 520, type: "sawtooth", start: 0.6, duration: 0.28 },
        { freq: 780, type: "sawtooth", start: 0.9, duration: 0.28 },
    ],
    "urgent-pulse": [
        { freq: 1200, type: "square", start: 0, duration: 0.09 },
        { freq: 1200, type: "square", start: 0.13, duration: 0.09 },
        { freq: 1200, type: "square", start: 0.26, duration: 0.09 },
    ],
};

/**
 * Read a localStorage key safely, returning null when storage is unavailable.
 * @param {string} key Storage key.
 * @returns {string|null} Stored value or null.
 */
function safeLocalStorageGet(key) {
    try {
        return localStorage.getItem(key);
    } catch (error) {
        return null;
    }
}

/**
 * Write a localStorage key safely, ignoring quota/private-mode failures.
 * @param {string} key Storage key.
 * @param {string} value Value to store.
 * @returns {void}
 */
function safeLocalStorageSet(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch (error) {
        // Quota/private-mode failures must not break the dashboard.
    }
}

/**
 * Open (or create) the IndexedDB database used for custom alarm audio.
 * @returns {Promise<IDBDatabase>} Open database handle.
 */
function openCustomAudioDB() {
    return new Promise((resolve, reject) => {
        try {
            const request = indexedDB.open(CUSTOM_AUDIO_DB_NAME, 1);
            request.onupgradeneeded = () => {
                request.result.createObjectStore(CUSTOM_AUDIO_STORE);
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        } catch (error) {
            reject(error);
        }
    });
}

/**
 * Read the stored custom audio record from IndexedDB.
 * @returns {Promise<object|null>} Stored record or null.
 */
function idbGetCustomFile() {
    return openCustomAudioDB().then(
        (db) =>
            new Promise((resolve, reject) => {
                try {
                    const tx = db.transaction(CUSTOM_AUDIO_STORE, "readonly");
                    const request = tx.objectStore(CUSTOM_AUDIO_STORE).get(CUSTOM_AUDIO_KEY);
                    request.onsuccess = () => resolve(request.result || null);
                    request.onerror = () => reject(request.error);
                    tx.oncomplete = () => db.close();
                    tx.onerror = () => db.close();
                } catch (error) {
                    reject(error);
                }
            })
    );
}

/**
 * Persist a custom audio record into IndexedDB.
 * @param {object} record Record containing name, type, size and data.
 * @returns {Promise<void>} Resolves when the write completes.
 */
function idbSaveCustomFile(record) {
    return openCustomAudioDB().then(
        (db) =>
            new Promise((resolve, reject) => {
                try {
                    const tx = db.transaction(CUSTOM_AUDIO_STORE, "readwrite");
                    tx.objectStore(CUSTOM_AUDIO_STORE).put(record, CUSTOM_AUDIO_KEY);
                    tx.oncomplete = () => {
                        db.close();
                        resolve();
                    };
                    tx.onerror = () => {
                        db.close();
                        reject(tx.error);
                    };
                } catch (error) {
                    reject(error);
                }
            })
    );
}

/**
 * Delete the stored custom audio record from IndexedDB.
 * @returns {Promise<void>} Resolves when the delete completes.
 */
function idbDeleteCustomFile() {
    return openCustomAudioDB().then(
        (db) =>
            new Promise((resolve, reject) => {
                try {
                    const tx = db.transaction(CUSTOM_AUDIO_STORE, "readwrite");
                    tx.objectStore(CUSTOM_AUDIO_STORE).delete(CUSTOM_AUDIO_KEY);
                    tx.oncomplete = () => {
                        db.close();
                        resolve();
                    };
                    tx.onerror = () => {
                        db.close();
                        reject(tx.error);
                    };
                } catch (error) {
                    reject(error);
                }
            })
    );
}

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
            muted: safeLocalStorageGet("dashboardAlertMuted") === "true",
            acknowledged: false,
            alarmInterval: null,
            audioState: "unknown",
            downSignature: "",
            settingsOpen: false,
            settingsNotice: "",
            fallbackNotice: "",
            customFileName: "",
            customFileError: "",
            customAudio: null,
            customObjectUrl: null,
            customAudioReady: false,
            disposed: false,
            settings: this.loadSettings(),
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
                const signature = [...downIDs].sort().join(",");
                if (signature !== this.downSignature) {
                    this.downSignature = signature;
                    this.acknowledged = false;
                }
                this.syncAlarm();
            },
        },
    },
    mounted() {
        window.addEventListener("pointerdown", this.handleFirstUserGesture);
        window.addEventListener("keydown", this.handleFirstUserGesture);
        this.restoreCustomAudio();
    },
    beforeUnmount() {
        this.disposed = true;
        this.stopAlarm();
        this.revokeCustomObjectUrl();
        window.removeEventListener("pointerdown", this.handleFirstUserGesture);
        window.removeEventListener("keydown", this.handleFirstUserGesture);
        if (sharedAudioContext) {
            try {
                sharedAudioContext.close();
            } catch (error) {
                // Browser may already have closed the audio context.
            }
            sharedAudioContext = null;
        }
    },
    methods: {
        loadSettings() {
            const defaults = { ...DEFAULT_SETTINGS };
            try {
                const raw = safeLocalStorageGet(SETTINGS_STORAGE_KEY);
                if (!raw) {
                    return defaults;
                }
                const parsed = JSON.parse(raw);
                return {
                    mode: parsed.mode === "custom" ? "custom" : "preset",
                    preset: PRESET_PATTERNS[parsed.preset] ? parsed.preset : defaults.preset,
                    volume:
                        Number.isFinite(parsed.volume) && parsed.volume >= 0 && parsed.volume <= 100
                            ? Math.round(parsed.volume)
                            : defaults.volume,
                    intervalMs: VALID_INTERVALS.includes(parsed.intervalMs)
                        ? parsed.intervalMs
                        : defaults.intervalMs,
                };
            } catch (error) {
                return defaults;
            }
        },

        persistSettings() {
            safeLocalStorageSet(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
        },

        onSettingsChanged() {
            this.persistSettings();
            this.settingsNotice = "";
            this.fallbackNotice = "";
            if (this.settings.mode === "preset") {
                this.customFileError = "";
            }
            // Terapkan perubahan langsung ke loop alarm tanpa timer dobel.
            if (this.alarmInterval) {
                window.clearInterval(this.alarmInterval);
                this.alarmInterval = null;
            }
            this.syncAlarm();
        },

        resetAlarmSettings() {
            this.settings = { ...DEFAULT_SETTINGS };
            this.persistSettings();
            this.customFileError = "";
            this.settingsNotice = "";
            this.fallbackNotice = "";
            if (this.alarmInterval) {
                window.clearInterval(this.alarmInterval);
                this.alarmInterval = null;
            }
            this.syncAlarm();
        },

        handleFirstUserGesture() {
            window.removeEventListener("pointerdown", this.handleFirstUserGesture);
            window.removeEventListener("keydown", this.handleFirstUserGesture);
            this.prepareAudioContext();
        },

        toggleMuted() {
            this.muted = !this.muted;
            safeLocalStorageSet("dashboardAlertMuted", String(this.muted));

            if (this.muted) {
                this.stopAlarm();
            } else {
                this.prepareAudioContext();
                this.syncAlarm();
            }
        },

        acknowledgeAlarm() {
            this.acknowledged = true;
            this.stopAlarm();
        },

        testAlarm() {
            this.prepareAudioContext().then(() => this.playAlarm());
        },

        syncAlarm() {
            if (this.downMonitors.length === 0 || this.muted || this.acknowledged) {
                this.stopAlarm();
                return;
            }
            this.startAlarm();
        },

        startAlarm() {
            if (this.alarmInterval) {
                return;
            }
            this.playAlarm();
            this.alarmInterval = window.setInterval(() => this.playAlarm(), this.settings.intervalMs);
        },

        stopAlarm() {
            if (this.alarmInterval) {
                window.clearInterval(this.alarmInterval);
                this.alarmInterval = null;
            }
            if (this.customAudio && !this.customAudio.paused) {
                try {
                    this.customAudio.pause();
                    this.customAudio.currentTime = 0;
                } catch (error) {
                    // Playback may already be stopped by the browser.
                }
            }
        },

        async prepareAudioContext() {
            try {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                if (!AudioContext) {
                    return;
                }
                if (!sharedAudioContext) {
                    sharedAudioContext = new AudioContext();
                }
                sharedAudioContext.onstatechange = () => {
                    this.audioState = sharedAudioContext ? sharedAudioContext.state : "closed";
                };
                this.audioState = sharedAudioContext.state;
                if (sharedAudioContext.state === "suspended") {
                    await sharedAudioContext.resume();
                    this.audioState = sharedAudioContext.state;
                }
            } catch (error) {
                // Autoplay policies or unavailable audio hardware should not break the dashboard.
            }
        },

        async playAlarm() {
            if (this.settings.mode === "custom") {
                await this.playCustomAudio();
                return;
            }
            await this.playPresetSound(this.settings.preset);
        },

        async playCustomAudio() {
            if (!this.customAudio || !this.customAudioReady) {
                this.playPresetFallback("Audio custom belum siap, memakai preset Soft Beep.");
                return;
            }
            await this.prepareAudioContext();
            if (this.audioState === "suspended") {
                // Browser autoplay policy blocks audio until the next user gesture; show the indicator without blaming the file.
                this.fallbackNotice = "";
                return;
            }
            try {
                this.customAudio.volume = Math.min(1, Math.max(0, this.settings.volume / 100));
                // Cegah suara bertumpuk: jika masih memutar, tunggu selesai.
                if (!this.customAudio.paused) {
                    return;
                }
                this.fallbackNotice = "";
                const playPromise = this.customAudio.play();
                if (playPromise && typeof playPromise.catch === "function") {
                    playPromise.catch((error) => {
                        if (error && error.name === "NotAllowedError") {
                            this.audioState = "suspended";
                            this.fallbackNotice = "";
                            return;
                        }
                        this.playPresetFallback("Audio custom gagal diputar, memakai preset Soft Beep.");
                    });
                }
            } catch (error) {
                if (error && error.name === "NotAllowedError") {
                    this.audioState = "suspended";
                    this.fallbackNotice = "";
                    return;
                }
                this.playPresetFallback("Audio custom gagal diputar, memakai preset Soft Beep.");
            }
        },

        async playPresetFallback(notice) {
            this.fallbackNotice = notice;
            await this.playPresetSound("soft-beep");
        },

        async playPresetSound(presetName) {
            try {
                await this.prepareAudioContext();
                if (!sharedAudioContext || sharedAudioContext.state !== "running") {
                    return;
                }

                const pattern = PRESET_PATTERNS[presetName] || PRESET_PATTERNS["soft-beep"];
                const now = sharedAudioContext.currentTime;
                const maxGain = (this.settings.volume / 100) * 0.25;
                const noteDuration = Math.max(...pattern.map((note) => note.start + note.duration));
                const totalDuration = Math.ceil((noteDuration + 0.05) * 10) / 10;

                const masterGain = sharedAudioContext.createGain();
                masterGain.gain.setValueAtTime(maxGain, now);
                masterGain.connect(sharedAudioContext.destination);

                pattern.forEach((note) => {
                    const oscillator = sharedAudioContext.createOscillator();
                    const gain = sharedAudioContext.createGain();
                    const start = now + note.start;
                    const end = start + note.duration;

                    oscillator.type = note.type;
                    oscillator.frequency.setValueAtTime(note.freq, start);
                    gain.gain.setValueAtTime(0.0001, start);
                    gain.gain.linearRampToValueAtTime(1, start + 0.01);
                    gain.gain.linearRampToValueAtTime(0.0001, end);
                    oscillator.connect(gain);
                    gain.connect(masterGain);
                    oscillator.start(start);
                    oscillator.stop(end + 0.02);
                });

                // Lepaskan master gain setelah semua nada selesai.
                masterGain.gain.setValueAtTime(maxGain, now + totalDuration);
                masterGain.gain.linearRampToValueAtTime(0.0001, now + totalDuration + 0.05);
            } catch (error) {
                // Keep dashboard and console free of autoplay/audio-device failures.
            }
        },

        async onCustomFileSelected(event) {
            this.customFileError = "";
            this.settingsNotice = "";
            const file = event.target.files && event.target.files[0];
            event.target.value = "";
            if (!file) {
                return;
            }
            if (!file.type || !file.type.startsWith("audio/")) {
                this.customFileError = "File harus berupa audio (.mp3 / .wav / .ogg).";
                return;
            }
            if (file.size > MAX_CUSTOM_AUDIO_SIZE) {
                this.customFileError = "Ukuran file maksimal 2 MB.";
                return;
            }
            try {
                const buffer = await file.arrayBuffer();
                const record = {
                    name: file.name,
                    type: file.type,
                    size: file.size,
                    data: buffer,
                    savedAt: Date.now(),
                };
                await idbSaveCustomFile(record);
                this.applyCustomAudio(record);
                this.customFileName = file.name;
                this.settingsNotice = "Audio custom tersimpan.";
                this.settings.mode = "custom";
                this.onSettingsChanged();
            } catch (error) {
                this.customFileError = "Gagal menyimpan audio custom (IndexedDB tidak tersedia atau penuh).";
            }
        },

        applyCustomAudio(record) {
            if (this.disposed) {
                return;
            }
            this.revokeCustomObjectUrl();
            try {
                const blob = new Blob([record.data], { type: record.type || "audio/mpeg" });
                this.customObjectUrl = URL.createObjectURL(blob);
                if (!this.customAudio) {
                    this.customAudio = new Audio();
                    this.customAudio.addEventListener("error", () => {
                        if (this.settings.mode === "custom") {
                            this.playPresetFallback("Audio custom rusak, memakai preset Soft Beep.");
                        }
                    });
                }
                this.customAudio.src = this.customObjectUrl;
                this.customAudio.load();
                this.customAudioReady = true;
            } catch (error) {
                this.customAudioReady = false;
                this.customFileError = "Gagal memuat audio custom.";
            }
        },

        async restoreCustomAudio() {
            try {
                const record = await idbGetCustomFile();
                if (this.disposed) {
                    return;
                }
                if (record && record.data) {
                    this.customFileName = record.name || "audio-custom";
                    this.applyCustomAudio(record);
                }
            } catch (error) {
                // IndexedDB unavailable (private mode/quota) — custom audio simply stays unused.
            }
        },

        async removeCustomAudio() {
            try {
                await idbDeleteCustomFile();
            } catch (error) {
                // Ignore storage failures; still clear local state below.
            }
            this.revokeCustomObjectUrl();
            this.customAudioReady = false;
            this.customFileName = "";
            this.customFileError = "";
            this.settingsNotice = "Audio custom dihapus.";
            if (this.settings.mode === "custom") {
                this.settings.mode = "preset";
                this.persistSettings();
                this.onSettingsChanged();
            }
        },

        revokeCustomObjectUrl() {
            if (this.customObjectUrl) {
                try {
                    URL.revokeObjectURL(this.customObjectUrl);
                } catch (error) {
                    // Ignore invalidation failures.
                }
                this.customObjectUrl = null;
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

.alert-main {
    min-width: 0;
    flex: 1 1 auto;
}

.alert-title {
    font-size: 1.05rem;
    overflow-wrap: anywhere;
}

.alert-names {
    margin-top: 2px;
    font-size: 0.85rem;
    opacity: 0.9;
    overflow-wrap: anywhere;
}

.alert-actions {
    display: flex;
    flex: 0 0 auto;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
    justify-content: flex-end;
}

.audio-status {
    font-size: 0.8rem;
    font-weight: 600;
}

.audio-status-warn {
    font-weight: 400;
    font-style: italic;
    opacity: 0.9;
}

.alarm-settings-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 4px 8px;
}

.alarm-settings-overlay {
    position: fixed;
    inset: 0;
    z-index: 1050;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.5);
}

.alarm-settings-modal {
    width: 100%;
    max-width: 440px;
    max-height: 90vh;
    overflow-y: auto;
    background: #fff;
    color: #212529;
    border-radius: 10px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
}

.alarm-settings-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid #dee2e6;
}

.alarm-settings-close {
    border: none;
    background: transparent;
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
    color: #6c757d;
}

.alarm-settings-body {
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.alarm-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.alarm-label {
    font-size: 0.85rem;
    font-weight: 600;
}

.alarm-mode-options {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.alarm-radio {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.9rem;
    cursor: pointer;
}

.alarm-slider {
    width: 100%;
}

.alarm-file-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.alarm-file-name {
    font-size: 0.85rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.alarm-error {
    font-size: 0.8rem;
    color: #b42318;
}

.alarm-hint {
    font-size: 0.8rem;
    color: #6c757d;
}

.alarm-settings-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 16px;
    border-top: 1px solid #dee2e6;
    flex-wrap: wrap;
}

.alarm-settings-actions {
    display: flex;
    gap: 8px;
    margin-left: auto;
}

@media (max-width: 767.98px) {
    .critical-alert-banner {
        align-items: stretch;
        flex-direction: column;
    }

    .alert-actions {
        flex-wrap: wrap;
        justify-content: flex-start;
    }
}
</style>
