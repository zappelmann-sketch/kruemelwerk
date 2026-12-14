#!/usr/bin/env python3
"""Erzeugt aus rohbilder/quellen.json die zugeschnittenen WebP-Bilder, die Bildnachweise
(docs/js/daten/bildnachweise.js) und Kontaktbögen (rohbilder/uebersicht-N.jpg). Für Sorten ohne frei lizenziertes Foto
liegt ein mit KI erzeugtes Bild in rohbilder/ki/<id>.png (Alternativtexte in rohbilder/ki-bilder.json).
Aufruf ohne Argumente aus dem Projektordner:  python tools/bilder.py"""
import io, json, os, glob, site, sys
sys.path.append(site.getusersitepackages())   # mit „python -I“ gestartet (empfohlen bei fremden Bilddateien) fehlt sonst Pillow
from PIL import Image, ImageCms, ImageDraw, ImageFont, ImageOps, ImageStat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRGB = ImageCms.createProfile("sRGB")
ZIELE = {  # Art: (Breite, Höhe, Qualität) groß und klein
    "rezept": ((1200, 900, 80), (600, 450, 78)),
    "stimmung": ((1600, 900, 80), (800, 450, 78)),
}

def pfad(*teile):
    return os.path.join(ROOT, *teile)

def lade(datei):
    im = Image.open(datei)
    im.load()
    im = ImageOps.exif_transpose(im)          # Drehung übernehmen, EXIF danach verwerfen
    prof = im.info.get("icc_profile")
    if prof:
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(prof))
            im = ImageCms.profileToProfile(im.convert("RGB"), src, SRGB, outputMode="RGB")
        except Exception:
            im = im.convert("RGB")
    return im.convert("RGB")

def zuschnitt(im, breite, hoehe, fokus):
    """Deckungs-Zuschnitt (cover) um den Fokuspunkt, anschließend mit LANCZOS verkleinert."""
    w, h = im.size
    ziel = breite / hoehe
    if w / h > ziel:
        cw, ch = h * ziel, h
    else:
        cw, ch = w, w / ziel
    x0 = min(max(fokus[0] * w - cw / 2, 0), w - cw)
    y0 = min(max(fokus[1] * h - ch / 2, 0), h - ch)
    box = (round(x0), round(y0), round(x0 + cw), round(y0 + ch))
    return im.resize((breite, hoehe), Image.LANCZOS, box=box)

def mittelfarbe(im):
    kl = im.resize((64, 48), Image.BOX)
    r, g, b = (round(v) for v in ImageStat.Stat(kl).mean[:3])
    return f"#{r:02x}{g:02x}{b:02x}"

def kontaktboegen(liste):
    try:
        font = ImageFont.truetype("arial.ttf", 18)
    except Exception:
        font = ImageFont.load_default()
    for alt in glob.glob(pfad("rohbilder", "uebersicht-*.jpg")):
        os.remove(alt)
    for n, start in enumerate(range(0, len(liste), 12), 1):
        bogen = Image.new("RGB", (1600, 900), "#222")
        for j, (ident, kachel) in enumerate(liste[start:start + 12]):
            k = ImageOps.pad(kachel, (400, 300), color="#222")
            d = ImageDraw.Draw(k)
            d.rectangle((0, 276, 400, 300), fill="#000")
            d.text((6, 278), ident, fill="#fff", font=font)
            bogen.paste(k, ((j % 4) * 400, (j // 4) * 300))
        bogen.save(pfad("rohbilder", f"uebersicht-{n}.jpg"), quality=85)

def main():
    quellen = json.load(open(pfad("rohbilder", "quellen.json"), encoding="utf-8"))
    nachweise, kacheln = {}, []
    for q in quellen:
        art = "stimmung" if q["id"].startswith("stimmung-") else "rezept"
        ordner = pfad("docs", "bilder", "rezepte" if art == "rezept" else "stimmung")
        os.makedirs(ordner, exist_ok=True)
        im = lade(pfad(q["rohdatei"]))
        gross, klein = ZIELE[art]
        farbe = None
        for (b, h, qual), suffix in ((gross, ""), (klein, "-k")):
            z = zuschnitt(im, b, h, q["fokus"])
            z.save(os.path.join(ordner, f"{q['id']}{suffix}.webp"), "WEBP", quality=qual, method=6)
            if suffix == "":
                farbe = mittelfarbe(z)
                kacheln.append((q["id"], z.resize((400, 225) if art == "stimmung" else (400, 300), Image.LANCZOS)))
        nachweise[q["id"]] = {
            "titel": q["titel"], "urheber": q["urheber"], "lizenz": q["lizenz"], "lizenzUrl": q["lizenzUrl"],
            "quelle": q["quelle"], "aenderung": "zugeschnitten und verkleinert", "farbe": farbe, "alt": q["alt"],
        }
        if q.get("symbol"):
            nachweise[q["id"]]["symbol"] = q["symbol"]   # Foto eines sehr ähnlichen Gebäcks – die App kennzeichnet es als Symbolbild
        print("ok", q["id"], q["qualitaet"])
    # KI-Bilder: Für Sorten ohne frei lizenziertes Foto liegt ein mit KI erzeugtes Bild in rohbilder/ki/<id>.png (auch .jpg/.webp).
    # Alternativtext und Fokus stehen in rohbilder/ki-bilder.json; die App kennzeichnet diese Bilder als KI-generiert.
    kdatei = pfad("rohbilder", "ki-bilder.json")
    if os.path.exists(kdatei):
        for ident, k in json.load(open(kdatei, encoding="utf-8")).items():
            if ident in nachweise:
                print("FOTO VORHANDEN, KI-Bild übersprungen:", ident); continue
            roh = next((d for d in (pfad("rohbilder", "ki", ident + e) for e in (".png", ".jpg", ".jpeg", ".webp")) if os.path.exists(d)), None)
            if not roh:
                print("KI-BILD FEHLT:", ident); continue
            im = lade(roh)
            ordner = pfad("docs", "bilder", "rezepte")
            gross, klein = ZIELE["rezept"]
            farbe = None
            for (b, h, qual), suffix in ((gross, ""), (klein, "-k")):
                z = zuschnitt(im, b, h, k.get("fokus", [0.5, 0.5]))
                z.save(os.path.join(ordner, f"{ident}{suffix}.webp"), "WEBP", quality=qual, method=6)
                if suffix == "":
                    farbe = mittelfarbe(z)
                    kacheln.append((ident, z.resize((400, 300), Image.LANCZOS)))
            nachweise[ident] = {
                "ki": True, "titel": "KI-generiertes Bild", "urheber": k.get("werkzeug", "ChatGPT/Codex (OpenAI)"), "lizenz": "KI-generiert",
                "lizenzUrl": "", "quelle": "", "aenderung": "zugeschnitten und verkleinert", "farbe": farbe, "alt": k["alt"],
            }
            print("ok", ident, "KI-Bild")
    os.makedirs(pfad("docs", "js", "daten"), exist_ok=True)
    with open(pfad("docs", "js", "daten", "bildnachweise.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// automatisch erzeugt von tools/bilder.py\n")
        f.write("export const BILDER = " + json.dumps(nachweise, ensure_ascii=False, indent=2) + ";\n")
    kontaktboegen(kacheln)

if __name__ == "__main__":
    main()
