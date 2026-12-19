import { KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { Button } from '../../../components/ui/Button';
import { Field } from '../../../components/ui/Field';
import { Section } from '../../../components/ui/Section';
import { TextInput } from '../../../components/ui/TextInput';
import { useLocale } from '../../../lib/i18n';

/** 令牌门禁：密码框 + 提交；invalid 由页面在收到 401 后置位 */
export function TrafficTokenGate({
  invalid,
  onSubmit,
}: {
  readonly invalid: boolean;
  readonly onSubmit: (token: string) => void;
}) {
  const { t } = useLocale();
  const [value, setValue] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (trimmed !== '') onSubmit(trimmed);
  };

  return (
    <Section title={t('traffic.tokenGate.title')}>
      <form onSubmit={submit} className="max-w-md space-y-3">
        <p className="text-xs leading-relaxed text-ink-muted">
          {t('traffic.tokenGate.description')}
        </p>
        <Field label={t('traffic.tokenLabel')}>
          <TextInput
            type="password"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t('traffic.tokenPlaceholder')}
            icon={<KeyRound size={14} />}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid || undefined}
          />
        </Field>
        {invalid && (
          <p role="alert" className="text-xs text-danger">
            {t('traffic.tokenInvalid')}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={value.trim() === ''}>
          {t('traffic.tokenSubmit')}
        </Button>
      </form>
    </Section>
  );
}
