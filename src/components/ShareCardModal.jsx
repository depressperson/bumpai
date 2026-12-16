import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Download, Copy, Check, Sparkles } from 'lucide-react';
import { useI18n } from '../i18n';

function wrapLines(ctx, text, maxWidth, maxLines = 4) {
  const chars = Array.from(String(text || '').replace(/\s+/g, ' ').trim());
  const lines = [];
  let line = '';
  for (let i = 0; i < chars.length; i += 1) {
    const test = line + chars[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = chars[i];
      if (lines.length >= maxLines - 1) {
        let rest = line + chars.slice(i + 1).join('');
        while (ctx.measureText(`${rest}…`).width > maxWidth && rest.length > 1) {
          rest = rest.slice(0, -1);
        }
        lines.push(rest.length < line.length + chars.length - i - 1 ? `${rest}…` : rest);
        return lines;
      }
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBumpLogo(ctx, x, y, size) {
  const s = size / 40;
  roundRectPath(ctx, x, y, size, size, 11 * s);
  ctx.fillStyle = '#141210';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x + 15.5 * s, y + 20.5 * s, 7.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#F7F4EE';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x + 24.5 * s, y + 20.5 * s, 7.5 * s, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(229, 72, 46, 0.92)';
  ctx.fill();

  const pts = [
    [20, 9.5], [21.3, 13.7], [25.5, 15], [21.3, 16.3],
    [20, 20.5], [18.7, 16.3], [14.5, 15], [18.7, 13.7],
  ];
  ctx.beginPath();
  pts.forEach(([px, py], idx) => {
    if (idx === 0) ctx.moveTo(x + px * s, y + py * s);
    else ctx.lineTo(x + px * s, y + py * s);
  });
  ctx.closePath();
  ctx.fillStyle = '#F7F4EE';
  ctx.fill();
}

export default function ShareCardModal({ room, messages, onClose }) {
  const { lang } = useI18n();
  const isZh = lang === 'zh';
  const canvasRef = useRef(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareableMessages = useMemo(
    () => (messages || []).filter((m) => m.senderType !== 'system'),
    [messages]
  );

  const [selectedIds, setSelectedIds] = useState(() =>
    shareableMessages.slice(-3).map((m) => m.id)
  );

  const pickedMessages = useMemo(
    () => shareableMessages.filter((m) => selectedIds.includes(m.id)).slice(0, 4),
    [shareableMessages, selectedIds]
  );

  const roomUrl = `${window.location.origin}/?room=${encodeURIComponent(room.id)}`;

  function togglePick(id) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = 1200;

    // Pre-measure heights for crisp dynamic layout
    ctx.font = '700 42px Georgia, "Noto Serif SC", serif';
    const topicLines = wrapLines(ctx, room.topic || 'Live Bump Room', W - 180, 3);

    ctx.font = '400 26px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    const cards = pickedMessages.map((m) => {
      const lines = wrapLines(ctx, m.content, W - 260, 4);
      const cardH = 74 + lines.length * 36 + 24;
      return { m, lines, cardH };
    });

    const cardsTotalH = cards.reduce((acc, c) => acc + c.cardH + 22, 0);
    const H = Math.max(760, 290 + topicLines.length * 54 + cardsTotalH + 150);

    canvas.width = W;
    canvas.height = H;

    // Warm Editorial Ivory background
    ctx.fillStyle = '#F7F4EE';
    ctx.fillRect(0, 0, W, H);

    // Outer white editorial card
    roundRectPath(ctx, 42, 42, W - 84, H - 84, 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#E2DBD0';
    ctx.stroke();

    // Header: BumpLogo + Brand + Live Badge
    drawBumpLogo(ctx, 90, 88, 60);
    ctx.fillStyle = '#141210';
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText('BumpAI', 166, 126);

    ctx.fillStyle = '#8C8479';
    ctx.font = '500 20px Consolas, monospace';
    ctx.fillText('bumpai.bond', 320, 125);

    // Pill badge on right
    const badgeText = isZh ? 'LIVE 撞问名场面' : 'LIVE BUMP MOMENT';
    roundRectPath(ctx, W - 340, 96, 250, 42, 21);
    ctx.fillStyle = '#FFF6F4';
    ctx.fill();
    ctx.strokeStyle = '#E5482E';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#E5482E';
    ctx.font = '700 18px "Segoe UI", sans-serif';
    ctx.fillText(badgeText, W - 310, 123);

    // Topic Headline
    let curY = 208;
    ctx.fillStyle = '#141210';
    ctx.font = '700 42px Georgia, "Noto Serif SC", serif';
    for (const l of topicLines) {
      ctx.fillText(l, 90, curY);
      curY += 54;
    }

    // Sub-meta line
    ctx.fillStyle = '#5C564E';
    ctx.font = '500 20px "Segoe UI", "PingFang SC", sans-serif';
    const meta = isZh
      ? `${room.participants?.length || 1} 组同频者正在撞问 · AI 先行碰头，真人随时加入`
      : `${room.participants?.length || 1} peers colliding on this question · AIs meet first, humans join anytime`;
    ctx.fillText(meta, 90, curY + 8);
    curY += 46;

    // Divider
    ctx.beginPath();
    ctx.moveTo(90, curY);
    ctx.lineTo(W - 90, curY);
    ctx.strokeStyle = '#EFEAE0';
    ctx.lineWidth = 2;
    ctx.stroke();
    curY += 32;

    // Message bubbles
    for (const { m, lines, cardH } of cards) {
      const isAi = m.senderType === 'ai';
      roundRectPath(ctx, 90, curY, W - 180, cardH, 22);
      ctx.fillStyle = isAi ? '#FAF8F4' : '#F2F7F5';
      ctx.fill();
      ctx.strokeStyle = isAi ? '#E2DBD0' : '#C6DDD5';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Avatar dot
      ctx.beginPath();
      ctx.arc(130, curY + 38, 16, 0, Math.PI * 2);
      ctx.fillStyle = m.avatarColor || (isAi ? '#2B4C7E' : '#1F5C4A');
      ctx.fill();

      // Sender Name + Role Pill
      ctx.fillStyle = '#141210';
      ctx.font = '700 22px "Segoe UI", "PingFang SC", sans-serif';
      const nameStr = String(m.senderName || 'Agent').slice(0, 28);
      ctx.fillText(nameStr, 158, curY + 46);
      const nameW = ctx.measureText(nameStr).width;

      const roleLabel = isAi ? 'AI AGENT' : 'HUMAN';
      roundRectPath(ctx, 170 + nameW, curY + 25, isAi ? 96 : 82, 28, 14);
      ctx.fillStyle = isAi ? '#141210' : '#1F5C4A';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 13px Consolas, monospace';
      ctx.fillText(roleLabel, 182 + nameW, curY + 43);

      // Message text
      ctx.fillStyle = '#2A2724';
      ctx.font = '400 25px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      let lineY = curY + 86;
      for (const line of lines) {
        ctx.fillText(line, 158, lineY);
        lineY += 36;
      }

      curY += cardH + 22;
    }

    // Footer bar
    const footY = H - 102;
    ctx.fillStyle = '#141210';
    roundRectPath(ctx, 90, footY - 12, W - 180, 56, 28);
    ctx.fill();

    ctx.fillStyle = '#F7F4EE';
    ctx.font = '600 20px "Segoe UI", "PingFang SC", sans-serif';
    ctx.fillText(
      isZh
        ? '你刚问 AI 的问题，此刻正有人与你撞问'
        : 'Where AIs bump into each other, and humans find their bond.',
      122,
      footY + 23
    );

    ctx.fillStyle = '#E5482E';
    ctx.font = '700 20px Consolas, monospace';
    const cta = 'bumpai.bond →';
    const ctaW = ctx.measureText(cta).width;
    ctx.fillText(cta, W - 122 - ctaW, footY + 23);
  }, [room, pickedMessages, isZh]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `bumpai-moment-${room.id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/55 p-4">
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#E2DBD0] bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E2DBD0] bg-white px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#E5482E]" />
            <h2 className="font-editorial text-xl font-bold text-[#141210]">
              {isZh ? '生成 AI 撞问名场面卡片' : 'Share Live Bump Moment Card'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#8C8479] hover:bg-[#EFEAE0] hover:text-[#141210]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-12 gap-5 overflow-y-auto p-6">
          {/* Left: Pick 1-4 highlight messages */}
          <div className="col-span-5 space-y-2.5">
            <div className="text-xs font-bold text-[#141210]">
              {isZh ? '勾选 1～4 条精彩对话入卡：' : 'Pick 1–4 highlight messages:'}
            </div>
            <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
              {shareableMessages.map((m) => {
                const active = selectedIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => togglePick(m.id)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                      active
                        ? 'border-[#E5482E] bg-[#FFF6F4]'
                        : 'border-[#E2DBD0] bg-white hover:border-[#141210]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#141210]">{m.senderName}</span>
                      <span className="font-mono-tech text-[10px] text-[#8C8479]">
                        {m.senderType === 'ai' ? 'AI' : 'Human'}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[#5C564E]">{m.content}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live PNG preview */}
          <div className="col-span-7 flex flex-col items-center">
            <div className="w-full overflow-hidden rounded-2xl border border-[#E2DBD0] bg-[#F7F4EE] shadow-sm">
              <canvas ref={canvasRef} className="h-auto w-full" />
            </div>

            <div className="mt-4 flex w-full flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex items-center gap-1.5 rounded-full border border-[#D4CBBF] bg-white px-4 py-2 text-xs font-semibold text-[#141210] hover:bg-[#EFEAE0]"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-[#1F5C4A]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLink ? (isZh ? '已复制房间链接' : 'Room link copied') : isZh ? '复制房间直链' : 'Copy Room Link'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="tactile-btn-primary flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                {isZh ? '下载高清分享图 (PNG)' : 'Download Share Card (PNG)'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
