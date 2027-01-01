const MB = 1024 * 1024;
const GB = 1024 * MB;

/**
 * A size in the largest fitting unit, for next-intl's formatter (so each language writes it its
 * own way): `format.number(value, { style: "unit", unit, maximumFractionDigits: 1 })`.
 */
export function sizeUnit(bytes: number): {
  value: number;
  unit: "kilobyte" | "megabyte" | "gigabyte" | "terabyte";
} {
  if (bytes >= 1024 * GB) return { value: bytes / (1024 * GB), unit: "terabyte" };
  if (bytes >= GB) return { value: bytes / GB, unit: "gigabyte" };
  if (bytes >= MB) return { value: bytes / MB, unit: "megabyte" };
  return { value: Math.max(bytes, 1) / 1024, unit: "kilobyte" };
}
