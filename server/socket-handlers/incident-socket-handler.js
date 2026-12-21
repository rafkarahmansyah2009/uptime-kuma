const dayjs = require("dayjs");
const { R } = require("redbean-node");
const { checkLogin } = require("../util");
const { auditItOps, getItOpsRole } = require("./it-ops-socket-handler");

/**
 * Resolve the socket operational role.
 * @param {object} socket Socket
 * @returns {Promise<string>} Operational role
 */
async function getOpsRole(socket) {
    return getItOpsRole(socket);
}

/**
 * Parse a database datetime string to epoch milliseconds.
 * @param {string|null|undefined} value Database datetime string
 * @returns {number|null} Epoch milliseconds or null
 */
function parseDbDateMs(value) {
    if (!value) {
        return null;
    }
    const normalized = typeof value === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
        ? value.replace(" ", "T") + "Z"
        : value;
    const ms = new Date(normalized).getTime();
    return Number.isFinite(ms) ? ms : null;
}

/**
 * Determine whether an incident exceeded the escalation threshold.
 * @param {object|null} incident Incident bean
 * @param {object|null} rule Escalation rule bean
 * @returns {boolean} True if escalated
 */
function isIncidentEscalated(incident, rule) {
    if (!incident || !rule) {
        return false;
    }
    const createdMs = parseDbDateMs(incident.created_at);
    if (createdMs === null) {
        return false;
    }
    const thresholdMs = Number(rule.threshold_minutes) * 60000;
    if (!Number.isFinite(thresholdMs) || thresholdMs <= 0) {
        return false;
    }
    const endMs = parseDbDateMs(incident.acknowledged_at) ?? parseDbDateMs(incident.resolved_at) ?? Date.now();
    return endMs - createdMs >= thresholdMs;
}

/**
 * Convert an incident bean to a frontend-safe object.
 * @param {object|null} incident Incident bean
 * @param {boolean} escalated Whether the incident exceeded escalation threshold
 * @returns {object|null} Incident payload
 */
function incidentToJSON(incident, escalated = false) {
    if (!incident) {
        return null;
    }

    return {
        id: incident.id,
        monitorID: incident.monitor_id,
        createdAt: incident.created_at,
        acknowledgedBy: incident.acknowledged_by,
        acknowledgedAt: incident.acknowledged_at,
        rca: incident.rca,
        rcaUpdatedAt: incident.rca_updated_at,
        resolvedAt: incident.resolved_at,
        escalated,
    };
}

/**
 * Get the latest unresolved operations incident for a monitor.
 * @param {number|string} monitorID Monitor id
 * @returns {Promise<object|null>} Incident bean
 */
async function getActiveIncident(monitorID) {
    return R.findOne(
        "monitor_ops_incident",
        " monitor_id = ? AND resolved_at IS NULL ORDER BY id DESC ",
        [monitorID]
    );
}

module.exports.incidentSocketHandler = (socket) => {
    socket.on("getMonitorOpsIncident", async (monitorID, arg2, arg3) => {
        const callback = typeof arg2 === "function" ? arg2 : arg3;
        const isDown = typeof arg2 === "boolean" ? arg2 : false;
        try {
            checkLogin(socket);
            let incident = await getActiveIncident(monitorID);
            if (isDown && !incident) {
                incident = R.dispense("monitor_ops_incident");
                incident.monitor_id = monitorID;
                incident.created_at = R.isoDateTime(dayjs.utc());
                await R.store(incident);
            }
            let escalated = false;
            if (incident && isDown && !incident.acknowledged_at) {
                const rule = await R.findOne("it_ops_escalation_rule", " monitor_id = ? ", [monitorID]);
                escalated = isIncidentEscalated(incident, rule);
            }
            callback({
                ok: true,
                incident: incidentToJSON(incident, escalated),
                escalated,
            });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("getMonitorOpsIncidentHistory", async (monitorID, arg2, arg3) => {
        const callback = typeof arg2 === "function" ? arg2 : arg3;
        const rawLimit = typeof arg2 === "function" ? 100 : arg2;
        if (typeof callback !== "function") {
            return;
        }

        try {
            checkLogin(socket);
            const parsedMonitorId = Number.parseInt(monitorID, 10);
            if (!Number.isInteger(parsedMonitorId) || parsedMonitorId <= 0) {
                callback({ ok: true, history: [] });
                return;
            }

            const parsedLimit = Math.min(Math.max(Number.parseInt(rawLimit, 10) || 100, 1), 500);
            const [incidents, rule] = await Promise.all([
                R.find(
                    "monitor_ops_incident",
                    " monitor_id = ? ORDER BY id DESC LIMIT ? ",
                    [parsedMonitorId, parsedLimit]
                ),
                R.findOne("it_ops_escalation_rule", " monitor_id = ? ", [parsedMonitorId]),
            ]);

            callback({
                ok: true,
                history: incidents.map((incident) => incidentToJSON(incident, isIncidentEscalated(incident, rule))),
            });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("acknowledgeMonitorIncident", async (monitorID, acknowledgedBy, callback) => {
        try {
            checkLogin(socket);
            if (!["admin", "operator"].includes(await getOpsRole(socket))) {
                throw new Error("Insufficient role");
            }
            let incident = await getActiveIncident(monitorID);
            const now = R.isoDateTime(dayjs.utc());

            if (!incident) {
                incident = R.dispense("monitor_ops_incident");
                incident.monitor_id = monitorID;
                incident.created_at = now;
            }

            if (!incident.acknowledged_at) {
                incident.acknowledged_by = socket.username || "Teknisi";
                incident.acknowledged_at = now;
                await R.store(incident);
                await auditItOps(socket.username || socket.userID, "acknowledge_incident", String(monitorID), `Acknowledged by ${incident.acknowledged_by}`);
            }

            callback({ ok: true, incident: incidentToJSON(incident) });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("saveMonitorIncidentRca", async (monitorID, rca, callback) => {
        try {
            checkLogin(socket);
            if (!["admin", "operator"].includes(await getOpsRole(socket))) {
                throw new Error("Insufficient role");
            }
            const incident = await getActiveIncident(monitorID);
            if (!incident) {
                throw new Error("Active incident not found");
            }

            incident.rca = String(rca || "");
            incident.rca_updated_at = R.isoDateTime(dayjs.utc());
            await R.store(incident);
            await auditItOps(socket.username || socket.userID, "save_rca", String(monitorID), "RCA notes saved");

            callback({ ok: true, incident: incidentToJSON(incident) });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("resolveMonitorIncident", async (monitorID, callback) => {
        try {
            checkLogin(socket);
            if (!["admin", "operator"].includes(await getOpsRole(socket))) {
                throw new Error("Insufficient role");
            }
            const incident = await getActiveIncident(monitorID);
            if (!incident) {
                callback({ ok: true, incident: null });
                return;
            }

            incident.resolved_at = R.isoDateTime(dayjs.utc());
            await R.store(incident);
            await auditItOps(socket.username || socket.userID, "resolve_incident", String(monitorID), "Incident resolved");
            callback({ ok: true, incident: incidentToJSON(incident) });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });
};
