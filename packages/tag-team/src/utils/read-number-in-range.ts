export const readNumberInRange = (value: unknown, minimum: number, maximum: number): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(maximum, Math.max(minimum, value))
    : minimum;
