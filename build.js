import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const localBin = join(__dirname, 'node_modules', '.bin');

async function build() {
    console.log('Generating OG image...');
    execSync('node generate-og-image.js', { stdio: 'inherit', cwd: __dirname });

    console.log('Building with Vite...');
    execSync(`${join(localBin, 'vite')} build`, { stdio: 'inherit', cwd: __dirname });
    console.log('✓ Build complete (dist/)');
}

build().catch(err => {
    console.error('✗ Build failed:', err);
    process.exit(1);
});
