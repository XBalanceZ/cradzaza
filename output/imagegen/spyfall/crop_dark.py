"""Split the five dark sheets, excluding grid lines, and package the PNGs."""
import json
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

root = Path(__file__).resolve().parent
dest = root / "cropped"
dest.mkdir(exist_ok=True)
cards = {}
for item in json.loads((root / "layout.json").read_text()):
    with Image.open(root / "originals" / item["sheet"]) as sheet:
        x = round((item["column"] + .5) * sheet.width / 5)
        y = round((item["row"] + .5) * sheet.height / 3)
        cards[item["file"]] = sheet.crop((x-148, y-165, x+148, y+165))
with Image.open(root / "originals/special.png") as pair:
    cards["spy.png"] = pair.crop((0, 0, 768, 1024))
    cards["card-back.png"] = pair.crop((768, 0, 1536, 1024))
assert len(cards) == len({im.tobytes() for im in cards.values()}) == 62
with ZipFile(root / "spyfall-dark.zip", "w") as archive:
    for name, card in cards.items():
        card.save(dest / name)
        with Image.open(dest / name) as check:
            check.verify()
        archive.write(dest / name, name)
with ZipFile(root / "spyfall-dark.zip") as archive:
    assert archive.testzip() is None
    print(len(archive.namelist()), "verified")
