#!/usr/bin/env node
'use strict';
// Dependency-free integration tests for the actual station transaction functions
// embedded in AetherStation.html. Run: node aether_tests.js [path/to/AetherStation.html]
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const htmlPath = path.resolve(process.argv[2] || path.join(__dirname, 'AetherStation.html'));
const html = fs.readFileSync(htmlPath, 'utf8');
const blockStart = html.indexOf('/* ── Transações de construção: custos de referência em milhares de créditos ── */');
const blockEnd = html.indexOf('function genStation(){', blockStart);
if (blockStart < 0 || blockEnd < 0) throw new Error('Não foi possível extrair as funções transacionais reais do HTML.');
const transactionCode = html.slice(blockStart, blockEnd);
const generatorStart = html.indexOf('function genStation(){');
const generatorEnd = html.indexOf('function saveStation(){', generatorStart);
if (generatorStart < 0 || generatorEnd < 0) throw new Error('Gerador não encontrado no HTML.');
const generatorCode = html.slice(generatorStart, generatorEnd);

function harness({station = ['EM', 'EM', 'EM'], credits = 1_000_000, random = () => 0.1} = {}) {
  const toasts = [];
  const cells = new Map(station.map((type, i) => [i, {
    className: 'deck ' + type,
    attributes: {},
    setAttribute(k, v) { this.attributes[k] = v; }
  }]));
  const elements = {
    deckInfo: { textContent: '' },
    deckSel: { value: '' },
    mapStats: { innerHTML: '' }
  };
  let updates = 0;
  const math = Object.create(Math);
  math.random = random;
  const ctx = {
    APP: { station: station.slice(), credits, deckType: null },
    Math: math,
    Number,
    Array,
    Object,
    toast: (message, kind) => toasts.push({message, kind}),
    fC: n => 'CR ' + n,
    $: id => elements[id] || null,
    document: { querySelector: selector => {
      const m = selector.match(/^\.deck\[data-i="(\d+)"\]$/);
      return m ? (cells.get(Number(m[1])) || null) : null;
    } },
    updateHeader: () => { updates++; }
  };
  vm.createContext(ctx);
  vm.runInContext(transactionCode, ctx, {filename: 'AetherStation.transaction.js'});
  return {ctx, toasts, cells, elements, get updates(){return updates;}};
}

test('instalação individual debita exatamente uma vez no índice correto', () => {
  const h = harness({credits: 500_000});
  h.ctx.setDeckType('HB');
  assert.equal(h.ctx.placeDeck(2), true);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['EM', 'EM', 'HB']);
  assert.equal(h.ctx.APP.credits, 380_000);
  assert.equal(h.cells.get(2).className, 'deck HB');
  assert.equal(h.cells.get(2).attributes['aria-label'], 'Compartimento 3: HB');
  assert.equal(h.updates, 1);
});

test('saldo insuficiente não altera mapa, DOM ou saldo', () => {
  const h = harness({credits: 119_999});
  h.ctx.setDeckType('HB');
  assert.equal(h.ctx.placeDeck(0), false);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['EM', 'EM', 'EM']);
  assert.equal(h.ctx.APP.credits, 119_999);
  assert.equal(h.cells.get(0).className, 'deck EM');
  assert.equal(h.toasts.at(-1).kind, 'er');
  assert.equal(h.updates, 0);
});

test('recusa índice fora da grade, índice fracionário e célula ocupada', () => {
  const h = harness({station: ['EM', 'PW'], credits: 1_000_000});
  h.ctx.setDeckType('HB');
  for (const i of [-1, 2, 0.5, '0']) assert.equal(h.ctx.placeDeck(i), false);
  assert.equal(h.ctx.placeDeck(1), false);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['EM', 'PW']);
  assert.equal(h.ctx.APP.credits, 1_000_000);
  assert.equal(h.cells.get(1).className, 'deck PW');
});

test('clique repetido no mesmo compartimento não cobra nem sobrescreve', () => {
  const h = harness({credits: 500_000});
  h.ctx.setDeckType('HB');
  assert.equal(h.ctx.placeDeck(0), true);
  assert.equal(h.ctx.placeDeck(0), false);
  assert.equal(h.ctx.APP.credits, 380_000);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['HB', 'EM', 'EM']);
});

