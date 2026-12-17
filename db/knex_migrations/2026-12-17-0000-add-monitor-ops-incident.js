exports.up = function (knex) {
    return knex.schema.createTable("monitor_ops_incident", (table) => {
        table.increments("id");
        table.integer("monitor_id").unsigned().notNullable();
        table.datetime("created_at").notNullable();
        table.string("acknowledged_by", 255);
        table.datetime("acknowledged_at");
        table.text("rca");
        table.datetime("rca_updated_at");
        table.datetime("resolved_at");

        table
            .foreign("monitor_id")
            .references("id")
            .inTable("monitor")
            .onDelete("CASCADE")
            .onUpdate("CASCADE");
        table.index(["monitor_id", "resolved_at"]);
    });
};

exports.down = function (knex) {
    return knex.schema.dropTableIfExists("monitor_ops_incident");
};
