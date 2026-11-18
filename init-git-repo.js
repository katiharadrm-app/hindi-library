const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = __dirname;
const srcRoot = path.join(root, 'hostinger_public_html');

fs.copyFileSync(path.join(srcRoot, '.htaccess'), path.join(root, '.htaccess'));

const apiDir = path.join(root, 'api');
const chunksDir = path.join(apiDir, 'db_chunks');
fs.mkdirSync(chunksDir, { recursive: true });

fs.copyFileSync(path.join(srcRoot, 'api', '.htaccess'), path.join(apiDir, '.htaccess'));
fs.copyFileSync(path.join(srcRoot, 'api', 'index.php'), path.join(apiDir, 'index.php'));

for (const f of fs.readdirSync(path.join(srcRoot, 'api', 'db_chunks'))) {
  fs.copyFileSync(path.join(srcRoot, 'api', 'db_chunks', f), path.join(chunksDir, f));
}

if (!fs.existsSync(path.join(root, '.git'))) {
  execSync('git init -b main', { cwd: root, stdio: 'inherit' });
}
execSync('git config user.name "Katihar Hindi Library"', { cwd: root, stdio: 'inherit' });
execSync('git config user.email "otpsenderkatihar@gmail.com"', { cwd: root, stdio: 'inherit' });
execSync('git add .', { cwd: root, stdio: 'inherit' });
execSync('git commit -m "Initial commit: Katihar Mandal Hindi Pustakalay (Hostinger + Cloudflare ready)"', { cwd: root, stdio: 'inherit' });
console.log('Git repository initialized and committed successfully!');
fs.unlinkSync(__filename);
