import React, { useState } from 'react';
import { Check, Copy, Link2, X } from 'lucide-react';
import type { RoomData } from '../types';

interface ShareRoomModalProps {
  open: boolean;
  room: RoomData;
  isDemo: boolean;
  onClose: () => void;
}

export const ShareRoomModal: React.FC<ShareRoomModalProps> = ({
  open,
  room,
  isDemo,
  onClose,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!open) return null;

  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(
    room.code
  )}`;

  const copyText = async (text: string, which: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    if (which === 'link') {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-[28px] bg-[#FFFBF2] border-2 border-[#E5C996] shadow-[0_24px_56px_-14px_rgba(43,30,16,0.42)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EBD9BA] bg-gradient-to-b from-[#FEF3C7]/80 to-[#FFFBF2] px-5 py-4">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#D97706]" />
            <h3 className="font-display text-lg font-extrabold text-[#2B2118]">
              Convidar para a aula
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar convite"
            className="w-9 h-9 rounded-full bg-[#FFFDF8] border border-[#E5D4B8] flex items-center justify-center text-[#6B5B4B] hover:bg-[#F7EFE0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isDemo ? (
            <div className="rounded-2xl bg-[#FEF7DE] border border-[#F3D18E] p-3.5 text-xs font-medium text-[#7C410A] leading-relaxed">
              Você está no modo de <strong>demonstração local</strong>. Para gerar um link real em tempo real com seus alunos, volte ao início, entre com Google e crie uma sala na nuvem.
            </div>
          ) : (
            <p className="text-sm font-medium text-[#5C4B3B]">
              Compartilhe o código ou o link abaixo para entrar na mesma sala em tempo real.
            </p>
          )}

          <div className="rounded-2xl bg-[#FAF2E3] border-2 border-[#EBD9BA] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#7A6855]">Código da sala</p>
              <p className="font-mono text-2xl font-extrabold text-[#2B2118] tracking-wider tabular-nums">
                {room.code}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText(room.code, 'code')}
              className="toy-btn-cream min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#7A6855]">Link direto</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 rounded-xl border border-[#E5D4B8] bg-[#FFFDF8] px-3 py-2 text-xs font-mono text-[#5C4B3B]"
              />
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'link')}
                className="toy-btn-amber min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copiado!' : 'Copiar link'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
