/**
 * Returns a high-contrast Tailwind text color class for a given hex background color,
 * preserving the Tactile Organic-Neo-Brutalism palette (Charcoal on Acid Lime, Acid Lime on
 * Charcoal/Forest Olive, crisp White on saturated accents).
 */
export function getContrastTextClass(hex?: string | null): string {
  const clean = (hex || "#E4F65B").trim().toUpperCase();

  if (clean === "#E4F65B") {
    return "text-charcoal";
  }

  if (clean === "#1A1B18" || clean === "#223309") {
    return "text-lime";
  }

  // Fallback relative luminance calculation for any custom hex
  const raw = clean.replace("#", "");
  if (raw.length === 6) {
    const r = parseInt(raw.slice(0, 2), 16) / 255;
    const g = parseInt(raw.slice(2, 4), 16) / 255;
    const b = parseInt(raw.slice(4, 6), 16) / 255;
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.6 ? "text-charcoal" : "text-white";
  }

  return "text-charcoal";
}
