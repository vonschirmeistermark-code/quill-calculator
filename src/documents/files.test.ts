import { describe, it, expect } from 'vitest';
import { DocumentFiles, MemoryBackend, ExistsError } from './files';

import { parse, serialize } from './format';
const createDocument = (name = 'X') => ({ id: 'd', name, problems: [[]], dirty: false });

describe('files', () => {
  it('save as, list, open, rename, recent', async () => {
    const f = new DocumentFiles(new MemoryBackend());
    const d = createDocument();
    const p = await f.saveAs(d, '/My Documents', 'Homework');
    expect(p).toBe('/My Documents/Homework.qdoc');
    await expect(f.saveAs(d, '/My Documents', 'Homework')).rejects.toBeInstanceOf(ExistsError);
    await f.newFolder('/My Documents', 'Maths');
    const list = await f.listFolder();
    expect(list.map((e) => e.name).sort()).toEqual(['Homework', 'Maths']);
    const opened = await f.open(p);
    expect(opened.name).toBe('Homework');
    const e = list.find((x) => x.name === 'Homework')!;
    const moved = await f.move(e, '/My Documents/Maths');
    expect((await f.recent()).map((x) => x.path)).toEqual([moved]);
    await expect(f.saveAs(d, '/My Documents', 'a/b')).rejects.toThrow();
  });
  it('rejects junk', () => {
    expect(() => parse('nope')).toThrow();
    expect(() => parse('{"magic":"x"}')).toThrow();
    const d = parse(serialize(createDocument('X')));
    expect(d.problems).toEqual([[]]);
  });
});
