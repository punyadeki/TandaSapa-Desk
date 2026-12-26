import React, { lazy, Suspense } from 'react';
import type { InvoiceSheetProps } from './InvoiceSheet';

// Mesin PDF & font baru dimuat saat invoice dibuka, supaya aplikasi tetap ringan saat mulai
const load = () => import('./InvoiceSheet');
const Sheet = lazy(load);

export const InvoiceDocument: React.FC<InvoiceSheetProps> = props => (
  <Suspense fallback={<div className="mx-auto aspect-[210/297] w-full max-w-[820px] animate-pulse bg-white" />}>
    <Sheet {...props} />
  </Suspense>
);

export const saveInvoice = async (props: InvoiceSheetProps) => (await load()).saveInvoice(props);
