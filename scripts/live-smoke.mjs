import { spawnSync } from 'node:child_process';

if (process.env.OPENCRAWLER_LIVE_TEST !== '1') {
  console.error('Live smoke tests are disabled. Set OPENCRAWLER_LIVE_TEST=1 to run tests/live.');
  process.exit(1);
}

const python = process.env.PYTHON || 'python';
const result = spawnSync(python, ['-m', 'pytest', 'tests/live'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    OPENCRAWLER_LIVE_TEST: '1',
  },
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
