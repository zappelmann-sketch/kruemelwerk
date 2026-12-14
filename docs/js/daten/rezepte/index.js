// Erzeugt von tools/erzeugen.mjs – nicht von Hand ändern.
import vanillekipferl from './vanillekipferl.js';
import zimtsterne from './zimtsterne.js';
import butterplaetzchen from './butterplaetzchen.js';
import elisenlebkuchen from './elisenlebkuchen.js';
import spritzgebaeck from './spritzgebaeck.js';
import kokosmakronen from './kokosmakronen.js';
import spitzbuben from './spitzbuben.js';
import nussecken from './nussecken.js';
import aachenerPrinten from './aachener-printen.js';
import engelsaugen from './engelsaugen.js';
import spekulatius from './spekulatius.js';
import bethmaennchen from './bethmaennchen.js';
import schwarzWeissGebaeck from './schwarz-weiss-gebaeck.js';
import heidesand from './heidesand.js';
import haselnussmakronen from './haselnussmakronen.js';
import honiglebkuchen from './honiglebkuchen.js';
import pfeffernuesse from './pfeffernuesse.js';
import dominosteine from './dominosteine.js';
import mandelhoernchen from './mandelhoernchen.js';
import florentiner from './florentiner.js';
import springerle from './springerle.js';
import stollenkonfekt from './stollenkonfekt.js';
import haferflockenplaetzchen from './haferflockenplaetzchen.js';
import baslerBrunsli from './basler-brunsli.js';
import cantuccini from './cantuccini.js';
import amaretti from './amaretti.js';
import kourabiedes from './kourabiedes.js';
import melomakarona from './melomakarona.js';
import baklava from './baklava.js';
import maamoul from './maamoul.js';
import pepparkakor from './pepparkakor.js';
import joulutorttu from './joulutorttu.js';
import kruidnoten from './kruidnoten.js';
import shortbread from './shortbread.js';
import alfajores from './alfajores.js';
import schokoCrinkles from './schoko-crinkles.js';

/** Alle Rezepte in der Reihenfolge der Übersicht. */
export const REZEPTE = [vanillekipferl, zimtsterne, butterplaetzchen, elisenlebkuchen, spritzgebaeck, kokosmakronen, spitzbuben, nussecken, aachenerPrinten, engelsaugen, spekulatius, bethmaennchen, schwarzWeissGebaeck, heidesand, haselnussmakronen, honiglebkuchen, pfeffernuesse, dominosteine, mandelhoernchen, florentiner, springerle, stollenkonfekt, haferflockenplaetzchen, baslerBrunsli, cantuccini, amaretti, kourabiedes, melomakarona, baklava, maamoul, pepparkakor, joulutorttu, kruidnoten, shortbread, alfajores, schokoCrinkles];
/** Rezept zu einer Kennung. Ohne geerbte Namen: REZEPT['constructor'] ist undefined, auch wenn eine Sicherung so etwas enthält. */
export const REZEPT = Object.assign(Object.create(null), Object.fromEntries(REZEPTE.map((r) => [r.id, r])));
