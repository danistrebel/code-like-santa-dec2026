export function up(knex) {
  return knex.schema
    .createTable('documents', (table) => {
      table.string('id').primary();
      table.string('title').notNullable();
      table.text('content').nullable();
      table.string('parent_id').nullable().references('id').inTable('documents').onDelete('SET NULL');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.string('mock_author').notNullable();
    })
    .createTable('tags', (table) => {
      table.increments('id').primary();
      table.string('name').notNullable().unique();
    })
    .createTable('document_tags', (table) => {
      table.string('document_id').references('id').inTable('documents').onDelete('CASCADE');
      table.integer('tag_id').unsigned().references('id').inTable('tags').onDelete('CASCADE');
      table.primary(['document_id', 'tag_id']);
    });
}

export function down(knex) {
  return knex.schema
    .dropTableIfExists('document_tags')
    .dropTableIfExists('tags')
    .dropTableIfExists('documents');
}
