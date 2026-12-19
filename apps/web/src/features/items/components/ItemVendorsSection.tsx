import { PAGINATION, type ItemVendor, type PaginatedResult } from '@acore-wowdb/shared';

import { Pager } from '../../../components/Pager';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { Section } from '../../../components/ui/Section';
import { VendorPrice, VendorRestock, VendorStock } from '../../../components/VendorCells';
import { ZoneLink } from '../../../components/ZoneLink';
import { useLocale } from '../../../lib/i18n';

export function ItemVendorsSection({
  vendors,
  totalPages,
  onPageChange,
}: {
  readonly vendors: PaginatedResult<ItemVendor> | undefined;
  readonly totalPages: number;
  readonly onPageChange: (page: number) => void;
}) {
  const { t, tn } = useLocale();
  if (!vendors || vendors.total === 0) return null;
  return (
    <Section
      title={t('items.detail.vendors')}
      count={tn('items.detail.vendorsTotal', vendors.total)}
    >
      {vendors.items.length > 0 && (
        <>
          <DataTable
            wrapperClassName="rounded-md shadow-none"
            columns={[
              { label: t('common.col.vendor') },
              { label: t('common.col.zone') },
              { label: t('common.col.price') },
              { label: t('common.col.stock'), align: 'right' },
              { label: t('common.col.restock'), align: 'right' },
            ]}
          >
            {vendors.items.map((vendor) => (
              <tr key={vendor.creatureId} className={TR_CLASS}>
                <td className={TD_NAME_CLASS}>
                  <NpcLink id={vendor.creatureId} nameZh={vendor.nameZh} nameEn={vendor.nameEn} />
                  {vendor.subNameZh && (
                    <span className="ml-2 text-xs text-gold">&lt;{vendor.subNameZh}&gt;</span>
                  )}
                </td>
                <td className={`${TD_CLASS} text-xs`}>
                  {vendor.zoneId !== null ? (
                    <ZoneLink
                      id={vendor.zoneId}
                      nameZh={vendor.zoneNameZh || `#${vendor.zoneId}`}
                      nameEn={vendor.zoneNameEn}
                    />
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </td>
                <td className={TD_CLASS}>
                  <VendorPrice
                    buyPrice={vendor.buyPrice}
                    honorPoints={vendor.honorPoints}
                    arenaPoints={vendor.arenaPoints}
                    reqArenaRating={vendor.reqArenaRating}
                    reqItems={vendor.reqItems}
                  />
                </td>
                <td className={`${TD_CLASS} text-right`}>
                  <VendorStock maxCount={vendor.maxCount} />
                </td>
                <td className={`${TD_CLASS} text-right`}>
                  <VendorRestock incrTimeSec={vendor.incrTimeSec} />
                </td>
              </tr>
            ))}
          </DataTable>
          {vendors.total > PAGINATION.defaultPageSize && (
            <Pager page={vendors.page} totalPages={totalPages} onChange={onPageChange} />
          )}
        </>
      )}
    </Section>
  );
}
