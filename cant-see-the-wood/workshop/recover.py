"""What an eye could find in the grain. Usage: python3 recover.py out.png frame1.png frame2.png ... (consecutive frames of the canvas, one pixel a grain)

The frames are all it gets. For each place it looks for the shift that best matches an earlier frame, over a small window and a few frames,
which is roughly what we do. Hue is the direction of the movement. What stands still stays dark."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


def recover(frames, reach=7, window=2.4, gap=2):
    h, w = frames[0].shape
    best, bx, by = np.full((h, w), -9.0), np.zeros((h, w)), np.zeros((h, w))
    for dy in range(-reach, reach + 1):
        for dx in range(-reach, reach + 1):
            match = sum(gaussian_filter(b * np.roll(a, (dy, dx), (0, 1)), window) for a, b in zip(frames, frames[gap:])) / (len(frames) - gap)
            better = match > best
            best[better], bx[better], by[better] = match[better], dx, dy
    moving = np.hypot(bx, by) > 0
    turn = (np.arctan2(-by, bx) / (2 * np.pi) + 0.5)[..., None]
    hue = np.clip(np.abs((turn + np.array([0, 2 / 3, 1 / 3])) % 1 * 6 - 3) - 1, 0, 1)
    return np.clip(best, 0, 1)[..., None] * np.where(moving[..., None], 0.25 + 0.75 * hue, 0.12)


if __name__ == '__main__':
    frames = [(np.asarray(Image.open(f).convert('L')) > 120).astype(np.float32) * 2 - 1 for f in sys.argv[2:]]
    Image.fromarray((recover(frames) * 255).astype(np.uint8)).save(sys.argv[1])
