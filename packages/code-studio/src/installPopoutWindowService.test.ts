import fs from 'fs';
import path from 'path';

it('is the first import of the app entry', () => {
  const entry = fs.readFileSync(path.resolve(__dirname, 'index.tsx'), 'utf8');
  const firstImport = entry.match(/^import .*$/m)?.[0];
  expect(firstImport).toMatch(/^import '\.\/installPopoutWindowService';/);
});
