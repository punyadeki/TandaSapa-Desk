import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '../../components/ui/Button';

interface SignaturePadProps {
  color: string;
  onSave: (dataUrl: string) => void;
}

/** Draw a signature with mouse, pen or finger; exports a transparent PNG */
export const SignaturePad: React.FC<SignaturePadProps> = ({ color, onSave }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Render at device resolution for crisp strokes
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(ratio, ratio);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) ctx.strokeStyle = color;
  }, [color]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = e.currentTarget.getContext('2d')!;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = point(e);
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawing.current = true;
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext('2d')!;
    const { x, y } = point(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setDirty(true);
  };
  const end = () => {
    drawing.current = false;
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    setDirty(false);
  };

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
        className="h-36 w-full touch-none rounded-xl border border-dashed border-zinc-300 bg-[repeating-linear-gradient(0deg,transparent,transparent_35px,#f4f4f5_35px,#f4f4f5_36px)]"
        aria-label="Area tanda tangan"
      />
      <div className="flex justify-between">
        <Button size="sm" variant="ghost" icon={RotateCcw} onClick={clear}>
          Ulangi
        </Button>
        <Button size="sm" disabled={!dirty} onClick={() => canvasRef.current && onSave(canvasRef.current.toDataURL('image/png'))}>
          Pakai tanda tangan ini
        </Button>
      </div>
    </div>
  );
};
