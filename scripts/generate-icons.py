#!/usr/bin/env python3
"""
Deterministic supersampled extension icon generator for BiliLume.
Renders the exact 128x128 Frosted Prism Screen geometry on a 1024x1024 float32
SDF canvas with premultiplied-alpha Lanczos downsampling (zero dark halos).
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Tuple

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ICON_DIR = ROOT / "public" / "icon"


def hex_to_rgb01(h: str) -> np.ndarray:
    h = h.lstrip("#")
    return np.array([int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)], dtype=np.float32) / 255.0


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def sdf_rounded_rect(
    x: np.ndarray, y: np.ndarray, rx0: float, ry0: float, w: float, h: float, r: float
) -> np.ndarray:
    cx = rx0 + w * 0.5
    cy = ry0 + h * 0.5
    hx = w * 0.5 - r
    hy = h * 0.5 - r
    dx = np.abs(x - cx) - hx
    dy = np.abs(y - cy) - hy
    outside = np.sqrt(np.maximum(dx, 0.0) ** 2 + np.maximum(dy, 0.0) ** 2)
    inside = np.minimum(np.maximum(dx, dy), 0.0)
    return outside + inside - r


def sdf_capsule(
    x: np.ndarray,
    y: np.ndarray,
    ax: float,
    ay: float,
    bx: float,
    by: float,
    radius: float,
) -> np.ndarray:
    pax = x - ax
    pay = y - ay
    bax = bx - ax
    bay = by - ay
    h = np.clip((pax * bax + pay * bay) / (bax * bax + bay * bay), 0.0, 1.0)
    dx = pax - bax * h
    dy = pay - bay * h
    return np.sqrt(dx * dx + dy * dy) - radius


def sdf_triangle(
    x: np.ndarray,
    y: np.ndarray,
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    p2: Tuple[float, float],
) -> np.ndarray:
    # Exact signed distance to a 2D triangle (Inigo Quilez formula)
    pts = [p0, p1, p2]
    d2 = np.full_like(x, 1e9, dtype=np.float32)
    s = np.full_like(x, -1e9, dtype=np.float32)

    # Compute winding sign
    area2 = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0])
    orient = 1.0 if area2 >= 0 else -1.0

    for i in range(3):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % 3]
        ex, ey = bx - ax, by - ay
        px, py = x - ax, y - ay
        t = np.clip((px * ex + py * ey) / (ex * ex + ey * ey), 0.0, 1.0)
        qx, qy = px - ex * t, py - ey * t
        d2 = np.minimum(d2, qx * qx + qy * qy)
        cross = orient * (ex * py - ey * px)
        s = np.maximum(s, -cross)

    sign = np.where(s <= 0.0, -1.0, 1.0)
    return sign * np.sqrt(d2)


def sdf_four_point_star(
    x: np.ndarray, y: np.ndarray, cx: float, cy: float, r_outer: float, r_inner: float
) -> np.ndarray:
    # Fold into first quadrant and test against 2 segments forming one star arm
    dx = np.abs(x - cx)
    dy = np.abs(y - cy)
    # Build 4-point star as union of 2 triangles in first quadrant (symmetry)
    p_mid = (r_inner * math.sqrt(0.5), r_inner * math.sqrt(0.5))
    d1 = sdf_triangle(dx, dy, (0.0, 0.0), (r_outer, 0.0), p_mid)
    d2 = sdf_triangle(dx, dy, (0.0, 0.0), p_mid, (0.0, r_outer))
    return np.minimum(d1, d2)


def composite_over(dst: np.ndarray, src_rgb: np.ndarray, src_a: np.ndarray) -> np.ndarray:
    """Alpha-composite straight src_rgb/src_a over straight RGBA dst in float32."""
    sa = np.clip(src_a, 0.0, 1.0)[..., None]
    da = dst[..., 3:4]
    out_a = sa + da * (1.0 - sa)
    out_rgb_premul = src_rgb * sa + dst[..., :3] * da * (1.0 - sa)
    out_rgb = np.where(out_a > 1e-6, out_rgb_premul / np.maximum(out_a, 1e-6), 0.0)
    return np.concatenate([out_rgb, out_a], axis=-1)


def render_bililume_canvas(
    res: int = 1024,
    *,
    accent_start: str = "#FF7FA5",
    accent_mid: str = "#FB7299",
    accent_end: str = "#7C6CF6",
    aurora_hex: str = "#38BDF8",
    aurora_opacity: float = 0.38,
    play_start: str = "#FB7299",
    play_end: str = "#7C5CFA",
    fg_hex: str = "#FFFFFF",
    small_16_tune: bool = False,
) -> np.ndarray:
    """Render BiliLume Frosted Prism Screen logo on a float32 straight-RGBA canvas."""
    coords = (np.arange(res, dtype=np.float32) + 0.5) * (128.0 / res)
    x, y = np.meshgrid(coords, coords)
    aa = 1.5 * (128.0 / res)

    canvas = np.zeros((res, res, 4), dtype=np.float32)
    fg = hex_to_rgb01(fg_hex)

    # Layer 1: Outer Squircle Base
    d_sq = sdf_rounded_rect(x, y, 8.0, 8.0, 112.0, 112.0, 28.0)
    sq_mask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_sq)

    # Diagonal linear gradient (12,10) -> (116,118)
    vx, vy = 104.0, 108.0
    t_bg = np.clip(((x - 12.0) * vx + (y - 10.0) * vy) / (vx * vx + vy * vy), 0.0, 1.0)
    c0, c1, c2 = hex_to_rgb01(accent_start), hex_to_rgb01(accent_mid), hex_to_rgb01(accent_end)
    t1 = np.clip(t_bg / 0.46, 0.0, 1.0)[..., None]
    t2 = np.clip((t_bg - 0.46) / 0.54, 0.0, 1.0)[..., None]
    base_rgb = np.where(t_bg[..., None] <= 0.46, c0 * (1.0 - t1) + c1 * t1, c1 * (1.0 - t2) + c2 * t2)

    canvas = composite_over(canvas, base_rgb, sq_mask)

    # Aurora cyan radial glow top-right (98, 22, r=64)
    if aurora_opacity > 0:
        dist_au = np.sqrt((x - 98.0) ** 2 + (y - 22.0) ** 2)
        au_a = np.clip(1.0 - dist_au / 64.0, 0.0, 1.0) ** 1.45 * aurora_opacity * sq_mask
        au_rgb = np.broadcast_to(hex_to_rgb01(aurora_hex), (res, res, 3))
        canvas = composite_over(canvas, au_rgb, au_a)

    # Inner specular rim (1.5px stroke inset inside squircle)
    rim_half = 0.75
    d_rim = np.abs(d_sq + rim_half) - rim_half
    rim_mask = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_rim)) * sq_mask * 0.38
    canvas = composite_over(canvas, np.broadcast_to(fg, (res, res, 3)), rim_mask)

    # Layer 2: Back Frosted Echo Card (x=36, y=33, w=66, h=48, rx=14)
    d_back = sdf_rounded_rect(x, y, 36.0, 33.0, 66.0, 48.0, 14.0)
    back_fill_a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_back)) * (0.30 if small_16_tune else 0.24)
    canvas = composite_over(canvas, np.broadcast_to(fg, (res, res, 3)), back_fill_a)
    d_back_stroke = np.abs(d_back) - (1.0 if small_16_tune else 0.75)
    back_stroke_a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_back_stroke)) * (
        0.50 if small_16_tune else 0.42
    )
    canvas = composite_over(canvas, np.broadcast_to(fg, (res, res, 3)), back_stroke_a)

    # Layer 3: Refractive Light-Beam Antennas
    ant_r = (5.6 * 1.25 if small_16_tune else 5.6) * 0.5
    d_ant_l = sdf_capsule(x, y, 43.0, 24.0, 51.5, 38.0, ant_r)
    d_ant_r = sdf_capsule(x, y, 75.0, 24.0, 66.5, 38.0, ant_r)
    d_ant = np.minimum(d_ant_l, d_ant_r)
    t_ant = np.clip((y - 24.0) / 14.0, 0.0, 1.0)
    ant_op = 0.96 * (1.0 - t_ant) + 0.78 * t_ant
    ant_a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_ant)) * ant_op
    canvas = composite_over(canvas, np.broadcast_to(fg, (res, res, 3)), ant_a)

    # Layer 4: Front Frosted Glass Screen (x=26, y=41, w=66, h=48, rx=14)
    # Soft drop shadow (dy=4, blur=5 in 128-unit space)
    d_front_sh = sdf_rounded_rect(x, y - 4.0, 26.0, 41.0, 66.0, 48.0, 14.0)
    sh_raw = (1.0 - smoothstep(-aa, aa, d_front_sh)) * 255.0
    sh_img = Image.fromarray(sh_raw.astype(np.uint8), mode="L").filter(
        ImageFilter.GaussianBlur(radius=5.0 * (res / 128.0))
    )
    sh_a = (np.asarray(sh_img, dtype=np.float32) / 255.0) * 0.22 * sq_mask
    sh_rgb = np.broadcast_to(hex_to_rgb01("#1C103A"), (res, res, 3))
    canvas = composite_over(canvas, sh_rgb, sh_a)

    # Front glass milky gradient fill
    d_front = sdf_rounded_rect(x, y, 26.0, 41.0, 66.0, 48.0, 14.0)
    t_fg = np.clip(((x - 26.0) * 66.0 + (y - 41.0) * 48.0) / (66.0**2 + 48.0**2), 0.0, 1.0)
    front_fill_op = (0.96 if small_16_tune else 0.93) * (1.0 - t_fg) + (
        0.82 if small_16_tune else 0.72
    ) * t_fg
    front_fill_a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_front)) * front_fill_op
    canvas = composite_over(canvas, np.broadcast_to(fg, (res, res, 3)), front_fill_a)

    # Front glass specular border
    d_front_stroke = np.abs(d_front) - 0.8
    front_border_op = 0.96 * (1.0 - t_fg) + 0.38 * t_fg
    front_border_a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_front_stroke)) * front_border_op
    canvas = composite_over(canvas, np.broadcast_to(fg, (res, res, 3)), front_border_a)

    # Layer 5: Rounded Play Prism Glyph centered around (59, 65)
    scale_play = 1.14 if small_16_tune else 1.0
    cx_p, cy_p = 59.0, 65.0

    def sp(px: float, py: float) -> Tuple[float, float]:
        return (cx_p + (px - cx_p) * scale_play, cy_p + (py - cy_p) * scale_play)

    # Shrink base triangle by corner_r then expand SDF by corner_r for exact rounded corners
    corner_r = 2.6 * scale_play
    d_play = sdf_triangle(x, y, sp(54.4, 58.2), sp(54.4, 71.8), sp(66.5, 65.0)) - corner_r
    play_mask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_play)
    t_pl = np.clip(((x - 52.0) * 18.0 + (y - 55.0) * 20.0) / (18.0**2 + 20.0**2), 0.0, 1.0)[..., None]
    play_rgb = hex_to_rgb01(play_start) * (1.0 - t_pl) + hex_to_rgb01(play_end) * t_pl
    canvas = composite_over(canvas, play_rgb, play_mask)

    # Layer 6: Lume Specular Glint Star (omitted at 16px for sharpness)
    if not small_16_tune:
        d_star = sdf_four_point_star(x, y, 90.0, 27.0, 5.2, 1.85)
        star_a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, d_star)) * 0.88
        canvas = composite_over(canvas, np.broadcast_to(fg, (res, res, 3)), star_a)

    return canvas


def downsample_premultiplied(canvas: np.ndarray, target_size: int) -> Image.Image:
    """Premultiplied-alpha Lanczos downsampling to eliminate transparent edge halos."""
    a = np.clip(canvas[..., 3], 0.0, 1.0)
    premul = np.empty_like(canvas, dtype=np.float32)
    premul[..., 0] = np.clip(canvas[..., 0] * a, 0.0, 1.0)
    premul[..., 1] = np.clip(canvas[..., 1] * a, 0.0, 1.0)
    premul[..., 2] = np.clip(canvas[..., 2] * a, 0.0, 1.0)
    premul[..., 3] = a

    channels = []
    for c in range(4):
        ch_img = Image.fromarray(premul[..., c], mode="F")
        resized = ch_img.resize((target_size, target_size), resample=Image.Resampling.LANCZOS)
        channels.append(np.asarray(resized, dtype=np.float32))

    out_a = np.clip(channels[3], 0.0, 1.0)
    out = np.zeros((target_size, target_size, 4), dtype=np.uint8)
    for c in range(3):
        straight = np.where(out_a > 1e-5, channels[c] / np.maximum(out_a, 1e-5), 0.0)
        out[..., c] = np.clip(np.round(straight * 255.0), 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(np.round(out_a * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(out, mode="RGBA")


def main() -> None:
    ICON_DIR.mkdir(parents=True, exist_ok=True)

    print("Rendering 1024x1024 supersampled BiliLume master canvas...")
    master = render_bililume_canvas(1024, small_16_tune=False)
    master_16 = render_bililume_canvas(512, small_16_tune=True)

    for sz in [16, 32, 48, 96, 128]:
        img = downsample_premultiplied(master_16 if sz == 16 else master, sz)
        out_path = ICON_DIR / f"{sz}.png"
        img.save(out_path, format="PNG", optimize=True)
        print(f"  wrote {out_path.relative_to(ROOT)} ({img.size[0]}x{img.size[1]}, {img.mode})")


if __name__ == "__main__":
    main()
