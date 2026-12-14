// Die Vorlagenfunktion html`` ist die Stelle, an der fremde Texte (Rezepte, Eingaben, Antworten von Diensten) ins Dokument kommen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { html, roh, esc } from '../../docs/js/kern/dom.js';

test('html`` maskiert eingesetzte Werte', () => {
  const boese = '<img src=x onerror="alert(1)">';
  assert.equal(String(html`<p>${boese}</p>`), '<p>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>');
  assert.equal(String(html`<a title="${'" onmouseover="x'}">a</a>`), '<a title="&quot; onmouseover=&quot;x">a</a>');
  assert.equal(esc("Omas 'Kekse' & <Co>"), 'Omas &#39;Kekse&#39; &amp; &lt;Co&gt;');
});

test('html`` lässt fertiges HTML durch und hängt Listen aneinander', () => {
  assert.equal(String(html`<ul>${['a', 'b'].map((x) => html`<li>${x}</li>`)}</ul>`), '<ul><li>a</li><li>b</li></ul>');
  assert.equal(String(html`<p>${roh('<b>fett</b>')}</p>`), '<p><b>fett</b></p>');
  assert.equal(String(html`<p>${['<i>', roh('<br>')]}</p>`), '<p>&lt;i&gt;<br></p>');
});

test('html``: nichts für null, undefined und Wahrheitswerte im Text – Zahlen bleiben', () => {
  assert.equal(String(html`<p>${null}${undefined}${false}${true}</p>`), '<p></p>');
  assert.equal(String(html`<p>${0} ${12.5}</p>`), '<p>0 12.5</p>');
  assert.equal(String(html`<p>${false && html`<b>x</b>`}</p>`), '<p></p>');
  assert.equal(String(html`<p class="${false && 'an'}">x</p>`), '<p class="">x</p>');
});

test('html``: Wahrheitswerte in ARIA-Attributen werden zu „true“ und „false“', () => {
  assert.equal(String(html`<button aria-pressed="${true}">x</button>`), '<button aria-pressed="true">x</button>');
  assert.equal(String(html`<button class="chip" aria-expanded="${false}" data-x="1">x</button>`), '<button class="chip" aria-expanded="false" data-x="1">x</button>');
  assert.equal(String(html`<button aria-pressed='${false}'>x</button>`), "<button aria-pressed='false'>x</button>");
  assert.equal(String(html`<button aria-label="${'Text'}" aria-pressed="${1 > 0}">x</button>`), '<button aria-label="Text" aria-pressed="true">x</button>');
});
