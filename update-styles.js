import fs from 'fs';

let content = fs.readFileSync('src/App.tsx', 'utf8');

const replacements = {
  'bg-black': 'bg-canvas',
  'text-slate-100': 'text-ink-primary',
  'text-slate-400': 'text-ink-secondary',
  'text-slate-500': 'text-ink-tertiary',
  'text-slate-600': 'text-ink-tertiary',
  'text-amber-500': 'text-accent-500',
  'bg-amber-500': 'bg-accent-500',
  'bg-amber-400': 'bg-accent-400',
  'text-black': 'text-white',
  'bg-white/5': 'bg-surface',
  'bg-white/10': 'bg-elevated',
  'border-white/10': 'border-line-subtle',
  'border-white/20': 'border-line-strong',
  'border-white/5': 'border-line-subtle',
  'border-transparent': 'border-transparent',
  'shadow-amber-500/20': 'shadow-accent-500/20',
  'shadow-amber-500/10': 'shadow-accent-500/10',
  'shadow-black/50': 'shadow-sm',
  'ring-amber-500/30': 'ring-accent-500/30',
  'border-amber-500/30': 'border-accent-500/30',
  'border-amber-500/20': 'border-accent-500/20',
  'bg-amber-500/10': 'bg-accent-500/10',
  'bg-amber-500/20': 'bg-accent-500/20',
  'bg-amber-500/50': 'bg-accent-500/50',
  'text-amber-500/50': 'text-accent-500/50',
  'bg-green-500/20': 'bg-success-bg',
  'bg-green-500/10': 'bg-success-bg',
  'text-green-400': 'text-success',
  'border-green-500/20': 'border-success',
  'shadow-green-500/10': 'shadow-success/10',
  'bg-red-500/20': 'bg-danger-bg',
  'text-red-400': 'text-danger',
  'font-sans': 'font-ui',
  'font-mono': 'font-mono text-ink-secondary',
  'bg-transparent': 'bg-transparent',
  'selection:bg-amber-500/30': 'selection:bg-accent-500/30'
};

// First handle specific edge cases (like text-white when bg-amber-500 was original)
content = content.replace(/text-black/g, 'text-canvas');
content = content.replace(/bg-black\/80/g, 'bg-canvas/80');
content = content.replace(/bg-black\/90/g, 'bg-canvas/90');

for (const [oldClass, newClass] of Object.entries(replacements)) {
  content = content.split(oldClass).join(newClass);
}

// Ensure the hero font uses display
content = content.replace(/font-extrabold tracking-tighter/g, 'font-display font-medium tracking-tight');
content = content.replace(/rounded-\[32px\]/g, 'rounded-xl');
content = content.replace(/rounded-2xl/g, 'rounded-lg');
content = content.replace(/font-black/g, 'font-semibold');

// Specifically handle the icons/badges originally black on amber
// Now they are white on accent-500
content = content.replace('w-5 h-5 text-canvas', 'w-5 h-5 text-white');
content = content.replace('w-4 h-4 text-canvas', 'w-4 h-4 text-white');

fs.writeFileSync('src/App.tsx', content);

console.log('App.tsx styles updated successfully.');
