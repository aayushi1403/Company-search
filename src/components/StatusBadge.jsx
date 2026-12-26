import { CheckCircle2, Clock, GitMerge, HelpCircle, MinusCircle } from 'lucide-react';
import { getStatusPresentation } from '../lib/format.js';

const TONE_CONFIG = {
  active: {
    Icon: CheckCircle2,
    classes: 'border-active-border bg-active-bg text-active',
  },
  caution: {
    Icon: Clock,
    classes: 'border-caution-border bg-caution-bg text-caution',
  },
  'neutral-info': {
    Icon: GitMerge,
    classes: 'border-info-border bg-info-bg text-info',
  },
  inactive: {
    Icon: MinusCircle,
    classes: 'border-inactive-border bg-inactive-bg text-inactive',
  },
  unknown: {
    Icon: HelpCircle,
    classes: 'border-unknown-border bg-unknown-bg text-unknown',
  },
};

export default function StatusBadge({ status }) {
  const { label, tone } = getStatusPresentation(status);
  const { Icon, classes } = TONE_CONFIG[tone] ?? TONE_CONFIG.unknown;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[5px] border px-2 py-0.5 text-[12px] font-medium leading-[1.35] ${classes}`}
    >
      <Icon size={12.5} strokeWidth={2} aria-hidden="true" className="shrink-0" />
      <span>{label}</span>
    </span>
  );
}
