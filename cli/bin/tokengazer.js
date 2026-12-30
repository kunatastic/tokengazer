#!/usr/bin/env node
import { homedir } from 'node:os';
import { DEFAULT_HOST, login, logout, offerLogin, offerUpdate, push, pushDue, pushWithNewer, readConfig, summary } from '../src/cli.js';
import { scan } from '../src/logs.js';

const home = homedir();
const [cmd, ...args] = process.argv.slice(2);

try {
  const interactive = process.stdin.isTTY && process.stdout.isTTY && cmd !== 'push';
  if (interactive && (await offerUpdate(home, process.argv.slice(2)))) process.exit();
  if (!cmd) {
    if (!interactive || !(await offerLogin(home))) {
      console.log(`\n${summary(scan(home))}\n`);
      const config = readConfig(home);
      if (config?.api_key) console.log(`  Profile: ${DEFAULT_HOST}/${config.login}\n`);
      else console.log('  Publish your graph: npx tokengazer login\n');
    }
  }
  else if (cmd === 'login') await login({ home });
  else if (cmd === 'push') {
    // No terminal means the hourly job; jobs installed by older versions pass no flag to tell them apart.
    const background = !process.stdout.isTTY && !args.includes('--force');
    if (background && !pushDue(home)) console.log('Skipped: uploaded less than 12 hours ago (use --force to upload now)');
    else if (!background || !(await pushWithNewer())) console.log(`✓ Pushed ${await push({ home })} daily rows`);
  }
  else if (cmd === 'logout') await logout({ home, deleteData: args.includes('--delete') });
  else {
    console.log('Usage: tokengazer [login | push [--force] | logout [--delete]]');
    process.exitCode = 1;
  }
} catch (err) {
  console.error(`tokengazer: ${err.message}`);
  process.exitCode = 1;
}
