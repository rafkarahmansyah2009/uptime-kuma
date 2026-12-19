const dayjs = require("dayjs");
const { R } = require("redbean-node");
const { checkLogin } = require("../util");

/**
 * Resolve operational role for a socket.
 * @param {object} socket Socket
 * @returns {Promise<string>} Role
 */
async function getOpsRole(socket) {
    if (socket.opsRole) {
        return socket.opsRole;
    }
    if (socket.role === "admin" || socket.username === "admin") {
        return "admin";
    }
    if (socket.username) {
        const custom = await R.findOne("it_ops_user_role", " username = ? ", [socket.username]);
        if (custom && ["admin", "operator", "viewer"].includes(custom.role)) {
            return custom.role;
        }
    }
    return "viewer";
}

/**
 * Write an audit entry.
 * @param {string} username Username
 * @param {string} action Action
 * @param {string} target Target
 * @param {string} details Details
 * @returns {Promise<void>}
 */
async function audit(username, action, target, details = "") {
    const bean = R.dispense("it_ops_audit_log");
    bean.username = username || "unknown";
    bean.action = action;
    bean.target = target || "";
    bean.details = details || "";
    bean.created_at = R.isoDateTime(dayjs.utc());
    await R.store(bean);
}

module.exports.getItOpsRole = getOpsRole;

module.exports.itOpsSocketHandler = (socket) => {
    socket.on("getItOpsState", async (callback) => {
        try {
            checkLogin(socket);
            const role = await getOpsRole(socket);
            const users = await R.getAll(`
                SELECT username, role FROM better_auth_user
                WHERE username IS NOT NULL
                ORDER BY username ASC
            `);
            const customRoles = await R.getAll("SELECT username, role FROM it_ops_user_role");
            const customByName = new Map(customRoles.map((row) => [row.username, row.role]));
            callback({
                ok: true,
                role,
                users: users.map((user) => ({
                    username: user.username,
                    role: customByName.get(user.username) || (user.role === "admin" ? "admin" : "viewer"),
                })),
            });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("setItOpsUserRole", async (username, role, callback) => {
        try {
            checkLogin(socket);
            if (await getOpsRole(socket) !== "admin") {
                throw new Error("Admin role required");
            }
            if (!["admin", "operator", "viewer"].includes(role)) {
                throw new Error("Invalid role");
            }

            const updatedAt = R.isoDateTime(dayjs.utc());
            const existing = await R.findOne("it_ops_user_role", " username = ? ", [username]);
            if (existing) {
                await R.exec("UPDATE it_ops_user_role SET role = ?, updated_at = ? WHERE username = ?", [role, updatedAt, username]);
            } else {
                await R.exec("INSERT INTO it_ops_user_role (username, role, updated_at) VALUES (?, ?, ?)", [username, role, updatedAt]);
            }
            await audit(socket.username || socket.userID, "change_role", username, `Role changed to ${role}`);
            callback({ ok: true });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("getItOpsAuditLogs", async (callback) => {
        try {
            checkLogin(socket);
            const logs = await R.getAll("SELECT * FROM it_ops_audit_log ORDER BY id DESC LIMIT 500");
            callback({ ok: true, logs });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("getEscalationRule", async (monitorID, callback) => {
        try {
            checkLogin(socket);
            const rule = await R.findOne("it_ops_escalation_rule", " monitor_id = ? ", [monitorID]);
            callback({ ok: true, rule: rule ? { monitorID: rule.monitor_id, thresholdMinutes: rule.threshold_minutes, escalatedAt: rule.escalated_at } : null });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("setEscalationRule", async (monitorID, thresholdMinutes, callback) => {
        try {
            checkLogin(socket);
            if (!["admin", "operator"].includes(await getOpsRole(socket))) {
                throw new Error("Insufficient role");
            }
            const threshold = Number(thresholdMinutes);
            if (!Number.isInteger(threshold) || threshold < 1) {
                throw new Error("Invalid escalation threshold");
            }

            const existing = await R.findOne("it_ops_escalation_rule", " monitor_id = ? ", [monitorID]);
            if (existing) {
                await R.exec("UPDATE it_ops_escalation_rule SET threshold_minutes = ?, escalated_at = NULL WHERE monitor_id = ?", [threshold, monitorID]);
            } else {
                await R.exec("INSERT INTO it_ops_escalation_rule (monitor_id, threshold_minutes, escalated_at) VALUES (?, ?, NULL)", [monitorID, threshold]);
            }
            await audit(socket.username || socket.userID, "change_escalation", String(monitorID), `Threshold ${threshold} minutes`);
            callback({ ok: true, rule: { monitorID, thresholdMinutes: threshold } });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });
};

module.exports.auditItOps = audit;
