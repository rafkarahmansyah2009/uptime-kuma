const dayjs = require("dayjs");
const { R } = require("redbean-node");
const { checkLogin } = require("../util");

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
    socket.on("getMonitorOpsIncident", async (monitorID, callback) => {
        try {
            checkLogin(socket);
            callback({
                ok: true,
                incident: incidentToJSON(await getActiveIncident(monitorID)),
            });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("acknowledgeMonitorIncident", async (monitorID, acknowledgedBy, callback) => {
        try {
            checkLogin(socket);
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
            }

            callback({ ok: true, incident: incidentToJSON(incident) });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("saveMonitorIncidentRca", async (monitorID, rca, callback) => {
        try {
            checkLogin(socket);
            const incident = await getActiveIncident(monitorID);
            if (!incident) {
                throw new Error("Active incident not found");
            }

            incident.rca = String(rca || "");
            incident.rca_updated_at = R.isoDateTime(dayjs.utc());
            await R.store(incident);

            callback({ ok: true, incident: incidentToJSON(incident) });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("resolveMonitorIncident", async (monitorID, callback) => {
        try {
            checkLogin(socket);
            const incident = await getActiveIncident(monitorID);
            if (!incident) {
                callback({ ok: true, incident: null });
                return;
            }

            incident.resolved_at = R.isoDateTime(dayjs.utc());
            await R.store(incident);
            callback({ ok: true, incident: incidentToJSON(incident) });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });
};
