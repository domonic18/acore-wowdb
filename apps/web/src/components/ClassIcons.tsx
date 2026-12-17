import { classIconName, classIdsOfMask, classLabel } from '../lib/class-icons';
import { useLocale } from '../lib/i18n';
import { ItemIcon } from './ItemIcon';

/** 职业限制 chips：每个职业一枚 classicon_* 图标 + 名称；掩码为 0 / 全位（不限）时不渲染 */
export function ClassIconRow({
  mask,
  size = 'sm',
}: {
  readonly mask: number;
  readonly size?: 'sm' | 'md';
}) {
  const { locale } = useLocale();
  const classIds = classIdsOfMask(mask);
  if (classIds.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {classIds.map((classId) => {
        const label = classLabel(classId, locale);
        return (
          <li
            key={classId}
            className="inline-flex items-center gap-1.5 rounded-md border border-edge-subtle bg-canvas py-0.5 pr-2 text-sm text-ink"
          >
            <ItemIcon icon={classIconName(classId)} name={label} size={size} decorative />
            {label}
          </li>
        );
      })}
    </ul>
  );
}
