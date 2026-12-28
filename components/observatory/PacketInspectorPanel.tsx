'use client';

import { ExternalLink, Lock, ShieldAlert, Eye } from 'lucide-react';
import { MESSAGE_STRUCTURES, getMessageById } from '@/lib/observatory';

interface PacketInspectorPanelProps {
  selectedMessageId: string | null;
  onSelectMessage: (messageId: string) => void;
  onOpenProtocol: (protocolId: string) => void;
}

export function PacketInspectorPanel({
  selectedMessageId,
  onSelectMessage,
  onOpenProtocol,
}: PacketInspectorPanelProps) {
  const message =
    (selectedMessageId ? getMessageById(selectedMessageId) : null) ?? MESSAGE_STRUCTURES[0];

  return (
    <div className="p-3 space-y-3 text-[12px]">
      {/* Explicit conceptual / non-captured caveat */}
      <div className="p-2 bg-[#16130c] border border-[#4c3a1a] rounded-[2px] flex items-start gap-2 text-[10.5px] text-[#e6c98e] leading-snug">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#d99b38]" />
        <span>
          <strong>Conceptual example — not captured traffic.</strong> Example addresses use RFC 5737
          / RFC 3849 documentation ranges.
        </span>
      </div>

      {/* Structure selector */}
      <div className="space-y-1">
        <label
          htmlFor="obs-packet-select"
          className="block font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#7c8c9f]"
        >
          Message / header structure
        </label>
        <select
          id="obs-packet-select"
          value={message.id}
          onChange={(e) => onSelectMessage(e.target.value)}
          className="w-full h-8 px-2 text-[11.5px] bg-[#080b10] border border-[#242e3d] focus:border-[#56b6c2] focus:outline-none rounded-[2px] text-[#e8edf3]"
        >
          {MESSAGE_STRUCTURES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      </div>

      {/* Summary + Encryption boundary note */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] text-[#8493a5]">{message.layerContext}</span>
          <button
            type="button"
            onClick={() => onOpenProtocol(message.protocolId)}
            className="font-mono text-[10px] text-[#89d6df] hover:underline cursor-pointer"
          >
            Protocol spec →
          </button>
        </div>
        <p className="text-[11.5px] text-[#c7d1dd] leading-relaxed">{message.summary}</p>
        {message.encryptedOnWire && message.encryptionNote && (
          <div className="p-2 bg-[#11191d] border border-[#2a4b52] rounded-[2px] text-[10.5px] text-[#a7dce3] flex items-start gap-1.5 leading-snug">
            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#56b6c2]" />
            <span>{message.encryptionNote}</span>
          </div>
        )}
      </div>

      {/* Fields */}
      <div className="space-y-1.5 pt-2 border-t border-[#1b222e]">
        <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-[0.05em] text-[#7c8c9f]">
          <span>Field breakdown</span>
          <span>{message.fields.length} fields</span>
        </div>

        <ul className="space-y-2">
          {message.fields.map((field) => {
            const isEncrypted = field.visibility === 'encrypted_payload';
            return (
              <li
                key={field.id}
                className={`p-2 border rounded-[2px] space-y-1 ${
                  isEncrypted
                    ? 'bg-[#0f1619] border-[#28474e]'
                    : 'bg-[#0a0e14] border-[#1f2836]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[11.5px] text-[#e8edf3] leading-snug">
                    {field.name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-1 py-0.5 font-mono text-[8.5px] rounded-[1px] shrink-0 ${
                      isEncrypted
                        ? 'bg-[#163138] text-[#9ae0e8]'
                        : 'bg-[#1a1f28] text-[#9aa8ba]'
                    }`}
                  >
                    {isEncrypted ? (
                      <>
                        <Lock className="w-2.5 h-2.5" />
                        <span>Protected</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-2.5 h-2.5" />
                        <span>Metadata</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="font-mono text-[10px] text-[#8493a5] flex flex-wrap items-center justify-between gap-1">
                  <span>{field.sizeLabel}</span>
                </div>
                <div className="font-mono text-[10px] text-[#d99b38] bg-[#07090d] border border-[#1a222d] px-1.5 py-1 rounded-[1px] break-all">
                  {field.exampleValue}
                </div>
                <p className="text-[11px] text-[#aebbc9] leading-snug">{field.purpose}</p>
                {field.notes && (
                  <p className="text-[10.5px] text-[#7f8f9f] italic leading-snug">{field.notes}</p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Standards references */}
      {message.references.length > 0 && (
        <div className="pt-2 border-t border-[#1b222e] space-y-1">
          <div className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">References</div>
          {message.references.map((ref) => (
            <a
              key={ref.url}
              href={ref.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-1.5 text-[11px] text-[#b4c0cf] hover:text-[#89d6df]"
            >
              <span className="truncate">{ref.label}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
