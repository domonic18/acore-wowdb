import type { QuestItemReward } from '@acore-wowdb/shared';

import { ItemLink } from '../../../components/tooltip/ItemLink';

export function RewardItem({ reward }: { readonly reward: QuestItemReward }) {
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <ItemLink
        id={reward.id}
        nameZh={reward.nameZh}
        nameEn={reward.nameEn}
        quality={reward.quality}
        icon={reward.icon}
        showIcon
      />
      {reward.count > 1 && <span className="font-mono text-xs text-ink-soft">×{reward.count}</span>}
    </li>
  );
}
