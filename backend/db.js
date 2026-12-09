import knex from 'knex';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === 'production' || !!process.env.DATABASE_URL || !!process.env.INSTANCE_CONNECTION_NAME;

const config = {
  client: isProduction ? 'pg' : 'sqlite3',
  connection: isProduction
    ? (process.env.DATABASE_URL || {
        host: process.env.INSTANCE_CONNECTION_NAME
          ? `/cloudsql/${process.env.INSTANCE_CONNECTION_NAME}`
          : (process.env.DB_HOST || '127.0.0.1'),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        port: process.env.DB_PORT || 5432,
        ssl: process.env.INSTANCE_CONNECTION_NAME 
          ? false 
          : (process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false),
      })
    : {
        filename: path.resolve(__dirname, 'dev.sqlite'),
      },
  useNullAsDefault: true,
  migrations: {
    directory: path.resolve(__dirname, 'migrations'),
    loadExtensions: ['.js'],
  },
};

const db = knex(config);

/**
 * Seed initial mock data if database is empty
 */
async function seedIfNeeded() {
  try {
    const documentsCount = await db('documents').count({ count: '*' }).first();
    const count = parseInt(documentsCount.count || documentsCount['count(*)'] || 0, 10);
    if (count === 0) {
      console.log('Seeding initial mock data...');
      
      // Create tags
      const tagsToInsert = [
        { name: 'Nice' },
        { name: 'Naughty' },
        { name: 'On Probation' },
        { name: 'Coal-Eligible' },
        { name: 'Cookies Verified' },
        { name: 'Sleigh-Priority-1' },
        { name: 'Workshop SOP' }
      ];
      
      const tagIds = [];
      for (const tag of tagsToInsert) {
        const [inserted] = await db('tags').insert(tag).returning('*');
        const tagId = typeof inserted === 'object' ? inserted.id : inserted;
        tagIds.push({ name: tag.name, id: tagId });
      }
      
      // Create documents
      const emeaId = crypto.randomUUID();
      const londonId = crypto.randomUUID();
      const timmyId = crypto.randomUUID();
      const barnabyId = crypto.randomUUID();
      const sopId = crypto.randomUUID();
      const sleighSyncId = crypto.randomUUID();
      
      await db('documents').insert([
        {
          id: emeaId,
          title: 'EMEA Sector — 2026 Naughty or Nice Master Ledger',
          content: '# EMEA Sector Master Ledger\nRegional oversight for Santa\'s Christmas Eve route across Europe, UK, and Africa.\n\n## Gift Routing Decision Flow\n```mermaid\ngraph TD;\nA[Elf Field Report] --> B{Checked Twice?};\nB -->|Nice| C[Toy Workshop Queue];\nB -->|Cookies Left Out| D[Holiday Pardon Review];\nB -->|Naughty| E[Coal-Eligible Staging];\n```',
          parent_id: null,
          mock_author: 'Santa Claus, Chief Toy Officer',
          created_at: new Date(),
          updated_at: new Date()
        },
        {
          id: londonId,
          title: 'London District — 42 Holly Lane (Jenkins Household)',
          content: '# Jenkins Household Overview\n- **Chimney Clearance:** Verified (Wide Victorian flue)\n- **Landing Zone:** Slate roof, low frost\n- **Cookie & Milk Status:** Confirmed almond milk & gingerbread',
          parent_id: emeaId,
          mock_author: 'Bernard, Head Elf Architect',
          created_at: new Date(),
          updated_at: new Date()
        },
        {
          id: timmyId,
          title: 'Timmy Jenkins (Age 8) — Nice List Dossier',
          content: '# Timmy Jenkins\n**Verdict:** Nice\n\n## Verified Good Deeds\n- [x] Helped neighbor shovel snow\n- [x] Returned overdue library books\n- [x] Shared toys with sibling during rainy weekend\n\n## Requested Gifts\n1. Wooden train set\n2. Beginner astronomy telescope',
          parent_id: londonId,
          mock_author: 'Santa Claus, Chief Toy Officer',
          created_at: new Date(),
          updated_at: new Date()
        },
        {
          id: barnabyId,
          title: 'Barnaby Jenkins (Age 10) — Probation Review',
          content: '# Barnaby Jenkins\n**Current Status:** On Probation\n\n## Field Elf Notes\n- Put salt in sister\'s hot cocoa in October.\n- However, apologized sincerely and **left out extra cookies** by the hearth on Dec 23.\n\n## Next Action\n- [ ] Santa second check required before sleigh departure.',
          parent_id: londonId,
          mock_author: 'Pepper Minstix, Field Scout',
          created_at: new Date(),
          updated_at: new Date()
        },
        {
          id: sopId,
          title: 'North Pole Workshop — Chimney & Sleigh Operations',
          content: '# Workshop Operations Manual\nStandard operating procedures for seasonal Elves onboarding in November.\n\n- Always categorize dossiers under `Sector -> District -> Household -> Child`.\n- Never leave `Naughty` verdicts unverified past Dec 24 18:00 UTC.',
          parent_id: null,
          mock_author: 'Santa Claus, Chief Toy Officer',
          created_at: new Date(),
          updated_at: new Date()
        },
        {
          id: sleighSyncId,
          title: 'Sleigh-Mode Offline SQLite Sync Protocol',
          content: '# Sleigh-Mode Sync Spec\nDuring supersonic polar flight, the sleigh cockpit runs on embedded SQLite (`backend/dev.sqlite`).\n\n- Local updates commit in <1ms.\n- Reconciles asynchronously with North Pole Cloud SQL (PostgreSQL) upon landing.',
          parent_id: sopId,
          mock_author: 'Bernard, Head Elf Architect',
          created_at: new Date(),
          updated_at: new Date()
        }
      ]);
      
      // Associate tags
      const tagMap = {};
      tagIds.forEach(t => { tagMap[t.name] = t.id; });
      
      await db('document_tags').insert([
        { document_id: emeaId, tag_id: tagMap['Sleigh-Priority-1'] },
        { document_id: emeaId, tag_id: tagMap['Workshop SOP'] },
        { document_id: londonId, tag_id: tagMap['Cookies Verified'] },
        { document_id: timmyId, tag_id: tagMap['Nice'] },
        { document_id: timmyId, tag_id: tagMap['Cookies Verified'] },
        { document_id: barnabyId, tag_id: tagMap['Naughty'] },
        { document_id: barnabyId, tag_id: tagMap['On Probation'] },
        { document_id: sopId, tag_id: tagMap['Workshop SOP'] },
        { document_id: sleighSyncId, tag_id: tagMap['Workshop SOP'] },
        { document_id: sleighSyncId, tag_id: tagMap['Sleigh-Priority-1'] }
      ]);
      
      console.log('Seeding completed successfully.');
    }
  } catch (error) {
    console.error('Error seeding database:', error);
  }
}

/**
 * Dynamically initialize database tables if they do not exist
 */
export async function initializeDatabase() {
  console.log('Initializing database...');
  try {
    // Run migrations to ensure latest schema is applied
    await db.migrate.latest();
    console.log('Database schema up to date.');
    await seedIfNeeded();
    console.log('Database initialization completed.');
  } catch (error) {
    console.error('Error during database initialization:', error);
    throw error;
  }
}

export default db;
