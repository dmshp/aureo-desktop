import type { ComponentType, ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  icon?: ComponentType<{ size?: number; className?: string }>;
}

export default function PageHeader({
  title,
  description,
  actions,
  icon: Icon,
}: PageHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4 flex-wrap">
      <div className="min-w-0">
        <h2 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          {Icon && (
            <Icon size={22} className="text-[var(--color-accent)] shrink-0" />
          )}
          {title}
        </h2>
        {description && (
          <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>
      )}
    </div>
  );
}