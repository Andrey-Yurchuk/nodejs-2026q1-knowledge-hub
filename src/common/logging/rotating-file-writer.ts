import {
  appendFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

function timestampForFilename(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

export class RotatingFileWriter {
  constructor(
    private readonly filePath: string,
    private readonly maxBytes: number,
  ) {
    mkdirSync(dirname(this.filePath), { recursive: true });
  }

  appendLine(line: string): void {
    const data = Buffer.from(`${line}\n`, 'utf8');
    let current = 0;
    if (existsSync(this.filePath)) {
      current = statSync(this.filePath).size;
    }
    if (current > 0 && current + data.length > this.maxBytes) {
      const dir = dirname(this.filePath);
      const rotated = join(dir, `app-${timestampForFilename()}.log`);
      renameSync(this.filePath, rotated);
    }
    appendFileSync(this.filePath, data, { flag: 'a' });
  }
}
