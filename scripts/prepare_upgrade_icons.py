"""Rebuild the upgrade icon set from supplied transparent PNGs using Pillow."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = root / "source-assets/upgrade-icons"
target = root / "public/assets/icons/upgrades"
target.mkdir(parents=True, exist_ok=True)
images = sorted(source.glob("*/*.png"))
if len(images) != 171 or len({p.stem for p in images}) != len(images):
    raise ValueError("Expected 171 uniquely named icons")
for path in images:
    with Image.open(path) as image:
        rgba = image.convert("RGBA")
        if rgba.getchannel("A").getextrema()[0] != 0 or not rgba.getbbox():
            raise ValueError(path.name)
        tab = path.name.startswith("tab_")
        size = 96 if tab else 192
        rgba.thumbnail((size, size), Image.Resampling.LANCZOS)
        rgba.save(target / (path.stem + ".webp"), lossless=tab, quality=92, method=6)
print(len(images), "icons,", sum(p.stat().st_size for p in target.glob("*.webp")), "bytes")
