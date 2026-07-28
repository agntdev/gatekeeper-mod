/** The single clock seam for moderation deadlines and log timestamps. */
let clock: () => Date = () => new Date();

export function now(): Date {
  return clock();
}

/** Test hook. Production code must use `now()` rather than reading the clock directly. */
export function setClockForTests(next: (() => Date) | undefined): void {
  clock = next ?? (() => new Date());
}
