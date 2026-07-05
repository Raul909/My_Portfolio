import sharp from 'sharp';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function generateOGImage() {
    const width = 1200;
    const height = 630;

    const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#0A0A0F"/>
          <stop offset="100%" style="stop-color:#1a1a2e"/>
        </linearGradient>
        <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style="stop-color:#00D4FF"/>
          <stop offset="100%" style="stop-color:#7B2FF7"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bg)"/>
      <rect x="0" y="0" width="6" height="${height}" fill="url(#accent)"/>
      <text x="60" y="220" font-family="system-ui, sans-serif" font-size="80" font-weight="bold" fill="#ffffff">Rahul Biswas</text>
      <text x="60" y="290" font-family="system-ui, sans-serif" font-size="36" fill="#00D4FF">Backend Developer</text>
      <text x="60" y="340" font-family="system-ui, sans-serif" font-size="28" fill="#8A8A95">Video Editor · Photographer · Problem Solver</text>
      <text x="60" y="440" font-family="JetBrains Mono, monospace, system-ui" font-size="20" fill="#5a5a6a">&gt; rahul-biswas-portfolio.pages.dev</text>
    </svg>
    `;

    await sharp(Buffer.from(svg))
        .resize(width, height)
        .png()
        .toFile(join(__dirname, 'public', 'og-image.png'));

    console.log('✓ OG image generated: public/og-image.png');
}

generateOGImage().catch(err => {
    console.error('✗ OG image generation failed:', err);
    process.exit(1);
});
