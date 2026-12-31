export interface FastqRecord {
  id: string;
  /** Full defline after "@"; optional for backward-compatible consumer-created records. */
  title?: string;
  sequence: string;
  qualities: string;
  qscores: number[];
}

export function parseFASTQ(text: string): FastqRecord[] {
  if (text.length === 0) return [];

  // Scoped profile: nucleotide IUPAC sequence symbols and Sanger/Phred+33
  // qualities. Other FASTQ quality encodings are not auto-detected. Wrapped
  // sequence and quality lines are supported.
  const lines = text.split(/\r?\n/);
  if (text.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const out: FastqRecord[] = [];
  let i = 0;
  const fail = (message: string): never => {
    throw new Error(`FASTQ record ${out.length + 1}, line ${i + 1}: ${message}`);
  };

  while (i < lines.length) {
    const headerLine = lines[i] ?? '';
    if (!headerLine.startsWith('@')) fail('expected an "@" title line');
    const title = headerLine.slice(1);
    const id = title.trim().split(/\s+/)[0];
    if (!id) fail('title must contain a non-empty read identifier');
    i += 1;

    const sequenceParts: string[] = [];
    while (i < lines.length && !(lines[i] ?? '').startsWith('+')) {
      const part = lines[i] ?? '';
      if (!part) fail('sequence lines must not be empty');
      if (!/^[ACGTURYSWKMBDHVN]+$/i.test(part)) {
        fail('sequence contains whitespace or symbols outside the supported IUPAC DNA/RNA alphabet');
      }
      sequenceParts.push(part);
      i += 1;
    }
    if (i >= lines.length) fail('missing "+" separator line');
    if (sequenceParts.length === 0) fail('sequence must not be empty');

    const plusLine = lines[i] ?? '';
    const repeatedTitle = plusLine.slice(1);
    // A writer may repeat the full title or only the identifier before its optional description.
    if (repeatedTitle !== '' && repeatedTitle !== title && repeatedTitle !== id) {
      fail('repeated title on "+" line does not match the header');
    }
    i += 1;

    const sequence = sequenceParts.join('').toUpperCase();
    const qualityParts: string[] = [];
    let qualityLength = 0;
    while (i < lines.length && qualityLength < sequence.length) {
      const qualityLine = lines[i] ?? '';
      if (!qualityLine) fail('quality lines must not be empty');
      for (const character of qualityLine) {
        const code = character.charCodeAt(0);
        if (code < 33 || code > 126) {
          fail('quality characters must be printable ASCII 33-126 (Sanger/Phred+33)');
        }
      }
      qualityParts.push(qualityLine);
      qualityLength += qualityLine.length;
      if (qualityLength > sequence.length) fail('quality string is longer than the sequence');
      i += 1;
    }
    if (qualityLength < sequence.length) fail('quality string is shorter than the sequence');

    const qualities = qualityParts.join('');
    const qscores = Array.from(qualities, (character) => character.charCodeAt(0) - 33);
    out.push({ id, title, sequence, qualities, qscores });
  }

  return out;
}
