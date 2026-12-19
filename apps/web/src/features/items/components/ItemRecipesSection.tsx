import type { ItemRecipes, Locale, RecipeRef } from '@acore-wowdb/shared';

import { ItemLink } from '../../../components/tooltip/ItemLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { SubHead } from '../../../components/ui/Detail';
import { Section } from '../../../components/ui/Section';
import { useLocale } from '../../../lib/i18n';

function recipeSkillName(recipe: RecipeRef, locale: Locale): string {
  const localized =
    locale === 'en-US'
      ? recipe.skillLineNameEn || recipe.skillLineNameZh
      : recipe.skillLineNameZh || recipe.skillLineNameEn;
  return localized !== '' ? localized : recipe.skillLineId > 0 ? `#${recipe.skillLineId}` : '';
}

export function ItemRecipesSection({ recipes }: { readonly recipes: ItemRecipes }) {
  const { locale, t } = useLocale();
  if (recipes.craftedBy.length === 0 && recipes.reagentFor.length === 0) return null;
  return (
    <Section title={t('items.detail.recipes')}>
      <div className="space-y-4">
        {recipes.craftedBy.length > 0 && (
          <div>
            <SubHead>{t('items.recipes.craftedBy')}</SubHead>
            <ul className="flex flex-col gap-2">
              {recipes.craftedBy.map((recipe) => {
                const skillName = recipeSkillName(recipe, locale);
                return (
                  <li
                    key={recipe.id}
                    className="rounded-md border border-edge-subtle bg-canvas p-3"
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <SpellLink
                        id={recipe.id}
                        nameZh={recipe.nameZh}
                        nameEn={recipe.nameEn}
                        rankZh={recipe.rankZh}
                        schoolMask={recipe.schoolMask}
                        icon={recipe.icon}
                        showIcon
                      />
                      {skillName !== '' && (
                        <span className="text-xs text-ink-soft">
                          {t('items.recipes.skillValue', {
                            name: skillName,
                            value: recipe.reqSkillValue,
                          })}
                        </span>
                      )}
                      <span className="text-xs text-ink-muted">
                        {t('items.recipes.thresholdLine', {
                          orange: recipe.orangeLevel,
                          yellow: recipe.yellowLevel,
                          green: recipe.greenLevel,
                          gray: recipe.grayLevel,
                        })}
                      </span>
                    </div>
                    {recipe.reagents.length > 0 && (
                      <div className="mt-2">
                        <SubHead>{t('items.recipes.reagents')}</SubHead>
                        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
                          {recipe.reagents.map((reagent) => (
                            <li key={reagent.itemId} className="flex items-center gap-1">
                              <ItemLink
                                id={reagent.itemId}
                                nameZh={reagent.nameZh}
                                nameEn={reagent.nameEn}
                                quality={reagent.quality}
                                icon={reagent.icon}
                                showIcon
                              />
                              {reagent.count > 1 && (
                                <span className="font-mono text-xs text-ink-soft">
                                  ×{reagent.count}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {recipes.reagentFor.length > 0 && (
          <div>
            <SubHead>{t('items.recipes.reagentFor')}</SubHead>
            <ul className="flex flex-col gap-1.5 text-sm">
              {recipes.reagentFor.map((recipe) => {
                const skillName = recipeSkillName(recipe, locale);
                return (
                  <li key={recipe.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <SpellLink
                      id={recipe.id}
                      nameZh={recipe.nameZh}
                      nameEn={recipe.nameEn}
                      rankZh={recipe.rankZh}
                      schoolMask={recipe.schoolMask}
                      icon={recipe.icon}
                      showIcon
                    />
                    {skillName !== '' && (
                      <span className="text-xs text-ink-soft">
                        {t('items.recipes.skillValue', {
                          name: skillName,
                          value: recipe.reqSkillValue,
                        })}
                      </span>
                    )}
                    <span className="text-xs text-ink-muted">
                      {t('items.recipes.product')} #{recipe.productItemId}
                      {recipe.productCount > 1 ? ` ×${recipe.productCount}` : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Section>
  );
}
