import { formatPaceRange } from "../domain/pace";
import type { PaceRange } from "../domain/trainingPaces";

/** A pace range kept left-to-right inside RTL text. */
export function PaceRangeText({ range }: { range: PaceRange }) {
  return <bdi dir="ltr">{formatPaceRange(range)}</bdi>;
}