test('tipo desconhecido e sem tipo são recusados', () => {
  const h = harness();
  h.ctx.setDeckType('INEXISTENTE');
  assert.equal(h.ctx.APP.deckType, null);
  assert.equal(h.ctx.placeDeck(0), false);
  assert.equal(h.ctx.APP.credits, 1_000_000);
});

test('preenchimento em lote insuficiente é atômico e preserva seleção', () => {
  const h = harness({station: ['EM', 'PW', 'EM'], credits: 239_999, random: () => 0});
  h.ctx.setDeckType('CR');
  assert.equal(h.ctx.fillStation('HB'), false);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['EM', 'PW', 'EM']);
  assert.equal(h.ctx.APP.credits, 239_999);
  assert.equal(h.ctx.APP.deckType, 'CR');
  assert.equal(h.cells.get(0).className, 'deck EM');
  assert.equal(h.cells.get(1).className, 'deck PW');
});

test('preenchimento em lote cobra total, só usa vazios e atualiza créditos', () => {
  const h = harness({station: ['EM', 'PW', 'EM'], credits: 300_000, random: () => 0});
  assert.equal(h.ctx.fillStation('HB'), true);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['HB', 'PW', 'HB']);
  assert.equal(h.ctx.APP.credits, 60_000);
  assert.equal(h.ctx.APP.deckType, 'HB');
  assert.equal(h.cells.get(1).className, 'deck PW');
  assert.equal(h.updates, 1);
});

test('lote sem célula elegível não cobra', () => {
  const h = harness({station: ['PW', 'HB'], credits: 900_000, random: () => 0});
  assert.equal(h.ctx.fillStation('LS'), false);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['PW', 'HB']);
  assert.equal(h.ctx.APP.credits, 900_000);
});

test('gerador procedural acrescenta apenas em vazios e cobra valor previsto', () => {
  const h = harness({station: ['HB', 'EM', 'PW', 'EM'], credits: 240_000, random: () => 0});
  h.ctx.pk = types => types[0];
  h.ctx.buildStationGrid = () => {};
  h.ctx.lg = () => {};
  vm.runInContext(generatorCode, h.ctx);
  assert.equal(h.ctx.genStation(), true);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['HB', 'HB', 'PW', 'HB']);
  assert.equal(h.ctx.APP.credits, 0);
});

test('gerador não cria módulos grátis quando orçamento não cobre nenhum', () => {
  const h = harness({station: ['EM', 'PW'], credits: 119_999, random: () => 0});
  h.ctx.pk = types => types[0];
  h.ctx.buildStationGrid = () => {};
  h.ctx.lg = () => {};
  vm.runInContext(generatorCode, h.ctx);
  assert.equal(h.ctx.genStation(), false);
  assert.deepEqual(Array.from(h.ctx.APP.station), ['EM', 'PW']);
  assert.equal(h.ctx.APP.credits, 119_999);
});

test('resumo fornece ocupação, capacidade e custo-base estimado', () => {
  const h = harness({station: ['HB', 'PW', 'EM', 'UNKNOWN'], credits: 1});
  h.ctx.renderMapStats();
  const markup = h.elements.mapStats.innerHTML;
  assert.ok(markup.includes('3/4'));
  assert.match(markup, /75% ocupados/);
  assert.match(markup, /CR 370000/); // HB 120k + PW 250k; unknown type excluded
  assert.match(markup, /estimativa/);
});

test('HTML sinaliza simulação e disponibiliza operação de teclado nas células', () => {
  assert.match(html, /SIMULAÇÃO LOCAL · DADOS FICTÍCIOS/);
  assert.match(html, /não há conexão com sensores ou uma estação real/);
  assert.match(html, /role="button" tabindex="0" aria-label=/);
  assert.match(html, /event\.keyCode===13\|\|event\.keyCode===32/);
});

console.log('HTML sob teste:', htmlPath);
