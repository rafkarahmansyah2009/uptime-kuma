const dayjs = require("dayjs");
const { R } = require("redbean-node");
const { checkLogin } = require("../util");
const { authInternal, genInternalEmail } = require("../better-auth");
const { hashPassword } = require("better-auth/crypto");

/**
 * Resolve operational role for a username and base auth role.
 * Always reads the latest role from the database so role changes take effect
 * without requiring the user to log in again.
 * @param {string} username Username
 * @param {string} baseRole Better Auth base role
 * @returns {Promise<string>} Role
 */
async function resolveOpsRole(username, baseRole) {
    if (username) {
        try {
            const custom = await R.findOne("it_ops_user_role", " username = ? ", [username]);
            if (custom && ["admin", "operator", "viewer"].includes(custom.role)) {
                return custom.role;
            }
        } catch (error) {
            // Fall back to the base auth role if the RBAC table is not ready yet.
        }
    }
    if (baseRole === "admin" || username === "admin") {
        return "admin";
    }
    return "viewer";
}

/**
 * Resolve operational role for a socket.
 * @param {object} socket Socket
 * @returns {Promise<string>} Role
 */
async function getOpsRole(socket) {
    return resolveOpsRole(socket.username, socket.role);
}

/**
 * Reject write operations from the read-only viewer role.
 * @param {object} socket Socket
 * @param {string} action Action description, e.g. "modify settings"
 * @returns {Promise<void>}
 */
async function assertNotViewer(socket, action = "perform this action") {
    if ((await getOpsRole(socket)) === "viewer") {
        throw new Error(`Viewer role cannot ${action}`);
    }
}

/**
 * Count active (non-banned) users whose effective operational role is admin.
 * @returns {Promise<number>} Number of active admins
 */
async function countActiveAdmins() {
    const users = await R.getAll(`
        SELECT username, role, banned FROM better_auth_user
        WHERE username IS NOT NULL
    `);
    const customRoles = await R.getAll("SELECT username, role FROM it_ops_user_role");
    const customByName = new Map(
        customRoles
            .filter((row) => ["admin", "operator", "viewer"].includes(row.role))
            .map((row) => [row.username, row.role])
    );

    let count = 0;
    for (const user of users) {
        if (user.banned) {
            continue;
        }
        const effectiveRole = customByName.get(user.username) || (user.role === "admin" ? "admin" : "viewer");
        if (effectiveRole === "admin") {
            count++;
        }
    }
    return count;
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
module.exports.assertNotViewer = assertNotViewer;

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
            const customByName = new Map(
                customRoles
                    .filter((row) => ["admin", "operator", "viewer"].includes(row.role))
                    .map((row) => [row.username, row.role])
            );
            callback({
                ok: true,
                role,
                username: socket.username || null,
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
            const actorRole = await getOpsRole(socket);
            if (actorRole !== "admin") {
                throw new Error(`Admin role required to change roles (current role: ${actorRole})`);
            }
            if (typeof username !== "string" || !username.trim()) {
                throw new Error("Invalid username");
            }
            if (!["admin", "operator", "viewer"].includes(role)) {
                throw new Error("Invalid role");
            }

            const targetUsername = username.trim();
            const targetUser = await R.findOne("better_auth_user", " username = ? ", [targetUsername]);
            if (!targetUser) {
                throw new Error("User not found");
            }

            const existing = await R.findOne("it_ops_user_role", " username = ? ", [targetUsername]);
            const oldRole =
                existing && ["admin", "operator", "viewer"].includes(existing.role)
                    ? existing.role
                    : targetUser.role === "admin"
                      ? "admin"
                      : "viewer";

            // Ignore no-op writes: do not touch the database or audit log.
            if (oldRole === role) {
                callback({ ok: true, unchanged: true, username: targetUsername, role });
                return;
            }

            const actorUsername = socket.username || null;
            if (
                actorUsername &&
                targetUsername.toLowerCase() === String(actorUsername).toLowerCase() &&
                role !== "admin"
            ) {
                throw new Error("Admin cannot demote their own role to prevent lockout");
            }

            if (oldRole === "admin" && role !== "admin") {
                const adminCount = await countActiveAdmins();
                if (adminCount <= 1) {
                    throw new Error("Cannot demote the last active admin");
                }
            }

            const updatedAt = R.isoDateTime(dayjs.utc());
            if (existing) {
                await R.exec("UPDATE it_ops_user_role SET role = ?, updated_at = ? WHERE username = ?", [
                    role,
                    updatedAt,
                    targetUsername,
                ]);
            } else {
                await R.exec("INSERT INTO it_ops_user_role (username, role, updated_at) VALUES (?, ?, ?)", [
                    targetUsername,
                    role,
                    updatedAt,
                ]);
            }
            await audit(
                socket.username || socket.userID,
                "change_role",
                targetUsername,
                `Role changed from ${oldRole} to ${role}`
            );

            // Push the new role to the target user's connected sockets.
            if (targetUser.id && socket.nsp) {
                socket.nsp.to(targetUser.id).emit("opsRole", role);
            }
            callback({ ok: true, username: targetUsername, role, previousRole: oldRole });
        } catch (error) {
            callback({ ok: false, msg: error.message });
        }
    });

    socket.on("createItOpsUser", async (username, password, role, callback) => {
        try {
            checkLogin(socket);
            const actorRole = await getOpsRole(socket);
            if (actorRole !== "admin") {
                throw new Error(`Admin role required to create users (current role: ${actorRole})`);
            }
            if (typeof username !== "string" || !username.trim()) {
                throw new Error("Username is required");
            }
            if (typeof password !== "string" || password.length < 8) {
                throw new Error("Password must be at least 8 characters");
            }
            if (!["admin", "operator", "viewer"].includes(role)) {
                throw new Error("Invalid role");
            }

            const targetUsername = username.trim();
            const existingUser = await R.findOne("better_auth_user", " username = ? ", [targetUsername]);
            if (existingUser) {
                throw new Error("Username already exists");
            }

            const internalAdapter = await authInternal();
            const hashedPassword = await hashPassword(password);
            const user = await internalAdapter.createUser({
                name: targetUsername,
                email: genInternalEmail(),
                emailVerified: false,
                username: targetUsername,
                displayUsername: targetUsername,
                role: role === "admin" ? "admin" : "user",
                banned: false,
            }, { method: "admin" });

            if (!user) {
                throw new Error("Failed to create user");
            }

            try {
                await internalAdapter.linkAccount({
                    userId: user.id,
                    providerId: "credential",
                    accountId: user.id,
                    password: hashedPassword,
                });
            } catch (error) {
                await R.knex("better_auth_account").where({ userId: user.id }).del();
                await R.knex("better_auth_user").where({ id: user.id }).del();
                throw error;
            }

            const updatedAt = R.isoDateTime(dayjs.utc());
            await R.knex("it_ops_user_role")
                .insert({ username: targetUsername, role, updated_at: updatedAt })
                .onConflict("username")
                .merge({ role, updated_at: updatedAt });
            await audit(socket.username || socket.userID, "create_user", targetUsername, `Created account with role ${role}`);
            callback({ ok: true, username: targetUsername, role });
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
            if (existing && Number(existing.threshold_minutes) === threshold) {
                callback({
                    ok: true,
                    unchanged: true,
                    rule: { monitorID, thresholdMinutes: threshold },
                });
                return;
            }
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
