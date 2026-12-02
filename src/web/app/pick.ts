import type { Dispatch, SetStateAction } from "react";
import { dropNarrower } from "../../core/groups.ts";
import { AXES, type Axis, type Filters } from "../../core/select.ts";

export type SetFilters = Dispatch<SetStateAction<Filters>>;

export const pick =
  (onFilters: SetFilters, key: Axis) =>
  (value: string, exclude = false) =>
    onFilters((f) => {
      const outKey = AXES[key];
      const values: string[] = f[key];
      const out: string[] = f[outKey];
      const without = (list: string[]) => list.filter((v) => v !== value);

      if (exclude)
        return {
          ...f,
          [key]: without(values),
          [outKey]: out.includes(value) ? without(out) : [...out, value],
        };
      const only = values.length === 1 && values[0] === value;
      return dropNarrower({
        ...f,
        [key]: only ? [] : [value],
        [outKey]: without(out),
      });
    });
