import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import type { UlvenikIconName } from "@/design-system/icons/types";

export function AdminSectionPlaceholder({
  eyebrow,
  title,
  subtitle,
  icon,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  icon: UlvenikIconName;
}) {
  return (
    <Container preset="admin" className="space-y-6">
      <SectionHeader eyebrow={eyebrow} title={title} subtitle={subtitle} />
      <Card>
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-mint)]">
            <UlvenikIcon name={icon} size={20} />
          </div>
          <p className="font-inter text-[13px] font-light leading-[1.6] text-[var(--text-secondary)]">
            No records currently queued in this administrative view.
          </p>
        </div>
      </Card>
    </Container>
  );
}
