"""The sky of the hour, the same formula and numbers as src/render/sky.ts. Blender axes: x right, y ahead, z up."""
import numpy as np

ZENITH = np.array([0.52, 0.90, 2.01]) * 5.0e-4
EDGE = np.array([0.80, 0.98, 1.55]) * 1.15e-3
WEST = np.array([1.35, 0.92, 0.75]) * 9e-4


def radiance(d):
    """cd/m2 / 10,000 from the directions `d` (..., 3)."""
    up = np.maximum(d[..., 2], 0)[..., None]
    low = np.exp(-3.2 * up)
    west = ((0.5 - 0.5 * d[..., 0]) ** 2)[..., None] * np.exp(-6 * up)
    sky = ZENITH * (1 - low) + EDGE * low + WEST * west
    k = np.clip((d[..., 2] + 0.03) / 0.04, 0, 1)
    k = (k * k * (3 - 2 * k))[..., None]
    return sky * (0.06 + 0.94 * k)


def directions(width, height):
    """Direction of every pixel of a round picture as Cycles lays it out, first row at the bottom."""
    u = (np.arange(width) + 0.5) / width
    v = (np.arange(height) + 0.5) / height
    phi, theta = (0.5 - u) * 2 * np.pi, (v - 0.5) * np.pi
    p, q = np.meshgrid(phi, theta)
    return np.stack([np.cos(q) * np.cos(p), np.cos(q) * np.sin(p), np.sin(q)], 2)
