#!/usr/bin/env node

// Simple SVG-based icon generator for the Instagram Live Comment Capture extension
const fs = require('fs');
const path = require('path');

// Create SVG for each size
const sizes = [16, 48, 128];

function generateSVG(size) {
  const bubbleSize = size * 0.5;
  const bubbleX = size * 0.25;
  const bubbleY = size * 0.2;
  const dotRadius = size * 0.03;
  const dotY = bubbleY + bubbleSize * 0.35;
  const liveDotSize = size * 0.15;
  const liveDotX = size * 0.7;
  const liveDotY = size * 0.75;
  const radius = size * 0.2;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGradient" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#833AB4;stop-opacity:1" />
      <stop offset="50%" style="stop-color:#C13584;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#E1306C;stop-opacity:1" />
    </linearGradient>
  </defs>

  <!-- Background rounded rectangle -->
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#bgGradient)"/>

  <!-- Chat bubble -->
  <rect x="${bubbleX}" y="${bubbleY}" width="${bubbleSize}" height="${bubbleSize * 0.7}" rx="${size * 0.08}" fill="white"/>

  <!-- Bubble tail -->
  <path d="M ${bubbleX + bubbleSize * 0.2},${bubbleY + bubbleSize * 0.7} L ${bubbleX + bubbleSize * 0.15},${bubbleY + bubbleSize * 0.9} L ${bubbleX + bubbleSize * 0.35},${bubbleY + bubbleSize * 0.7} Z" fill="white"/>

  <!-- Dots inside bubble -->
  <circle cx="${bubbleX + bubbleSize * 0.25}" cy="${dotY}" r="${dotRadius}" fill="#833AB4"/>
  <circle cx="${bubbleX + bubbleSize * 0.5}" cy="${dotY}" r="${dotRadius}" fill="#833AB4"/>
  <circle cx="${bubbleX + bubbleSize * 0.75}" cy="${dotY}" r="${dotRadius}" fill="#833AB4"/>

  <!-- Live indicator glow -->
  <circle cx="${liveDotX}" cy="${liveDotY}" r="${liveDotSize * 1.2}" fill="rgba(255, 68, 68, 0.3)"/>

  <!-- Live indicator dot -->
  <circle cx="${liveDotX}" cy="${liveDotY}" r="${liveDotSize}" fill="#FF4444" stroke="white" stroke-width="${size * 0.02}"/>
</svg>`;
}

// Create icons directory if it doesn't exist
const iconsDir = path.join(__dirname, 'icons');
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir);
}

// Generate SVG files for each size
sizes.forEach(size => {
  const svg = generateSVG(size);
  const filename = path.join(iconsDir, `icon${size}.svg`);
  fs.writeFileSync(filename, svg);
  console.log(`✓ Generated ${filename}`);
});

console.log('\n📝 SVG files created!');
console.log('\nTo convert to PNG (if you have ImageMagick or similar):');
sizes.forEach(size => {
  console.log(`  convert icons/icon${size}.svg icons/icon${size}.png`);
});
console.log('\nOr use the generate-icon.html file in your browser to download PNG versions.');
