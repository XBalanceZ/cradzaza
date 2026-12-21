"""Crop generated Spyfall portraits to a consistent 5:7 card format."""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
source = ROOT / "originals"
destination = ROOT / "cropped"
files = sorted(source.glob("*.png"))
if not files:
    raise SystemExit("No PNG files in originals/. Generate the images first.")
destination.mkdir(parents=True, exist_ok=True)
for path in files:
    with Image.open(path) as image:
        card = ImageOps.fit(image.convert("RGB"), (1000, 1400),
                            method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
        card.save(destination / path.name, optimize=True)
print(f"Cropped {len(files)} images to {destination}")
