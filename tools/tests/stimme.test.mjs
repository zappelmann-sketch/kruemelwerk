// Regel fürs Vorlesen: Gerätestimme zuerst, Online-Stimme nur nach Zustimmung.
import test from 'node:test';
import assert from 'node:assert/strict';
import { istOnline, stimmeWaehlen } from '../../docs/js/rechnen/stimme.js';

const hedda = { name: 'Hedda', lang: 'de-DE', localService: true };
const katja = { name: 'Katja Online', lang: 'de-DE', localService: false };
const google = { name: 'Google Deutsch', lang: 'de-DE', localService: false };

test('istOnline erkennt nur Stimmen, die der Browser ausdrücklich als nicht lokal meldet', () => {
  assert.equal(istOnline(katja), true);
  assert.equal(istOnline(hedda), false);
  assert.equal(istOnline({ name: 'ohne Angabe' }), false);
  assert.equal(istOnline(null), false);
});

test('ohne Auswahl spricht die Stimme des Geräts – auch wenn eine Online-Stimme zuerst in der Liste steht', () => {
  assert.deepEqual(stimmeWaehlen([katja, hedda], '', false), { stimme: hedda });
  assert.deepEqual(stimmeWaehlen([katja, hedda], '', true), { stimme: hedda });
});

test('eine gewählte Gerätestimme wird ohne Rückfrage benutzt', () => {
  assert.deepEqual(stimmeWaehlen([katja, hedda], 'Hedda', false), { stimme: hedda });
});

test('eine gewählte Online-Stimme braucht die Zustimmung; bis dahin steht die Gerätestimme als Ersatz bereit', () => {
  assert.deepEqual(stimmeWaehlen([katja, hedda], 'Katja Online', false), { stimme: hedda, fragen: true, wunsch: katja });
  assert.deepEqual(stimmeWaehlen([katja, hedda], 'Katja Online', true), { stimme: katja });
});

test('gibt es nur Online-Stimmen, wird gefragt und ohne Zustimmung nicht gesprochen', () => {
  assert.deepEqual(stimmeWaehlen([katja, google], '', false), { stimme: null, fragen: true, wunsch: katja });
  assert.deepEqual(stimmeWaehlen([katja, google], '', true), { stimme: katja });
});

test('eine gespeicherte Stimme, die es auf diesem Gerät nicht gibt, fällt auf die Gerätestimme zurück', () => {
  assert.deepEqual(stimmeWaehlen([hedda], 'Stimme vom alten Handy', false), { stimme: hedda });
});

test('nennt der Browser gar keine deutsche Stimme, bleibt die Wahl ihm überlassen', () => {
  assert.deepEqual(stimmeWaehlen([], '', false), { stimme: null });
  assert.deepEqual(stimmeWaehlen(undefined, 'Hedda', true), { stimme: null });
});
