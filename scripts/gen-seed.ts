import { writeFileSync } from 'node:fs'
import { seedSql } from './catalog'
writeFileSync(new URL('../supabase/migrations/0002_seed_library.sql', import.meta.url), seedSql())
console.log('wrote 0002_seed_library.sql')
