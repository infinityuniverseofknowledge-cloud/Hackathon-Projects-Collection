import { describe, it, expect } from 'vitest';
import { parseFASTA } from '@/lib/bio/parse/fasta';
import { parseFASTQ } from '@/lib/bio/parse/fastq';
import { parsePDB } from '@/lib/bio/parse/pdb';

describe('parseFASTA', () => {
  it('parses a single record', () => {
    const r = parseFASTA('>seq1 desc\nACGT\nACGT\n');
    expect(r).toHaveLength(1);
    expect(r[0].id).toBe('seq1');
    expect(r[0].sequence).toBe('ACGTACGT');
  });
  it('parses multiple records', () => {
    const r = parseFASTA('>a\nACGT\n>b\nTTTT\n');
    expect(r).toHaveLength(2);
    expect(r[1].id).toBe('b');
  });
});

describe('parseFASTQ', () => {
  it('parses 1 record with Phred+33 quality', () => {
    const r = parseFASTQ('@read1\nACGT\n+\nIIII\n');
    expect(r).toHaveLength(1);
    expect(r[0].qscores).toEqual([40, 40, 40, 40]);
  });

  it('preserves the complete Illumina title while keeping the first token as id', () => {
    const title = 'INST:7:FLOWCELL:2:1101:1000:2000 2:N:0:ACGT+TGCA';
    const r = parseFASTQ(`@${title}\nACGT\n+\nIIII\n`);
    expect(r[0].id).toBe('INST:7:FLOWCELL:2:1101:1000:2000');
    expect(r[0].title).toBe(title);
  });

  it('parses wrapped sequence and quality lines with an exact repeated title', () => {
    const r = parseFASTQ('@read 1 details\nacg\nTN\n+read 1 details\n!!\n###\n');
    expect(r).toHaveLength(1);
    expect(r[0].id).toBe('read');
    expect(r[0].sequence).toBe('ACGTN');
    expect(r[0].qualities).toBe('!!###');
    expect(r[0].qscores).toEqual([0, 0, 2, 2, 2]);
  });

  it('parses multiple records when quality lines contain delimiter-like characters', () => {
    const r = parseFASTQ('@one\nACG\n+\n@+!\n@two\nTN\n+\nII\n');
    expect(r).toHaveLength(2);
    expect(r[0].qscores).toEqual([31, 10, 0]);
    expect(r[1].sequence).toBe('TN');
  });

  it('accepts CRLF and maps printable Phred+33 boundary characters', () => {
    const r = parseFASTQ('@r\r\nAC\r\n+\r\n!~\r\n');
    expect(r[0].qscores).toEqual([0, 93]);
  });

  it('maps every printable Sanger quality character to its Phred+33 score', () => {
    const qualities = Array.from({ length: 94 }, (_, index) => String.fromCharCode(33 + index)).join('');
    const r = parseFASTQ(`@all-scores\n${'A'.repeat(qualities.length)}\n+\n${qualities}`);
    expect(r[0].qscores).toEqual(Array.from({ length: 94 }, (_, index) => index));
  });

  it('rejects invalid headers, sequence symbols, and mismatched titles', () => {
    expect(() => parseFASTQ('read\nA\n+\n!\n')).toThrow(/expected an "@" title line/);
    expect(() => parseFASTQ('@r\nACX\n+\n!!!\n')).toThrow(/outside the supported IUPAC/);
    expect(() => parseFASTQ('@r description\nACGT\n+other\nIIII\n')).toThrow(/does not match the header/);
  });

  it('rejects quality strings that do not match sequence length or encoding', () => {
    expect(() => parseFASTQ('@r\nACGT\n+\nIII\n')).toThrow(/quality string is shorter/);
    expect(() => parseFASTQ('@r\nAC\n+\nIII\n')).toThrow(/quality string is longer/);
    expect(() => parseFASTQ('@r\nA\n+\n \n')).toThrow(/printable ASCII 33-126/);
  });
});

describe('parsePDB', () => {
  it('parses ATOM lines', () => {
    const text = 'ATOM      1  N   ALA A   1      11.104   6.134  -6.504  1.00 20.00           N\n';
    const r = parsePDB(text);
    expect(r).toHaveLength(1);
    expect(r[0].name).toBe('N');
    expect(r[0].resName).toBe('ALA');
    expect(r[0].x).toBeCloseTo(11.104);
  });
});
