// High-resolution Canvas PNG Receipt & Customer Statement Generators for NC Khata

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth) {
  const rawWords = String(text || '—').split(/\s+/);
  const words = [];
  for (const w of rawWords) {
    if (ctx.measureText(w).width <= maxWidth) {
      words.push(w);
    } else {
      let chunk = '';
      for (const ch of w) {
        if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
          words.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) words.push(chunk);
    }
  }
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

/**
 * Generates a crisp printable PNG receipt card for a cashbox voucher.
 */
export function renderVoucherPngDataUrl({
  shopName,
  shopAddress,
  shopPhone,
  voucher,
  typeLabel,
  categoryLabel,
  pmLabel,
  dateStr,
  note,
  amountStr,
  isIncome,
  isBn
}) {
  const W = 720;
  const H = 860;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Outer matte frame
  ctx.fillStyle = '#EEF2F6';
  ctx.fillRect(0, 0, W, H);

  // Paper receipt card
  const cx = 42;
  const cy = 42;
  const cw = W - 84;
  const ch = H - 84;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.09)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, cx, cy, cw, ch, 26);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  roundRect(ctx, cx, cy, cw, ch, 26);
  ctx.stroke();

  // Top emerald accent strip clipped inside top edge
  ctx.fillStyle = '#059669';
  roundRect(ctx, cx + 28, cy + 28, cw - 56, 8, 4);
  ctx.fill();

  const lx = cx + 40;
  const rx = cx + cw - 40;

  // Measure voucher badge first so shopName won't collide with it
  const vText = `#${voucher || 'VCH-100'}`;
  ctx.font = '600 18px ui-monospace, Consolas, sans-serif';
  const vW = Math.max(96, ctx.measureText(vText).width + 28);
  const maxShopW = Math.max(120, rx - vW - lx - 16);

  // Shop header
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 32px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(String(shopName || 'NC Khata').slice(0, 32), lx, cy + 88, maxShopW);

  const subInfo = [shopAddress, shopPhone].filter(Boolean).join(' · ');
  ctx.fillStyle = '#64748B';
  ctx.font = '500 20px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(subInfo || (isBn ? 'ডিজিটাল ক্যাশ রিসিট' : 'Digital Cash Receipt'), lx, cy + 122, cw - 80);

  // Voucher badge on right
  ctx.font = '600 18px ui-monospace, Consolas, sans-serif';
  ctx.fillStyle = '#F1F5F9';
  roundRect(ctx, rx - vW, cy + 62, vW, 36, 18);
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.fillText(vText, rx - vW / 2, cy + 86);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(lx, cy + 150);
  ctx.lineTo(rx, cy + 150);
  ctx.stroke();

  // Line items
  const rows = [
    [isBn ? 'ধরন' : 'Type', typeLabel],
    [isBn ? 'খাত' : 'Category', categoryLabel],
    [isBn ? 'মাধ্যম' : 'Method', pmLabel],
    [isBn ? 'তারিখ ও সময়' : 'Date & Time', dateStr]
  ];

  let y = cy + 206;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = '500 22px "Hind Siliguri", "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(k, lx, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 22px "Hind Siliguri", "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(v || '—').slice(0, 34), rx, y);
    y += 58;
  }

  // Note block
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '500 22px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(isBn ? 'বিবরণ / নোট' : 'Note', lx, y);
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 22px "Hind Siliguri", "Inter", sans-serif';
  const noteLines = wrapText(ctx, note || '—', cw - 200);
  noteLines.forEach((line, idx) => {
    ctx.textAlign = 'right';
    ctx.fillText(line, rx, y + idx * 30);
  });
  ctx.textAlign = 'left';

  // Dashed tear line
  const tearY = cy + ch - 210;
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lx, tearY);
  ctx.lineTo(rx, tearY);
  ctx.stroke();
  ctx.restore();

  // Total Hero Box
  const boxY = tearY + 26;
  ctx.fillStyle = isIncome ? '#ECFDF5' : '#FEF2F2';
  roundRect(ctx, lx, boxY, cw - 80, 108, 18);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.font = '600 22px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(isBn ? 'মোট পরিমাণ' : 'Total Amount', lx + 26, boxY + 64);

  ctx.fillStyle = isIncome ? '#059669' : '#DC2626';
  ctx.font = '700 38px "Hind Siliguri", "Inter", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(amountStr || '৳0'), rx - 26, boxY + 67);

  // Footer watermark
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(isBn ? 'NC Khata ডিজিটাল রিসিট' : 'NC Khata Digital Ledger Receipt', W / 2, cy + ch - 30);

  return canvas.toDataURL('image/png');
}

