import type { Category } from "../types/establecimiento";

import glassCancha from "../../../assets/icons/categories/glass/canchas.svg";
import glassKaraoke from "../../../assets/icons/categories/glass/karaokes.svg";
import glassSalon from "../../../assets/icons/categories/glass/salones.svg";
import glassRecreo from "../../../assets/icons/categories/glass/recreos.svg";
import outlineCancha from "../../../assets/icons/categories/outline/canchas.svg";
import outlineKaraoke from "../../../assets/icons/categories/outline/karaokes.svg";
import outlineSalon from "../../../assets/icons/categories/outline/salones.svg";
import outlineRecreo from "../../../assets/icons/categories/outline/recreos.svg";

const icons = {
  glass: { cancha: glassCancha, karaoke: glassKaraoke, salon: glassSalon, recreo: glassRecreo },
  outline: { cancha: outlineCancha, karaoke: outlineKaraoke, salon: outlineSalon, recreo: outlineRecreo },
};

export function CategoryIcon({ category, variant = "glass" }: { category: Category; variant?: keyof typeof icons }) {
  return <span className={"category-icon tone-" + category} aria-hidden="true"><img src={icons[variant][category]} width="32" height="32" alt="" /></span>;
}
