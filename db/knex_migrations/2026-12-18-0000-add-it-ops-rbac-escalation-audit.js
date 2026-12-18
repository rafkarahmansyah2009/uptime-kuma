exports.up = async function (knex) {
    await knex.schema.createTable("it_ops_audit_log", (table) => {
        table.increments("id");
        table.string("username", 255).notNullable();
        table.string("action", 255).notNullable();
        table.string("target", 255);
        table.text("details");
        table.datetime("created_at").notNullable();
        table.index(["created_at"]);
    });

    await knex.schema.createTable("it_ops_escalation_rule", (table) => {
        table.integer("monitor_id").unsigned().notNullable().primary();
        table.integer("threshold_minutes").unsigned().notNullable().defaultTo(15);
        table.datetime("escalated_at");
        table
            .foreign("monitor_id")
            .references("id")
            .inTable("monitor")
            .onDelete("CASCADE")
            .onUpdate("CASCADE");
    });

    await knex.schema.createTable("it_ops_user_role", (table) => {
        table.string("username", 255).notNullable().primary();
        table.string("role", 20).notNullable();
        table.datetime("updated_at").notNullable();
    });
};

exports.down = async function (knex) {
    await knex.schema.dropTableIfExists("it_ops_audit_log");
    await knex.schema.dropTableIfExists("it_ops_escalation_rule");
    await knex.schema.dropTableIfExists("it_ops_user_role");
};
