import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';

export interface SubNavLink {
  to: string;
  label: string;
  end?: boolean;
}

interface SubNavProps {
  items: SubNavLink[];
  /** Distinct id per nav row so their animated indicators don't jump between rows */
  layoutId: string;
  size?: 'md' | 'sm';
}

/**
 * Horizontal tab row where every tab is a real link (deep-linkable URL).
 * The active indicator glides between tabs with a shared-layout animation.
 */
export const SubNav: React.FC<SubNavProps> = ({ items, layoutId, size = 'md' }) => {
  const { pathname } = useLocation();

  const isActive = (item: SubNavLink) =>
    item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + '/');

  return (
    <nav className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0" aria-label="Sub navigasi">
      <ul className={`flex min-w-max items-center ${size === 'md' ? 'gap-1 border-b border-zinc-200' : 'gap-1'}`}>
        {items.map(item => {
          const active = isActive(item);
          return (
            <li key={item.to} className="relative">
              <NavLink
                to={item.to}
                end={item.end}
                className={
                  size === 'md'
                    ? `relative block px-3 pb-3 pt-1 text-[11px] font-bold uppercase tracking-[0.15em] transition-colors ${
                        active ? 'text-zinc-900' : 'text-zinc-400 hover:text-zinc-700'
                      }`
                    : `relative z-10 block rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active ? 'text-white' : 'text-zinc-500 hover:text-zinc-900'
                      }`
                }
              >
                {item.label}
                {active && size === 'md' && (
                  <motion.span
                    layoutId={layoutId}
                    className="absolute inset-x-3 -bottom-px h-[2px] rounded-full bg-zinc-900"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                {active && size === 'sm' && (
                  <motion.span
                    layoutId={layoutId}
                    className="absolute inset-0 -z-10 rounded-full bg-zinc-900"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
