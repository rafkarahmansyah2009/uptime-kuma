const { R } = require("redbean-node");
const { checkLogin } = require("../util");

/**
 * Parse a database datetime as UTC because Uptime Kuma stores migration timestamps without timezone.
 * @param {string|null} value Database datetime
 * @returns {number|null} Unix milliseconds
 */
function parseDatabaseDate(value) {
    if (!value) {
        return null;
    }
    const iso = String(value).includes("T") ? String(value) : String(value).replace(" ", "T");
    const parsed = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
    const timestamp = parsed.getTime();
    return Number.isFinite(timestamp) ? timestamp : null;
}

/**
 * Format duration in seconds.
 * @param {number} seconds Duration
 * @returns {number} Non-negative duration
 */
function safeDuration(seconds) {
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

module.exports.slaReportSocketHandler = (socket) => {
    socket.on("getSlaReport", async (options, callback) => {
        try {
            checkLogin(socket);

            const year = Number(options?.year);
            const month = Number(options?.month);
            const monitorID = options?.monitorID === null || options?.monitorID === "" ? null : Number(options?.monitorID);

            if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
                throw new Error("Invalid report period");
            }

            const start = new Date(Date.UTC(year, month - 1, 1));
            const end = new Date(Date.UTC(year, month, 1));
            const startUnix = Math.floor(start.getTime() / 1000);
            const endUnix = Math.floor(end.getTime() / 1000);
            const startDb = start.toISOString().slice(0, 19).replace("T", " ");
            const endDb = end.toISOString().slice(0, 19).replace("T", " ");

            const monitorParams = [];
            let monitorFilter = "";
            if (Number.isInteger(monitorID) && monitorID > 0) {
                monitorFilter = " AND monitor_id = ? ";
                monitorParams.push(monitorID);
            }

            const statRows = await R.getAll(
                `
                SELECT monitor_id,
                       COALESCE(SUM(up), 0) AS up_count,
                       COALESCE(SUM(down), 0) AS down_count
                FROM stat_minutely
                WHERE timestamp >= ? AND timestamp < ?
                ${monitorFilter}
                GROUP BY monitor_id
                `,
                [startUnix, endUnix, ...monitorParams]
            );

            const selectedMonitors = await R.getAll(
                `
                SELECT id, name
                FROM monitor
                WHERE type != 'group'
                ${Number.isInteger(monitorID) && monitorID > 0 ? "AND id = ?" : ""}
                ORDER BY name ASC
                `,
                Number.isInteger(monitorID) && monitorID > 0 ? [monitorID] : []
            );

            const incidentRows = await R.getAll(
                `
                SELECT monitor_id, created_at, acknowledged_at, resolved_at
                FROM monitor_ops_incident
                WHERE created_at < ?
                  AND (resolved_at IS NULL OR resolved_at >= ?)
                  ${Number.isInteger(monitorID) && monitorID > 0 ? "AND monitor_id = ?" : ""}
                `,
                Number.isInteger(monitorID) && monitorID > 0
                    ? [endDb, startDb, monitorID]
                    : [endDb, startDb]
            );

            const statsByMonitor = new Map(statRows.map((row) => [Number(row.monitor_id), row]));
            const incidentsByMonitor = new Map();
            const repairsByMonitor = new Map();

            for (const incident of incidentRows) {
                const id = Number(incident.monitor_id);
                incidentsByMonitor.set(id, (incidentsByMonitor.get(id) || 0) + 1);

                const resolved = parseDatabaseDate(incident.resolved_at);
                const created = parseDatabaseDate(incident.created_at);
                if (resolved !== null && created !== null && resolved >= start.getTime() && resolved < end.getTime()) {
                    const repairs = repairsByMonitor.get(id) || [];
                    repairs.push(safeDuration((resolved - created) / 1000));
                    repairsByMonitor.set(id, repairs);
                }
            }

            const reports = selectedMonitors.map((monitor) => {
                const id = Number(monitor.id);
                const stats = statsByMonitor.get(id);
                const up = Number(stats?.up_count || 0);
                const down = Number(stats?.down_count || 0);
                const total = up + down;
                const sla = total > 0 ? (up / total) * 100 : null;
                const downtimeSeconds = down * 60;
                const repairs = repairsByMonitor.get(id) || [];
                const mttrSeconds = repairs.length > 0
                    ? repairs.reduce((sum, value) => sum + value, 0) / repairs.length
                    : null;

                return {
                    monitorID: id,
                    monitorName: monitor.name,
                    sla,
                    incidentCount: incidentsByMonitor.get(id) || 0,
                    downtimeSeconds,
                    mttrSeconds,
                };
            });

            const slaValues = reports.map((row) => row.sla).filter((value) => value !== null);
            const mttrValues = reports.map((row) => row.mttrSeconds).filter((value) => value !== null);

            callback({
                ok: true,
                reports,
                summary: {
                    averageSla: slaValues.length > 0
                        ? slaValues.reduce((sum, value) => sum + value, 0) / slaValues.length
                        : null,
                    totalIncidents: reports.reduce((sum, row) => sum + row.incidentCount, 0),
                    totalDowntimeSeconds: reports.reduce((sum, row) => sum + row.downtimeSeconds, 0),
                    averageMttrSeconds: mttrValues.length > 0
                        ? mttrValues.reduce((sum, value) => sum + value, 0) / mttrValues.length
                        : null,
                },
            });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });
};
