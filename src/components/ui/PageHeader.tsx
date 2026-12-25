import React from 'react';

interface PageHeaderProps {
  eyebrow?: string;
  /** Main title; `accent` is rendered after it in italic serif grey, like tandasapa.id headlines */
  title: string;
  accent?: string;
  description?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ eyebrow, title, accent, description, actions }) => (
  <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
    <div className="min-w-0">
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h1 className="font-serif text-3xl font-normal leading-[1.05] tracking-tight text-zinc-900 md:text-[2.75rem]">
        {title}
        {accent && <span className="italic text-zinc-400"> {accent}</span>}
      </h1>
      {description && <p className="mt-3 max-w-2xl text-sm font-light text-zinc-500">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </header>
);
