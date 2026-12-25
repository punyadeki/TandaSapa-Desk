import React, { useId } from 'react';
import { InvoiceSettings } from '../../types';

type SealSettings = Partial<InvoiceSettings>;

/** Round company stamp: an uploaded image, or a drawn seal with curved text */
export const CompanyStamp: React.FC<{ settings: SealSettings }> = ({ settings }) => {
  const pathId = useId().replace(/:/g, '');
  if (settings.eStampEnabled === false) return null;
  const size = settings.eStampSize || 86;
  const rotation = settings.eStampRotation ?? -12;
  const opacity = (settings.eStampOpacity ?? 85) / 100;

  if (settings.eStampType === 'upload' && settings.eStampUrl) {
    return <img src={settings.eStampUrl} alt="" style={{ width: size, height: size, opacity, transform: `rotate(${rotation}deg)` }} className="pointer-events-none select-none object-contain" />;
  }

  const color = settings.eStampColor || '#1C1B19';
  const top = (settings.eStampTextTop || settings.companyName || 'TANDA SAPA').toUpperCase();
  const center = (settings.eStampTextCenter || 'OFFICIAL').toUpperCase();
  const bottom = (settings.eStampTextBottom || 'SURABAYA').toUpperCase();
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ color, opacity, transform: `rotate(${rotation}deg)` }} className="pointer-events-none select-none" aria-hidden>
      <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="1.6 1.4" />
      <circle cx="50" cy="50" r="27" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path id={`${pathId}-t`} d="M 17,50 A 33,33 0 0,1 83,50" fill="none" />
      <path id={`${pathId}-b`} d="M 83,50 A 33,33 0 0,1 17,50" fill="none" />
      <text fill="currentColor" fontSize="7" fontWeight="700" letterSpacing="0.8">
        <textPath href={`#${pathId}-t`} startOffset="50%" textAnchor="middle">
          {top}
        </textPath>
      </text>
      <text fill="currentColor" fontSize="5.6" fontWeight="700" letterSpacing="0.6">
        <textPath href={`#${pathId}-b`} startOffset="50%" textAnchor="middle">
          {bottom}
        </textPath>
      </text>
      <text x="50" y="51.5" fill="currentColor" fontSize="9" fontWeight="800" textAnchor="middle" dominantBaseline="middle" letterSpacing="1.1">
        {center}
      </text>
    </svg>
  );
};

/** Signature: drawn/uploaded image, or typed text in a handwriting font */
export const CompanySignature: React.FC<{ settings: SealSettings }> = ({ settings }) => {
  if (settings.eSignEnabled === false) return null;
  if ((settings.eSignType === 'upload' || settings.eSignType === 'draw') && settings.eSignUrl) {
    return <img src={settings.eSignUrl} alt="" className="pointer-events-none max-h-16 max-w-[170px] select-none object-contain" />;
  }
  return (
    <span
      style={{ fontFamily: settings.eSignFontFamily || "'Dancing Script', cursive", color: settings.eSignColor || '#1C1B19' }}
      className="pointer-events-none -rotate-3 select-none whitespace-nowrap text-3xl font-semibold leading-none"
    >
      {settings.eSignTypedText || settings.signatureName || 'Tanda Sapa'}
    </span>
  );
};

/** Signature and stamp layered in the signing area, using the offsets configured in settings */
export const SignatureBlock: React.FC<{ settings: SealSettings }> = ({ settings }) => (
  <div className="relative flex h-20 w-full items-center justify-center overflow-visible">
    <div className="absolute" style={{ transform: `translate(${settings.eStampOffsetX ?? -24}px, ${settings.eStampOffsetY ?? -8}px)` }}>
      <CompanyStamp settings={settings} />
    </div>
    <div className="relative" style={{ transform: `translate(${settings.eSignOffsetX || 0}px, ${settings.eSignOffsetY || 0}px) scale(${(settings.eSignScale || 100) / 100})` }}>
      <CompanySignature settings={settings} />
    </div>
  </div>
);