/**
 * Generates a printable PNG ledger statement summary for a customer/person.
 */
export function renderCustomerStatementPngDataUrl({
  shopName,
  customerName,
  customerContact,
  balanceStr,
  balanceLabel,
  isPositive,
  entries = [],
  isBn
}) {
  const W = 720;
  const H = 920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#EEF2F6';
  ctx.fillRect(0, 0, W, H);

  const cx = 36;
  const cy = 36;
  const cw = W - 72;
  const ch = H - 72;

  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, cx, cy, cw, ch, 26);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  roundRect(ctx, cx, cy, cw, ch, 26);
  ctx.stroke();

  const lx = cx + 36;
  const rx = cx + cw - 36;

  // Header
  ctx.fillStyle = '#059669';
  ctx.font = '700 20px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(String(shopName || 'NC Khata').slice(0, 36), lx, cy + 56, cw - 72);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 32px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(String(customerName || '').slice(0, 28), lx, cy + 100, cw - 72);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 20px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(String(customerContact || '—'), lx, cy + 132, cw - 72);

  // Closing Balance Hero Box
  ctx.fillStyle = isPositive ? '#ECFDF5' : '#FEF2F2';
  roundRect(ctx, lx, cy + 158, cw - 72, 92, 18);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.font = '600 22px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(String(balanceLabel || ''), lx + 24, cy + 214, cw - 240);

  ctx.fillStyle = isPositive ? '#059669' : '#DC2626';
  ctx.font = '700 36px "Hind Siliguri", "Inter", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(balanceStr || '৳0'), rx - 24, cy + 218, 220);
  ctx.textAlign = 'left';

  // Table header
  let y = cy + 294;
  ctx.fillStyle = '#64748B';
  ctx.font = '600 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(isBn ? 'সাম্প্রতিক লেনদেন' : 'Recent Entries', lx, y);
  ctx.textAlign = 'right';
  ctx.fillText(isBn ? 'পরিমাণ / জের' : 'Amount / Bal', rx, y);
  ctx.textAlign = 'left';

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(lx, y + 14);
  ctx.lineTo(rx, y + 14);
  ctx.stroke();

  y += 46;
  const shown = entries.slice(0, 7);
  if (shown.length === 0) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 22px "Hind Siliguri", "Inter", sans-serif';
    ctx.fillText(isBn ? 'কোনো লেনদেন নেই' : 'No entries recorded', lx, y + 20);
  } else {
    for (const row of shown) {
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 20px "Hind Siliguri", "Inter", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(row.title || '').slice(0, 26), lx, y, cw - 230);

      const subWithNote = [row.sub, row.note].filter(Boolean).join(' · ');
      ctx.fillStyle = '#64748B';
      ctx.font = '500 16px "Hind Siliguri", "Inter", sans-serif';
      ctx.fillText(subWithNote.slice(0, 46), lx, y + 23, cw - 230);

      ctx.fillStyle = row.isGiven ? '#DC2626' : '#059669';
      ctx.font = '700 21px "Hind Siliguri", "Inter", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(row.amountStr || ''), rx, y, 200);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 16px "Hind Siliguri", "Inter", sans-serif';
      ctx.fillText(String(row.balStr || ''), rx, y + 23, 200);

      ctx.textAlign = 'left';
      y += 63;
    }
    if (entries.length > shown.length) {
      const extra = entries.length - shown.length;
      ctx.fillStyle = '#64748B';
      ctx.font = '600 17px "Hind Siliguri", "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isBn ? `+ আরও ${extra}টি লেনদেন অ্যাপে দেখুন` : `+ ${extra} more entries`,
        W / 2,
        Math.min(y + 12, cy + ch - 52)
      );
    }
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 18px "Hind Siliguri", "Inter", sans-serif';
  ctx.fillText(isBn ? 'NC Khata ডিজিটাল বিবরণী' : 'NC Khata Digital Ledger Statement', W / 2, cy + ch - 28);

  return canvas.toDataURL('image/png');
}
