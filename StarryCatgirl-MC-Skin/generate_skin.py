#!/usr/bin/env python3
"""
Starry Catgirl Minecraft Skin Generator & True-3D Turnaround Renderer (v2 — No Tail, High-Craft Anime Polish)
Generates standard 64x64 Minecraft skins (Slim/Alex primary + Classic/Steve variant)
with sculpted 3D outer layers, silky angel-halo hair shading, luminous heterochromia eyes,
haute-couture starry navy & lace outfit, and clean zero-noise pixel artistry.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFont

RGBA = Tuple[int, int, int, int]
OUT_DIR = Path(__file__).resolve().parent


def hx(code: str, a: int = 255) -> RGBA:
    code = code.lstrip("#")
    return (int(code[0:2], 16), int(code[2:4], 16), int(code[4:6], 16), a)


# =============================================================================
# REFINED HUE-SHIFTED ANIME PALETTE (softer porcelain skin, richer navy, silkier hair)
# =============================================================================
P: Dict[str, RGBA] = {
    ".": (0, 0, 0, 0),  # Transparent (outer layers only)
    # --- Hair: Crown Periwinkle Blue (smooth silk gradation) ---
    "H0": hx("#E3EAFF"),  # Luminous angel-halo highlight
    "H1": hx("#BBC8FF"),  # Bright pastel periwinkle
    "H2": hx("#93A0F5"),  # Main dreamy periwinkle
    "H3": hx("#747FDE"),  # Soft indigo-blue shade
    "H4": hx("#565EBA"),  # Deep parting / strand shadow
    # --- Hair: Mid Lavender-Violet ---
    "L0": hx("#EFE6FF"),  # Silky lavender sheen
    "L1": hx("#D0BEFF"),  # Bright pastel lavender
    "L2": hx("#AF97F6"),  # Main lavender-violet
    "L3": hx("#8C72DB"),  # Shaded violet
    "L4": hx("#6A51BA"),  # Deep violet crease
    # --- Hair: Lower Wavy Tips Sakura-Lilac Pink ---
    "P0": hx("#FFF0FF"),  # Luminous pastel pink-white highlight
    "P1": hx("#F9D0FD"),  # Soft sakura-lilac
    "P2": hx("#E6A6F8"),  # Vivid dreamy lilac-pink
    "P3": hx("#C482E4"),  # Orchid shade
    # --- Hair: Inner Icy-Sky Shimmer (subtle under-hair glow) ---
    "C1": hx("#C8F0FF"),  # Icy pastel sky highlight
    "C2": hx("#99D2FA"),  # Soft sky-blue inner strand
    # --- Cat Ears Inner Soft Blush Pink ---
    "E1": hx("#FFE8F4"),  # Pale sakura-pink ear highlight
    "E2": hx("#F6BFD9"),  # Soft pink inner ear
    # --- Silky Fair Porcelain Skin (delicate, creamy, non-muddy!) ---
    "S0": hx("#FFF9F7"),  # Porcelain highlight (nose, collarbone, knees)
    "S1": hx("#FFF0EB"),  # Main creamy fair skin
    "S2": hx("#F9DCD6"),  # Delicate peach-rose shading
    "S3": hx("#EDC3BC"),  # Soft AO directly under bangs / bodice / skirt
    "SB": hx("#FDC4D5"),  # Sweet sakura cheek blush
    # --- Jewel Heterochromia Eyes ---
    # Viewer's LEFT (char's right): Velvety Rose-Magenta Pink
    "EP": hx("#BE2676"),  # Upper rich berry-magenta iris
    "Ep": hx("#FF88CE"),  # Lower glowing sakura-pink iris
    # Viewer's RIGHT (char's left): Sparkling Honey-Amber Gold
    "EY": hx("#D18418"),  # Upper warm honey-amber iris
    "Ey": hx("#FFEC75"),  # Lower luminous golden-lemon iris
    # Eye whites (soft cool upper shadow + pure bright lower sclera)
    "EW": hx("#FFFFFF"),  # Bright sclera
    "Ew": hx("#ECEFF9"),  # Soft shaded upper sclera
    # --- Outfit: Deep Starry Midnight Navy-Violet (high luxury contrast!) ---
    "N0": hx("#56529E"),  # Satin specular fold highlight
    "N1": hx("#3B3778"),  # Light midnight violet-navy
    "N2": hx("#262356"),  # Primary starry midnight navy
    "N3": hx("#1A173F"),  # Deep velvet pleat shadow
    "N4": hx("#12102C"),  # Deepest crisp edge accent
    # --- Outfit: Iridescent Prism (4-Point Stars, Sash, Holographic Platforms) ---
    "I0": hx("#FFFFFF"),  # Pure diamond star core
    "I1": hx("#B8EEFF"),  # Prism icy cyan
    "I2": hx("#C6BAFF"),  # Prism pastel periwinkle
    "I3": hx("#F7C2FF"),  # Prism sakura-lilac
    "I4": hx("#9184E3"),  # Prism mid-violet
    "I5": hx("#655AB5"),  # Prism deep metallic rim
    # --- Outfit: Crisp Snow-Lace White (Ruffles, Petticoat, Slouch Leg Warmers) ---
    "W0": hx("#FFFFFF"),  # Sunlit snow white
    "W1": hx("#F4F6FF"),  # Soft pearl white
    "W2": hx("#E0E5FA"),  # Cool lavender-white fold
    "W3": hx("#C0C8EB"),  # Soft ruffle / slouch shadow
    "W4": hx("#9EA7D1"),  # Deep pleat shadow
    # --- Champagne-Gold Trim & Delicate Chains ---
    "G0": hx("#FFF8E0"),  # Gold sparkle highlight
    "G1": hx("#EFDCA8"),  # Soft champagne gold
    "G2": hx("#C5AF8E"),  # Shaded metallic trim
    # --- Dusty Violet Ribbon Bows ---
    "B1": hx("#7A70C4"),  # Bow silk highlight
    "B2": hx("#534996"),  # Bow mid
    "B3": hx("#332B6B"),  # Bow deep fold
}


def parse_grid(rows: List[str], w: int, h: int) -> List[List[str]]:
    assert len(rows) == h, f"Expected {h} rows, got {len(rows)}"
    parsed: List[List[str]] = []
    for idx, row in enumerate(rows):
        tokens = row.split()
        assert len(tokens) == w, f"Row {idx} expected {w} tokens, got {len(tokens)}: {row}"
        for tok in tokens:
            assert tok in P, f"Unknown palette token '{tok}' at row {idx}"
        parsed.append(tokens)
    return parsed


def blit_face(img: Image.Image, x0: int, y0: int, grid: List[List[str]], opaque_required: bool = False) -> None:
    px = img.load()
    h = len(grid)
    w = len(grid[0])
    for dy in range(h):
        for dx in range(w):
            tok = grid[dy][dx]
            color = P[tok]
            if opaque_required:
                assert color[3] == 255, f"Base layer pixel at ({x0+dx},{y0+dy}) must be opaque, got '{tok}'"
            px[x0 + dx, y0 + dy] = color


def mirror_h(grid: List[List[str]]) -> List[List[str]]:
    return [list(reversed(row)) for row in grid]


def expand_3_to_4(grid: List[List[str]]) -> List[List[str]]:
    out = []
    for row in grid:
        assert len(row) == 3
        out.append([row[0], row[1], row[1], row[2]])
    return out


# =============================================================================
# 1. HEAD (BASE 8x8x8 + HAT 3D OUTER 8x8x8)
# =============================================================================
def paint_head(img: Image.Image) -> None:
    # --- HEAD BASE (0, 0) ---
    # Top (8, 0) 8x8: Silky curved angel-halo crown shading (clean concentric flow!)
    head_top = parse_grid([
        "H3 H2 H2 H3 H3 H2 H2 H3",
        "H2 H1 H1 H2 H2 H1 H1 H2",
        "H1 H0 H0 H1 H1 H0 H0 H1",
        "H2 H1 H2 H3 H3 H2 H1 H2",
        "H2 H1 H1 H2 H2 H1 H1 H2",
        "H2 H2 H1 H1 H1 H1 H2 H2",
        "H3 H2 H2 H1 H1 H2 H2 H3",
        "H3 H3 H2 H2 H2 H2 H3 H3",
    ], 8, 8)

    # Bottom (16, 0) 8x8: Soft porcelain chin underside + lavender nape
    head_bottom = parse_grid([
        "L2 S2 S1 S1 S1 S1 S2 L2",
        "L2 S1 S1 S0 S0 S1 S1 L2",
        "L2 S1 S1 S1 S1 S1 S1 L2",
        "L3 S2 S2 S2 S2 S2 S2 L3",
        "L3 L2 S2 S2 S2 S2 L2 L3",
        "L3 L3 L2 L2 L2 L2 L3 L3",
        "L3 L2 L2 L1 L1 L2 L2 L3",
        "L4 L3 L2 L2 L2 L2 L3 L4",
    ], 8, 8)

    # Front (8, 8) 8x8:
    # - Creamy fair anime face with ultra-clean shading & jewel heterochromia eyes!
    # - Viewer's LEFT (x=1..2) = Rose-Magenta Pink; Viewer's RIGHT (x=5..6) = Honey-Amber Gold!
    # - Soft forehead shadow under 3D bangs (y=2..3) + sweet rosy cheek blush (y=6)!
    head_front = parse_grid([
        "H3 H2 H1 H2 H2 H1 H2 H3",
        "H2 H1 H0 H1 H1 H0 H1 H2",
        "H3 H2 H2 S2 S2 H2 H2 H3",
        "L2 S2 S2 S1 S1 S2 S2 L2",
        "L2 Ew EP S0 S0 EY Ew L2",
        "L2 EW Ep S1 S1 Ey EW L2",
        "L2 SB S1 S1 S1 S1 SB L2",
        "L2 S2 S1 S0 S0 S1 S2 L2",
    ], 8, 8)

    # Right (0, 8) 8x8 (char's RIGHT; x=0=Back, x=7=Front):
    # Silky vertical hair locks + continuous curved angel-halo highlight across y=1..2!
    head_right = parse_grid([
        "H3 H2 H2 H2 H2 H2 H2 H3",
        "H2 H1 H0 H0 H1 H0 H1 H2",
        "H2 H1 H1 H2 H1 H1 H2 H3",
        "H3 H2 H2 L2 L2 L2 S2 L2",
        "L3 L2 L1 L2 L2 S1 S1 L2",
        "L2 L1 L2 C2 L2 S2 S1 L2",
        "L2 L1 L2 C1 L1 L2 L2 L2",
        "L3 L2 L1 L2 L2 L2 L2 L2",
    ], 8, 8)

    # Left (16, 8) 8x8 (char's LEFT; x=0=Front, x=7=Back)
    head_left = mirror_h(head_right)

    # Back (24, 8) 8x8 (x=0=Left, x=7=Right):
    # Silky smooth vertical hair sheen + continuous angel-halo band at y=1..2 -> flowing lavender!
    head_back = parse_grid([
        "H3 H2 H2 H2 H2 H2 H2 H3",
        "H2 H1 H0 H0 H0 H0 H1 H2",
        "H2 H1 H1 H1 H1 H1 H1 H2",
        "H3 H2 H1 H2 H2 H1 H2 H3",
        "L2 L1 L1 L2 L2 L1 L1 L2",
        "L2 L1 L2 L1 L1 L2 L1 L2",
        "L2 L1 C2 L1 L1 C2 L1 L2",
        "L2 L1 L1 L2 L2 L1 L1 L2",
    ], 8, 8)

    blit_face(img, 8, 0, head_top, True)
    blit_face(img, 16, 0, head_bottom, True)
    blit_face(img, 0, 8, head_right, True)
    blit_face(img, 8, 8, head_front, True)
    blit_face(img, 16, 8, head_left, True)
    blit_face(img, 24, 8, head_back, True)

    # --- HEAD OUTER / HAT (32, 0) — CLEAN 3D SCULPTING (+0.5px ALL AROUND!) ---
    # 1. Top (40, 0) 8x8:
    #    - Clean protruding pointed 3D CAT EAR ridges at x=1 & x=6 (y=3..7), open center crown!
    hat_top = parse_grid([
        ".  .  .  .  .  .  .  . ",
        ".  .  .  .  .  .  .  . ",
        ".  H3 .  .  .  .  H3 . ",
        ".  H2 .  .  .  .  H2 . ",
        ".  H1 .  .  .  .  H1 . ",
        ".  H0 .  .  .  .  H0 . ",
        ".  H1 .  .  .  .  H1 . ",
        ".  H1 .  .  .  .  H1 . ",
    ], 8, 8)

    # 2. Front (40, 8) 8x8:
    #    - Adorable symmetrical POINTED 3D CAT EARS (y=0..1) with soft pastel pink inner ears (E1)!
    #    - Soft, UNOBSTRUCTED wispy M-shaped anime bangs (y=2, delicate center wisp at x=3..4 y=3)
    #      leaving BOTH heterochromia eyes wide open and sparkling!
    #    - Luminous 4-point star hairpin tucked gracefully on viewer's RIGHT temple (x=6..7, y=2..3)!
    #    - Silky periwinkle -> lavender -> pastel sakura-pink cheek framing locks (x=0 & x=7, y=3..7)!
    hat_front = parse_grid([
        ".  H1 .  .  .  .  H1 . ",
        "H1 E1 H2 .  .  H2 E1 H1",
        "H2 H1 H0 H1 H0 H1 I1 I0",
        "L1 .  .  H1 .  .  .  I2",
        "L2 .  .  .  .  .  .  L2",
        "L1 .  .  .  .  .  .  L1",
        "P2 .  .  .  .  .  .  P2",
        "P1 .  .  .  .  .  .  P1",
    ], 8, 8)

    # 3. Right (32, 8) 8x8 (char's RIGHT; x=0=Back, x=7=Front):
    #    - Sculpted cat ear profile (y=1) + cute rounded swirled 3D Side Hair Bun (x=1..3, y=2..4)!
    #    - Graceful silky cheek & back framing locks!
    hat_right = parse_grid([
        ".  .  .  .  .  .  .  . ",
        ".  .  H3 H2 H1 H0 H1 H1",
        "H3 H1 H0 H1 .  .  H1 H2",
        "H2 H0 H1 H2 .  .  .  L1",
        "L3 H2 H1 H3 .  .  .  L2",
        "L2 L1 .  .  .  .  .  L1",
        "L1 L2 .  .  .  .  .  P2",
        "L2 .  .  .  .  .  .  P1",
    ], 8, 8)

    # 4. Left (48, 8) 8x8 (char's LEFT; x=0=Front, x=7=Back):
    #    - Sculpted cat ear profile (y=1)
    #    - CRYSTAL-CLEAR 4-POINT IRIDESCENT STAR HAIR ORNAMENT (x=0..2, y=1..3: I0 center, I1/I2/I3 points)!
    #    - Cute rounded swirled 3D Side Hair Bun behind star (x=4..6, y=2..4)!
    hat_left = parse_grid([
        ".  .  .  .  .  .  .  . ",
        "H1 I1 H1 H2 H3 .  .  . ",
        "I0 I0 I1 .  H1 H0 H1 H3",
        "I2 I3 .  .  H2 H1 H0 H2",
        "L2 .  .  .  H3 H1 H2 L3",
        "L1 .  .  .  .  .  L1 L2",
        "P2 .  .  .  .  .  L2 L1",
        "P1 .  .  .  .  .  .  L2",
    ], 8, 8)

    # 5. Back (56, 8) 8x8 (x=0=Left, x=7=Right):
    #    - Symmetrical pointed triangular backs of raised 3D Cat Ears (y=0..1)
    #    - Soft swirled side bun silhouettes (x=0 & x=7, y=2..4)
    #    - Ultra-silky continuous vertical 3D hair locks with gentle scalloped bottom tips!
    hat_back = parse_grid([
        ".  H2 .  .  .  .  H2 . ",
        "H2 H1 H2 .  .  H2 H1 H2",
        "H1 H0 H0 H1 H1 H0 H0 H1",
        "H2 H1 H1 H2 H2 H1 H1 H2",
        "L2 L1 L0 L1 L1 L0 L1 L2",
        "L1 L2 L1 L0 L0 L1 L2 L1",
        "L2 L1 L2 L1 L1 L2 L1 L2",
        "L1 .  L1 L2 L2 L1 .  L1",
    ], 8, 8)

    # 6. Bottom (48, 0) 8x8: clean open chin, subtle side/back lock tips
    hat_bottom = parse_grid([
        ".  .  .  .  .  .  .  . ",
        ".  .  .  .  .  .  .  . ",
        ".  .  .  .  .  .  .  . ",
        ".  .  .  .  .  .  .  . ",
        ".  .  .  .  .  .  .  . ",
        "P2 .  .  .  .  .  .  P2",
        "P1 .  .  .  .  .  .  P1",
        "L1 L2 .  L1 L1 .  L2 L1",
    ], 8, 8)

    blit_face(img, 40, 0, hat_top, False)
    blit_face(img, 48, 0, hat_bottom, False)
    blit_face(img, 32, 8, hat_right, False)
    blit_face(img, 40, 8, hat_front, False)
    blit_face(img, 48, 8, hat_left, False)
    blit_face(img, 56, 8, hat_back, False)


# =============================================================================
# 2. BODY / TORSO (BASE 8x12x4 + JACKET 3D OUTER 8x12x4 — CLEAN HAUTE-COUTURE, NO TAIL!)
# =============================================================================
def paint_body(img: Image.Image) -> None:
    # --- BODY BASE (16, 16) ---
    body_top = parse_grid([
        "S2 S1 L2 L1 L1 L2 S1 S2",
        "S1 S1 N2 N1 N1 N2 S1 S1",
        "S1 S0 N2 N3 N3 N2 S0 S1",
        "S2 S1 S1 N2 N2 S1 S1 S2",
    ], 8, 4)

    body_bottom = parse_grid([
        "W2 W1 N2 N3 N3 N2 W1 W2",
        "N2 N3 N3 N4 N4 N3 N3 N2",
        "N2 N3 N3 N4 N4 N3 N3 N2",
        "W2 N2 N2 N3 N3 N2 N2 W2",
    ], 8, 4)

    # Front (20, 20) 8x12 — Ultra-clean, elegant silhouette & smooth fabric pleats!
    body_front = parse_grid([
        "S2 S1 N2 N1 N1 N2 S1 S2",
        "S1 S0 N1 S0 S0 N1 S0 S1",
        "S2 N2 N1 W0 W0 N1 N2 S2",
        "S2 N2 I4 I2 I2 I4 N2 S2",
        "S2 N3 I3 I1 I1 I3 N3 S2",
        "S2 S2 S2 S1 S1 S2 S2 S2",
        "S2 S1 S0 S0 S0 S0 S1 S2",
        "N3 N2 N1 N2 N2 N1 N2 N3",
        "N2 N1 N2 N2 N1 N2 W1 W0",
        "N2 N1 N3 N2 N1 W1 W0 W1",
        "N3 N2 N1 G1 W1 W0 W1 W0",
        "W1 N2 G1 W0 W1 W0 W1 W2",
    ], 8, 12)

    body_right = parse_grid([
        "S2 S1 S1 S2",
        "S1 S0 S1 S1",
        "N3 N2 N2 S2",
        "N3 I4 I4 S2",
        "N3 I3 N3 S2",
        "S2 S2 S2 S2",
        "S2 S1 S0 S2",
        "N3 N2 N2 N3",
        "N3 N2 N1 N2",
        "N3 N2 N1 N2",
        "N3 N2 N2 N3",
        "W2 W1 N2 W1",
    ], 4, 12)

    body_left = parse_grid([
        "S2 S1 S1 S2",
        "S1 S1 S0 S1",
        "S2 N2 N2 N3",
        "S2 I4 I4 N3",
        "S2 N3 I3 N3",
        "S2 S2 S2 S2",
        "S2 S0 S1 S2",
        "N3 N2 N2 N3",
        "W0 W1 N2 N3",
        "W1 W0 N2 N3",
        "W0 W1 N2 N3",
        "W2 W1 W2 W2",
    ], 4, 12)

    # Back (32, 20) 8x12 — Clean symmetrical dark-navy back bodice + snow-white pleated petticoat!
    body_back = parse_grid([
        "S2 S1 N2 N1 N1 N2 S1 S2",
        "S1 S1 N2 N1 N1 N2 S1 S1",
        "N3 N2 N1 N2 N2 N1 N2 N3",
        "N3 N2 I4 I2 I2 I4 N2 N3",
        "N3 S2 N3 I3 I3 N3 S2 N3",
        "S2 S1 N3 N2 N2 N3 S1 S2",
        "S2 S1 N2 N1 N1 N2 S1 S2",
        "N3 N2 N1 N2 N2 N1 N2 N3",
        "N2 N1 N2 N1 N1 N2 N1 N2",
        "N2 N2 N1 N2 N2 N1 N2 N2",
        "W2 N2 N1 W1 W1 N1 N2 W2",
        "W1 W0 W1 W0 W0 W1 W0 W1",
    ], 8, 12)

    blit_face(img, 20, 16, body_top, True)
    blit_face(img, 28, 16, body_bottom, True)
    blit_face(img, 16, 20, body_right, True)
    blit_face(img, 20, 20, body_front, True)
    blit_face(img, 28, 20, body_left, True)
    blit_face(img, 32, 20, body_back, True)

    # --- BODY OUTER / JACKET (16, 32) — CLEAN 3D HAUTE-COUTURE LAYERING (+0.28px) ---
    jacket_top = parse_grid([
        ".  L2 L1 L2 L2 L1 L2 . ",
        ".  .  N1 W0 W0 N1 .  . ",
        ".  .  .  .  .  .  .  . ",
        ".  .  .  .  .  .  .  . ",
    ], 8, 4)

    jacket_bottom = parse_grid([". . . . . . . ."] * 4, 8, 4)

    # Front (20, 36) 8x12 — Crisp, uncluttered luxury detailing!
    # - y=0..1: Raised dark halter collar + white top trim + pure white-cyan diamond gem
    # - y=2: 3D snow-white lace sweetheart neckline
    # - y=3..4: Smooth iridescent waist sash + centered glowing 4-point star emblem
    # - y=5..6: CLEAN RECESSED EXPOSED MIDRIFF framed by slender navy waist curves
    # - y=7: Crisp midnight-navy waistband with center star clasp & dainty gold trim
    # - y=8..11: Velvety dark-navy asymmetric overskirt with clean diagonal gold hem (left)
    #            + ONE sparkling crisp 4-point star ornament floating over white petticoat (right)!
    jacket_front = parse_grid([
        ".  .  N2 N1 N1 N2 .  . ",
        ".  .  N1 I0 I1 N1 .  . ",
        ".  W0 W1 N1 N1 W1 W0 . ",
        ".  N2 I2 I0 I0 I2 N2 . ",
        "N2 I4 I1 I2 I2 I1 I4 N2",
        "N2 .  .  .  .  .  .  N2",
        ".  .  .  .  .  .  .  . ",
        "N2 N1 G1 I0 I0 G1 N1 N2",
        "N1 N2 N2 N1 N1 N2 I1 . ",
        "N2 N1 N2 G1 .  I2 I0 I2",
        "N1 N2 N1 G0 .  .  I3 . ",
        ".  N1 G1 .  .  .  .  . ",
    ], 8, 12)

    # Right side (16, 36) 4x12 (x=0=Back, x=3=Front)
    jacket_right = parse_grid([
        "L1 .  .  . ",
        "L2 .  .  . ",
        "P2 .  .  . ",
        "P1 .  .  . ",
        "P0 .  I4 N2",
        ".  .  .  N2",
        ".  .  .  . ",
        "N2 N1 N2 N2",
        "N1 N2 N2 N1",
        "N2 N1 N2 N2",
        "G1 N2 N1 N1",
        "N2 .  .  . ",
    ], 4, 12)

    # Left side (28, 36) 4x12 (x=0=Front, x=3=Back)
    jacket_left = parse_grid([
        ".  .  .  L1",
        ".  .  .  L2",
        ".  .  .  P2",
        ".  .  .  P1",
        "N2 I4 .  P0",
        "N2 .  .  . ",
        ".  .  .  . ",
        "N2 N2 N1 N2",
        ".  N2 N2 N1",
        "I2 .  N1 N2",
        ".  .  N2 G1",
        ".  .  .  N2",
    ], 4, 12)

    # Back (32, 36) 8x12 (x=0=Left, x=7=Right) — TAIL COMPLETELY REMOVED!
    # - y=0..5: SILKY FLOWING 3D WAVY LONG HAIR (lavender -> icy inner sheen -> sakura-pink wavy tips!)
    # - y=6..10: SYMMETRICAL LARGE IRIDESCENT DOUBLE 4-POINT STAR BOW & DARK NAVY SWALLOWTAIL COAT SPLIT!
    # - y=10..11: Open inverted-V swallowtail hem revealing the crisp snow-white ruffled petticoat beneath!
    jacket_back = parse_grid([
        "L2 L1 L0 L1 L1 L0 L1 L2",
        "L1 L2 L1 C1 C1 L1 L2 L1",
        "L2 P2 L1 C2 C2 L1 P2 L2",
        "P2 P1 L2 P2 P2 L2 P1 P2",
        "P1 P0 P2 P1 P1 P2 P0 P1",
        "P1 P2 .  .  .  .  P2 P1",
        ".  .  .  I1 I1 .  .  . ",
        "N2 .  I2 I0 I0 I2 .  N2",
        "N1 N2 I3 I1 I1 I3 N2 N1",
        "N2 N1 G1 I0 I0 G1 N1 N2",
        "N1 N2 G0 .  .  G0 N2 N1",
        "N2 G1 .  .  .  .  G1 N2",
    ], 8, 12)

    blit_face(img, 20, 32, jacket_top, False)
    blit_face(img, 28, 32, jacket_bottom, False)
    blit_face(img, 16, 36, jacket_right, False)
    blit_face(img, 20, 36, jacket_front, False)
    blit_face(img, 28, 36, jacket_left, False)
    blit_face(img, 32, 36, jacket_back, False)


# =============================================================================
# 3. ARMS (SLIM 3x12x4 OR CLASSIC 4x12x4 + SLEEK 3D DETACHED BELL SLEEVES)
# =============================================================================
def paint_arms(img: Image.Image, slim: bool = True) -> None:
    ra_top = parse_grid([
        "S2 S1 S2",
        "S1 S0 S1",
        "S1 S0 S1",
        "S2 S1 S2",
    ], 3, 4)

    ra_bottom = parse_grid([
        "S2 S1 S2",
        "S1 S1 S1",
        "S1 S1 S1",
        "S2 S2 S2",
    ], 3, 4)

    ra_front = parse_grid([
        "S2 S0 S1",
        "S2 S1 S1",
        "S3 S2 S3",
        "N2 N1 N2",
        "N2 N1 N2",
        "N3 N2 N2",
        "N2 N1 N2",
        "N2 N1 N2",
        "W2 W1 W2",
        "S3 S2 S3",
        "S2 S0 S1",
        "S2 S1 S2",
    ], 3, 12)

    ra_back = parse_grid([
        "S1 S0 S2",
        "S1 S1 S2",
        "S3 S2 S3",
        "N2 N1 N2",
        "N2 N1 N2",
        "N2 N2 N3",
        "N2 N1 N2",
        "N2 N1 N2",
        "W2 W1 W2",
        "S3 S2 S3",
        "S1 S0 S2",
        "S2 S1 S2",
    ], 3, 12)

    ra_outer = parse_grid([
        "S2 S1 S0 S2",
        "S2 S1 S1 S2",
        "S3 S2 S2 S3",
        "N3 N2 N1 N2",
        "N2 B2 B1 N2",
        "N2 B3 B2 N2",
        "N3 N2 N1 N2",
        "N2 N1 N1 N2",
        "W2 W1 W0 W2",
        "S3 S2 S2 S3",
        "S2 S1 S0 S2",
        "S2 S1 S1 S2",
    ], 4, 12)

    ra_inner = parse_grid([
        "S2 S1 S1 S2",
        "S2 S2 S2 S2",
        "S3 S3 S3 S3",
        "N2 N3 N3 N2",
        "N2 N3 N3 N2",
        "N2 N3 N3 N2",
        "N2 N2 N2 N2",
        "N2 N3 N3 N2",
        "W2 W3 W3 W2",
        "S3 S3 S3 S3",
        "S2 S1 S1 S2",
        "S2 S2 S2 S2",
    ], 4, 12)

    # --- 3D DETACHED BELL SLEEVE (sleek satin navy + crisp white ruffles + bow + glowing star!) ---
    ras_top = parse_grid([". . ."] * 4, 3, 4)
    ras_bottom = parse_grid([". . ."] * 4, 3, 4)

    ras_front = parse_grid([
        ".  .  . ",
        ".  .  . ",
        "W1 W0 W1",
        "N2 N1 N2",
        "N2 N1 N2",
        "N1 N2 N2",
        "N2 I0 N1",
        "G1 N2 N1",
        "W0 W0 W1",
        "W1 .  W1",
        ".  .  . ",
        ".  .  . ",
    ], 3, 12)

    ras_back = parse_grid([
        ".  .  . ",
        ".  .  . ",
        "W1 W0 W1",
        "N2 N1 N2",
        "N2 N1 N2",
        "N2 N2 N1",
        "N1 N2 N2",
        "N1 N2 G1",
        "W1 W0 W0",
        "W1 .  W1",
        ".  .  . ",
        ".  .  . ",
    ], 3, 12)

    ras_outer = parse_grid([
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 W0 W0 W1",
        "N2 N1 N1 N2",
        "N2 B1 B2 N1",
        "N2 B3 B1 N2",
        "N2 I2 I0 I2",
        "G1 N2 I1 G1",
        "W1 W0 W0 W0",
        "W1 W2 .  W1",
        ".  .  .  . ",
        ".  .  .  . ",
    ], 4, 12)

    ras_inner = parse_grid([
        ".  .  .  . ",
        ".  .  .  . ",
        "W2 W1 W1 W2",
        "N2 N2 N2 N2",
        "N1 N2 N2 N1",
        "N2 N2 N2 N2",
        "N2 N1 N1 N2",
        "N1 N2 N2 N1",
        "W1 W0 W1 W1",
        "W2 .  W2 W2",
        ".  .  .  . ",
        ".  .  .  . ",
    ], 4, 12)

    la_top = mirror_h(ra_top)
    la_bottom = mirror_h(ra_bottom)
    la_front = mirror_h(ra_front)
    la_back = mirror_h(ra_back)
    la_inner = mirror_h(ra_inner)
    la_outer = mirror_h(ra_outer)

    las_top = mirror_h(ras_top)
    las_bottom = mirror_h(ras_bottom)
    las_front = mirror_h(ras_front)
    las_back = mirror_h(ras_back)
    las_inner = mirror_h(ras_inner)
    las_outer = mirror_h(ras_outer)

    if not slim:
        ra_top, ra_bottom = expand_3_to_4(ra_top), expand_3_to_4(ra_bottom)
        ra_front, ra_back = expand_3_to_4(ra_front), expand_3_to_4(ra_back)
        ras_top, ras_bottom = expand_3_to_4(ras_top), expand_3_to_4(ras_bottom)
        ras_front, ras_back = expand_3_to_4(ras_front), expand_3_to_4(ras_back)

        la_top, la_bottom = expand_3_to_4(la_top), expand_3_to_4(la_bottom)
        la_front, la_back = expand_3_to_4(la_front), expand_3_to_4(la_back)
        las_top, las_bottom = expand_3_to_4(las_top), expand_3_to_4(las_bottom)
        las_front, las_back = expand_3_to_4(las_front), expand_3_to_4(las_back)

    w = 3 if slim else 4

    blit_face(img, 44, 16, ra_top, True)
    blit_face(img, 44 + w, 16, ra_bottom, True)
    blit_face(img, 40, 20, ra_outer, True)
    blit_face(img, 44, 20, ra_front, True)
    blit_face(img, 44 + w, 20, ra_inner, True)
    blit_face(img, 44 + w + 4, 20, ra_back, True)

    blit_face(img, 44, 32, ras_top, False)
    blit_face(img, 44 + w, 32, ras_bottom, False)
    blit_face(img, 40, 36, ras_outer, False)
    blit_face(img, 44, 36, ras_front, False)
    blit_face(img, 44 + w, 36, ras_inner, False)
    blit_face(img, 44 + w + 4, 36, ras_back, False)

    blit_face(img, 36, 48, la_top, True)
    blit_face(img, 36 + w, 48, la_bottom, True)
    blit_face(img, 32, 52, la_inner, True)
    blit_face(img, 36, 52, la_front, True)
    blit_face(img, 36 + w, 52, la_outer, True)
    blit_face(img, 36 + w + 4, 52, la_back, True)

    blit_face(img, 52, 48, las_top, False)
    blit_face(img, 52 + w, 48, las_bottom, False)
    blit_face(img, 48, 52, las_inner, False)
    blit_face(img, 52, 52, las_front, False)
    blit_face(img, 52 + w, 52, las_outer, False)
    blit_face(img, 52 + w + 4, 52, las_back, False)


# =============================================================================
# 4. LEGS (RIGHT & LEFT 4x12x4 — NO TAIL, CLEAN SKIRT HEM, GARTER, SLOUCH SOCKS, PLATFORMS)
# =============================================================================
def paint_legs(img: Image.Image) -> None:
    leg_top = parse_grid([
        "N3 N2 N2 N3",
        "N2 N3 N3 N2",
        "N2 N3 N3 N2",
        "N3 N2 N2 N3",
    ], 4, 4)

    leg_bottom = parse_grid([
        "I5 I4 I4 I5",
        "I4 I2 I2 I4",
        "I4 I3 I3 I4",
        "I5 I4 I4 I5",
    ], 4, 4)

    # --- RIGHT LEG BASE (0, 16) — viewer's LEFT (HAS THIGH GARTER!) ---
    rl_front = parse_grid([
        "W2 W1 W0 W1",
        "S3 S2 S2 S3",
        "S2 S0 S1 S2",
        "N2 N1 I1 N2",
        "S2 S1 S0 S2",
        "S2 S0 S0 S2",
        "N2 N1 N1 N2",
        "W1 W0 W0 W2",
        "W2 W1 W0 W2",
        "W2 W1 W2 W3",
        "N2 N1 W0 N2",
        "I4 I2 I1 I3",
    ], 4, 12)

    rl_outer = parse_grid([
        "W2 W1 W1 W2",
        "S3 S2 S2 S3",
        "S2 S1 S0 S2",
        "N2 N1 N1 N2",
        "S2 S1 S1 S2",
        "S2 S1 S0 S2",
        "N2 N1 N1 N2",
        "W2 W1 W0 W1",
        "W3 W2 W1 W2",
        "W2 B2 B1 W2",
        "N2 N1 N1 N2",
        "I3 I1 I2 I4",
    ], 4, 12)

    rl_inner = parse_grid([
        "W1 W1 W1 W2",
        "S3 S2 S2 S3",
        "S2 S1 S1 S2",
        "N2 N2 N2 N2",
        "S2 S1 S1 S2",
        "S2 S1 S1 S2",
        "N2 N2 N2 N2",
        "W2 W1 W1 W2",
        "W2 W2 W2 W3",
        "W3 W2 W2 W3",
        "N2 N2 N2 N3",
        "I3 I2 I2 I4",
    ], 4, 12)

    rl_back = parse_grid([
        "W1 W0 W1 W2",
        "S3 S2 S2 S3",
        "S2 S1 S1 S2",
        "N2 N2 N1 N2",
        "S2 S1 S1 S2",
        "S2 S1 S1 S2",
        "N2 N2 N1 N2",
        "W2 W1 W0 W2",
        "W3 W2 W1 W2",
        "W3 W2 W1 W2",
        "N3 N2 N1 N2",
        "I4 I2 I1 I3",
    ], 4, 12)

    # --- RIGHT LEG OUTER / 3D PANTS (0, 32) — NO TAIL! ---
    rlp_top = parse_grid([". . . ."] * 4, 4, 4)
    rlp_bottom = parse_grid([
        "I5 I2 I2 I5",
        "I4 I1 I3 I4",
        "I4 I2 I2 I4",
        "I5 I4 I4 I5",
    ], 4, 4)

    rlp_front = parse_grid([
        "N2 N1 G1 W0",
        "N1 G0 W1 W0",
        ".  .  .  . ",
        "N1 N2 I0 N1",
        ".  .  I1 . ",
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 W0 W0 W1",
        "W2 W0 W1 W2",
        "B2 W2 W1 W1",
        "N1 N1 I0 N1",
        "I4 I2 I1 I3",
    ], 4, 12)

    rlp_outer = parse_grid([
        "N2 N1 N1 N2",
        "N1 G1 N2 N1",
        "N2 I1 .  . ",
        "G1 I0 .  N1",
        "I2 .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 W0 I1 W1",
        "W2 I0 I2 W2",
        "W1 B1 B3 W0",
        "N1 N2 N1 N1",
        "I3 I2 I1 I4",
    ], 4, 12)

    rlp_inner = parse_grid([
        "W0 W1 W1 W0",
        "W0 W2 .  W1",
        ".  .  .  . ",
        "N1 N2 N2 N1",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 W0 W1 W1",
        "W2 W1 W2 W2",
        "W2 W1 W1 W2",
        "N1 N2 N2 N1",
        "I3 I2 I2 I4",
    ], 4, 12)

    # Right Leg Back — CLEAN SYMMETRICAL SKIRT HEM + THIGH GARTER (NO TAIL!)
    rlp_back = parse_grid([
        "W1 W0 N1 N2",
        ".  W0 W1 G1",
        ".  .  .  I1",
        "N1 N2 N2 N1",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 W0 W0 W1",
        "W2 W1 W0 W2",
        "W2 W2 W1 B2",
        "N1 N2 N1 N1",
        "I4 I2 I1 I3",
    ], 4, 12)

    # --- LEFT LEG BASE (16, 48) — viewer's RIGHT ---
    ll_front = parse_grid([
        "W1 W0 W1 W2",
        "S3 S2 S2 S3",
        "S2 S1 S0 S2",
        "S2 S0 S1 S2",
        "S2 S1 S0 S2",
        "S2 S0 S0 S2",
        "N2 N1 N1 N2",
        "W2 W0 W0 W1",
        "W2 W0 W1 W2",
        "W3 W2 W1 W2",
        "N2 W0 N1 N2",
        "I3 I1 I2 I4",
    ], 4, 12)

    ll_inner = parse_grid([
        "W2 W1 W1 W1",
        "S3 S2 S2 S3",
        "S2 S1 S1 S2",
        "S2 S1 S1 S2",
        "S2 S1 S1 S2",
        "S2 S1 S1 S2",
        "N2 N2 N2 N2",
        "W2 W1 W1 W2",
        "W3 W2 W2 W2",
        "W3 W2 W2 W3",
        "N3 N2 N2 N2",
        "I4 I2 I2 I3",
    ], 4, 12)

    ll_outer = parse_grid([
        "W2 W1 W1 W2",
        "S3 S2 S2 S3",
        "S2 S0 S1 S2",
        "S2 S0 S1 S2",
        "S2 S1 S1 S2",
        "S2 S0 S1 S2",
        "N2 N1 N1 N2",
        "W1 W0 W1 W2",
        "W2 W1 W2 W3",
        "W2 B1 B2 W2",
        "N2 N1 N1 N2",
        "I4 I2 I1 I3",
    ], 4, 12)

    ll_back = parse_grid([
        "W2 W1 W0 W1",
        "S3 S2 S2 S3",
        "S2 S1 S1 S2",
        "S2 S1 S1 S2",
        "S2 S1 S1 S2",
        "S2 S1 S1 S2",
        "N2 N1 N2 N2",
        "W2 W0 W1 W2",
        "W2 W1 W2 W3",
        "W2 W1 W2 W3",
        "N2 N1 N2 N3",
        "I3 I1 I2 I4",
    ], 4, 12)

    # --- LEFT LEG OUTER / 3D PANTS (0, 48) ---
    llp_top = parse_grid([". . . ."] * 4, 4, 4)
    llp_bottom = mirror_h(rlp_bottom)

    llp_front = parse_grid([
        "W0 W1 W0 N1",
        "W1 W0 W1 G1",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 W0 W0 W1",
        "W2 W1 W0 W2",
        "W1 W1 W2 B2",
        "N1 I0 N1 N1",
        "I3 I1 I2 I4",
    ], 4, 12)

    llp_inner = parse_grid([
        "W0 W1 W1 W0",
        "W1 .  W2 W0",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 W1 W0 W1",
        "W2 W2 W1 W2",
        "W2 W1 W1 W2",
        "N1 N2 N2 N1",
        "I4 I2 I2 I3",
    ], 4, 12)

    llp_outer = parse_grid([
        "N2 N1 N1 N2",
        "N1 N2 G1 N1",
        ".  .  I1 N2",
        ".  .  I0 G1",
        ".  .  .  I2",
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 I1 W0 W1",
        "W2 I2 I0 W2",
        "W0 B3 B1 W1",
        "N1 N1 N2 N1",
        "I4 I1 I2 I3",
    ], 4, 12)

    # Left Leg Back — Symmetrical skirt hem & swallowtail ribbon mirror of Right Leg Back!
    llp_back = parse_grid([
        "N2 N1 W0 W1",
        "G1 W1 W0 . ",
        "I1 .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        ".  .  .  . ",
        "W1 W0 W0 W1",
        "W2 W0 W1 W2",
        "B2 W1 W2 W2",
        "N1 N1 N2 N1",
        "I3 I1 I2 I4",
    ], 4, 12)

    blit_face(img, 4, 16, leg_top, True)
    blit_face(img, 8, 16, leg_bottom, True)
    blit_face(img, 0, 20, rl_outer, True)
    blit_face(img, 4, 20, rl_front, True)
    blit_face(img, 8, 20, rl_inner, True)
    blit_face(img, 12, 20, rl_back, True)

    blit_face(img, 4, 32, rlp_top, False)
    blit_face(img, 8, 32, rlp_bottom, False)
    blit_face(img, 0, 36, rlp_outer, False)
    blit_face(img, 4, 36, rlp_front, False)
    blit_face(img, 8, 36, rlp_inner, False)
    blit_face(img, 12, 36, rlp_back, False)

    blit_face(img, 20, 48, leg_top, True)
    blit_face(img, 24, 48, leg_bottom, True)
    blit_face(img, 16, 52, ll_inner, True)
    blit_face(img, 20, 52, ll_front, True)
    blit_face(img, 24, 52, ll_outer, True)
    blit_face(img, 28, 52, ll_back, True)

    blit_face(img, 4, 48, llp_top, False)
    blit_face(img, 8, 48, llp_bottom, False)
    blit_face(img, 0, 52, llp_inner, False)
    blit_face(img, 4, 52, llp_front, False)
    blit_face(img, 8, 52, llp_outer, False)
    blit_face(img, 12, 52, llp_back, False)


def generate_skin(slim: bool = True) -> Image.Image:
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    paint_head(img)
    paint_body(img)
    paint_arms(img, slim=slim)
    paint_legs(img)
    return img


# =============================================================================
# TRUE-3D MINECRAFT SOFTWARE RENDERER (Z-BUFFERED, EXACT MC UVs, CRISP PIXELS)
# =============================================================================
def rot_x(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], dtype=np.float64)


def rot_y(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], dtype=np.float64)


def rot_z(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], dtype=np.float64)


def build_mc_part_quads(
    center: Tuple[float, float, float],
    size: Tuple[float, float, float],
    uv_origin: Tuple[int, int],
    tex_dims: Tuple[int, int, int],
    inflate: float = 0.0,
    pivot: Optional[Tuple[float, float, float]] = None,
    euler: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    is_outer: bool = False,
) -> List[Tuple[np.ndarray, Tuple[int, int, int, int], bool]]:
    cx, cy, cz = center
    sx, sy, sz = size[0] + 2 * inflate, size[1] + 2 * inflate, size[2] + 2 * inflate
    hx_, hy_, hz_ = sx / 2.0, sy / 2.0, sz / 2.0
    u, v = uv_origin
    W, H, D = tex_dims

    x0, x1 = cx - hx_, cx + hx_
    y0, y1 = cy - hy_, cy + hy_
    z0, z1 = cz - hz_, cz + hz_

    faces = [
        (np.array([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], dtype=np.float64),
         (u + D, v + D, u + D + W, v + D + H)),
        (np.array([[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]], dtype=np.float64),
         (u + D + W + D, v + D, u + D + W + D + W, v + D + H)),
        (np.array([[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]], dtype=np.float64),
         (u, v + D, u + D, v + D + H)),
        (np.array([[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], dtype=np.float64),
         (u + D + W, v + D, u + D + W + D, v + D + H)),
        (np.array([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], dtype=np.float64),
         (u + D, v, u + D + W, v + D)),
        (np.array([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], dtype=np.float64),
         (u + D + W, v, u + D + W + W, v + D)),
    ]

    if any(abs(a) > 1e-6 for a in euler):
        pv = np.array(pivot if pivot is not None else center, dtype=np.float64)
        R = rot_y(euler[1]) @ rot_x(euler[0]) @ rot_z(euler[2])
        transformed = []
        for verts, uv in faces:
            v_new = (verts - pv) @ R.T + pv
            transformed.append((v_new, uv, is_outer))
        return transformed

    return [(verts, uv, is_outer) for verts, uv in faces]


def render_3d_view(
    skin_img: Image.Image,
    yaw_deg: float,
    pitch_deg: float = -10.0,
    width: int = 340,
    height: int = 440,
    slim: bool = True,
    show_outer: bool = True,
    pose: str = "hero",
    cam_dist: float = 78.0,
    target_y: float = 16.0,
    bg_top: Tuple[int, int, int] = (244, 240, 255),
    bg_bot: Tuple[int, int, int] = (226, 230, 252),
) -> Image.Image:
    tex = np.array(skin_img, dtype=np.uint8)
    arm_w = 3 if slim else 4
    arm_cx = 4.0 + arm_w / 2.0

    if pose == "hero":
        head_e = (math.radians(-4), math.radians(7), math.radians(-2))
        ra_e = (math.radians(8), 0.0, math.radians(-8))
        la_e = (math.radians(-10), 0.0, math.radians(8))
        rl_e = (math.radians(-6), 0.0, math.radians(-1.5))
        ll_e = (math.radians(6), 0.0, math.radians(1.5))
    else:
        head_e = ra_e = la_e = rl_e = ll_e = (0.0, 0.0, 0.0)

    parts = [
        ((0, 28, 0), (8, 8, 8), (0, 0), (8, 8, 8), 0.0, (0, 24, 0), head_e, False),
        ((0, 18, 0), (8, 12, 4), (16, 16), (8, 12, 4), 0.0, (0, 24, 0), (0, 0, 0), False),
        ((-arm_cx, 18, 0), (arm_w, 12, 4), (40, 16), (arm_w, 12, 4), 0.0, (-arm_cx, 22, 0), ra_e, False),
        ((arm_cx, 18, 0), (arm_w, 12, 4), (32, 48), (arm_w, 12, 4), 0.0, (arm_cx, 22, 0), la_e, False),
        ((-2.0, 6, 0), (4, 12, 4), (0, 16), (4, 12, 4), 0.0, (-2.0, 12, 0), rl_e, False),
        ((2.0, 6, 0), (4, 12, 4), (16, 48), (4, 12, 4), 0.0, (2.0, 12, 0), ll_e, False),
    ]
    if show_outer:
        parts += [
            ((0, 28, 0), (8, 8, 8), (32, 0), (8, 8, 8), 0.5, (0, 24, 0), head_e, True),
            ((0, 18, 0), (8, 12, 4), (16, 32), (8, 12, 4), 0.28, (0, 24, 0), (0, 0, 0), True),
            ((-arm_cx, 18, 0), (arm_w, 12, 4), (40, 32), (arm_w, 12, 4), 0.28, (-arm_cx, 22, 0), ra_e, True),
            ((arm_cx, 18, 0), (arm_w, 12, 4), (48, 48), (arm_w, 12, 4), 0.28, (arm_cx, 22, 0), la_e, True),
            ((-2.0, 6, 0), (4, 12, 4), (0, 32), (4, 12, 4), 0.28, (-2.0, 12, 0), rl_e, True),
            ((2.0, 6, 0), (4, 12, 4), (0, 48), (4, 12, 4), 0.28, (2.0, 12, 0), ll_e, True),
        ]

    quads = []
    for p in parts:
        quads.extend(build_mc_part_quads(*p))

    R_cam = rot_x(math.radians(pitch_deg)) @ rot_y(math.radians(yaw_deg))
    focal = width * 2.15
    cx_img, cy_img = width * 0.5, height * 0.515

    light_dir = np.array([0.38, 0.55, 0.74], dtype=np.float64)
    light_dir /= np.linalg.norm(light_dir)

    ys = np.linspace(0.0, 1.0, height)[:, None, None]
    bg = (1.0 - ys) * np.array(bg_top) + ys * np.array(bg_bot)
    color_buf = np.broadcast_to(bg, (height, width, 3)).astype(np.float64).copy()
    z_buf = np.full((height, width), 1e9, dtype=np.float64)

    if target_y <= 17.5:
        yy, xx = np.mgrid[0:height, 0:width]
        sx_c, sy_c = cx_img, height * 0.875
        d2 = ((xx - sx_c) / (width * 0.28)) ** 2 + ((yy - sy_c) / (height * 0.042)) ** 2
        sh_mask = np.clip(1.0 - d2, 0.0, 1.0) ** 1.8 * 0.16
        color_buf *= (1.0 - sh_mask[:, :, None])

    center_w = np.array([0.0, target_y, 0.0])
    for verts_w, (u0, v0, u1, v1), is_outer in quads:
        vc = (verts_w - center_w) @ R_cam.T
        vc[:, 2] -= cam_dist

        e1 = vc[1] - vc[0]
        e2 = vc[3] - vc[0]
        normal = np.cross(e2, e1)
        norm_len = np.linalg.norm(normal)
        if norm_len < 1e-8:
            continue
        normal /= norm_len

        view_vec = -vc.mean(axis=0)
        facing = float(np.dot(normal, view_vec))
        if not is_outer and facing <= 0:
            continue
        if is_outer and facing < 0:
            normal = -normal

        ndotl = max(0.0, float(np.dot(normal, light_dir)))
        shade = min(1.04, 0.80 + 0.23 * ndotl + 0.04 * max(0.0, float(normal[1])))

        depth = -vc[:, 2]
        if np.any(depth <= 1.0):
            continue
        px_v = cx_img + (vc[:, 0] / depth) * focal
        py_v = cy_img - (vc[:, 1] / depth) * focal
        uvs = np.array([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], dtype=np.float64)

        for i0, i1, i2 in ((0, 1, 2), (0, 2, 3)):
            x_tri = np.array([px_v[i0], px_v[i1], px_v[i2]])
            y_tri = np.array([py_v[i0], py_v[i1], py_v[i2]])
            min_x = max(0, int(math.floor(x_tri.min())))
            max_x = min(width - 1, int(math.ceil(x_tri.max())))
            min_y = max(0, int(math.floor(y_tri.min())))
            max_y = min(height - 1, int(math.ceil(y_tri.max())))
            if min_x > max_x or min_y > max_y:
                continue

            denom = (y_tri[1] - y_tri[2]) * (x_tri[0] - x_tri[2]) + (x_tri[2] - x_tri[1]) * (y_tri[0] - y_tri[2])
            if abs(denom) < 1e-8:
                continue

            gx, gy = np.meshgrid(
                np.arange(min_x, max_x + 1, dtype=np.float64) + 0.5,
                np.arange(min_y, max_y + 1, dtype=np.float64) + 0.5,
            )
            w0 = ((y_tri[1] - y_tri[2]) * (gx - x_tri[2]) + (x_tri[2] - x_tri[1]) * (gy - y_tri[2])) / denom
            w1 = ((y_tri[2] - y_tri[0]) * (gx - x_tri[2]) + (x_tri[0] - x_tri[2]) * (gy - y_tri[2])) / denom
            w2 = 1.0 - w0 - w1
            inside = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not np.any(inside):
                continue

            inv_z0, inv_z1, inv_z2 = 1.0 / depth[i0], 1.0 / depth[i1], 1.0 / depth[i2]
            inv_z = w0 * inv_z0 + w1 * inv_z1 + w2 * inv_z2
            z_pix = 1.0 / inv_z

            u_pix = (w0 * uvs[i0, 0] * inv_z0 + w1 * uvs[i1, 0] * inv_z1 + w2 * uvs[i2, 0] * inv_z2) * z_pix
            v_pix = (w0 * uvs[i0, 1] * inv_z0 + w1 * uvs[i1, 1] * inv_z1 + w2 * uvs[i2, 1] * inv_z2) * z_pix

            tu = np.clip(np.floor(u_pix).astype(np.int32), u0, u1 - 1)
            tv = np.clip(np.floor(v_pix).astype(np.int32), v0, v1 - 1)
            sampled = tex[tv, tu]

            z_slice = z_buf[min_y : max_y + 1, min_x : max_x + 1]
            vis = inside & (sampled[:, :, 3] >= 128) & (z_pix < z_slice)
            if not np.any(vis):
                continue

            z_slice[vis] = z_pix[vis]
            rgb = np.clip(sampled[:, :, :3].astype(np.float64) * shade, 0, 255)
            c_slice = color_buf[min_y : max_y + 1, min_x : max_x + 1]
            c_slice[vis] = rgb[vis]

    return Image.fromarray(np.clip(color_buf, 0, 255).astype(np.uint8), mode="RGB")


def render_turnaround_sheet(skin_img: Image.Image, out_path: Path, slim: bool = True) -> None:
    views = [
        ("Front 3/4 (3D)", -28, -10, True, "hero", 78.0, 16.0),
        ("Front", 0, -5, True, "idle", 78.0, 16.0),
        ("Side (Star & Bun)", -90, -5, True, "idle", 78.0, 16.0),
        ("Back (No Tail)", 180, -5, True, "idle", 78.0, 16.0),
        ("Back 3/4 (Hair & Bow)", 150, -10, True, "hero", 78.0, 16.0),
        ("Head 3D Close-Up", -24, -12, True, "idle", 34.0, 26.8),
    ]
    cw, ch = 300, 400
    cols, rows = 3, 2
    pad = 18
    header_h = 56
    sheet_w = cols * cw + (cols + 1) * pad
    sheet_h = header_h + rows * ch + (rows + 1) * pad

    sheet = Image.new("RGB", (sheet_w, sheet_h), (24, 22, 46))
    draw = ImageDraw.Draw(sheet)

    try:
        font_title = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 22)
        font_label = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 14)
    except Exception:
        font_title = ImageFont.load_default()
        font_label = ImageFont.load_default()

    draw.text(
        (pad, 15),
        f"Starry Catgirl MC Skin ({'Slim/Alex 3px' if slim else 'Classic/Steve 4px'}) — 3D Studio Turnaround",
        fill=(235, 232, 255),
        font=font_title,
    )

    for idx, (label, yaw, pitch, outer, pose, dist, ty) in enumerate(views):
        r, c = divmod(idx, cols)
        x = pad + c * (cw + pad)
        y = header_h + pad + r * (ch + pad)
        panel = render_3d_view(
            skin_img,
            yaw_deg=yaw,
            pitch_deg=pitch,
            width=cw,
            height=ch,
            slim=slim,
            show_outer=outer,
            pose=pose,
            cam_dist=dist,
            target_y=ty,
        )
        sheet.paste(panel, (x, y))
        draw.rectangle([x, y, x + cw - 1, y + ch - 1], outline=(120, 114, 185), width=2)
        draw.rectangle([x + 8, y + 8, x + 196, y + 34], fill=(32, 29, 64))
        draw.text((x + 16, y + 12), label, fill=(238, 236, 255), font=font_label)

    sheet.save(out_path)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    slim_skin = generate_skin(slim=True)
    classic_skin = generate_skin(slim=False)

    slim_path = OUT_DIR / "starry_catgirl_slim.png"
    classic_path = OUT_DIR / "starry_catgirl_classic.png"
    preview_path = OUT_DIR / "preview_turnaround.png"
    atlas_zoom_path = OUT_DIR / "skin_atlas_zoom.png"

    slim_skin.save(slim_path)
    classic_skin.save(classic_path)
    slim_skin.resize((512, 512), Image.Resampling.NEAREST).save(atlas_zoom_path)
    render_turnaround_sheet(slim_skin, preview_path, slim=True)

    print("Saved:", slim_path)
    print("Saved:", classic_path)
    print("Saved:", preview_path)


if __name__ == "__main__":
    main()
