const dayjs = require("dayjs");
const { R } = require("redbean-node");
const { checkLogin } = require("../util");
const { auditItOps } = require("./it-ops-socket-handler");

/**
 * Resolve the socket operational role.
 * @param {object} socket Socket
 * @returns {Promise<string>} Operational role
 */
async function getOpsRole(socket) {
    return socket.opsRole || (socket.role === "admin" ? "admin" : "viewer");
}

/**
 * Convert an incident bean to a frontend-safe object.
 * @param {object|null} incident Incident bean
 * @returns {object|null} Incident payload
 */
function incidentToJSON(incident) {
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
                if (rule) {
                    const created = new Date(String(incident.created_at).replace(" ", "T") + "Z").getTime();
                    escalated = Number.isFinite(created) && Date.now() - created >= Number(rule.threshold_minutes) * 60000;
                }
            }
            callback({
                ok: true,
                incident: incidentToJSON(incident),
                escalated,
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
                incident.acknowledged_by = String(acknowledgedBy || "").trim() || "Teknisi";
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
