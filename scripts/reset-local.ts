import { rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
rmSync('.wrangler/state/v3/d1', { recursive: true, force: true });
spawnSync('pnpm', ['db:migrate:local'], { stdio: 'inherit', shell: true });
