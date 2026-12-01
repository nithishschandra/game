(function (root) {
  const EMOTE_ICONS = {
    wave: '👋',
    heart: '❤️',
    laugh: '😂',
    ramen: '🍜',
    tea: '🍵',
    sakura: '🌸',
    music: '🎵',
    sparkle: '✨'
  };

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawCharacter(ctx, c, timeSec, isSelf, isSelected) {
    const isSitting = Boolean(c.sittingOn);
    const isMoving = Boolean(c.moving) && !isSitting;
    const stride = isMoving ? Math.sin(timeSec * 14) : 0;
    const bob = isMoving ? Math.abs(Math.cos(timeSec * 14)) * 2.5 : Math.sin(timeSec * 2.5 + c.x) * 0.6;
    const seatDrop = isSitting ? 4 : 0;

    ctx.save();
    ctx.translate(c.x, c.y);

    // Selection or self ring
    if (isSelected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 12, 18, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (isSelf) {
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 12, 16, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -bob + seatDrop);

    // Legs / feet
    ctx.fillStyle = c.outfit === 'yukata' || c.outfit === 'shrine' ? '#f8fafc' : '#1e293b';
    if (!isSitting) {
      ctx.fillRect(-6, 4 + stride * 2.5, 5, 8);
      ctx.fillRect(1, 4 - stride * 2.5, 5, 8);
    } else {
      ctx.fillRect(-7, 5, 5, 5);
      ctx.fillRect(2, 5, 5, 5);
    }

    // Torso / outfit
    const outfitPrimary = {
      hoodie: c.accentColor || '#f472b6',
      seifuku: '#1e3a8a',
      yukata: c.accentColor || '#fb7185',
      techwear: '#0f172a',
      cafe: '#78350f',
      shrine: '#dc2626',
      chef: '#f8fafc'
    }[c.outfit] || c.accentColor || '#f472b6';

    ctx.fillStyle = outfitPrimary;
    drawRoundedRect(ctx, -10, -12, 20, 18, 6);
    ctx.fill();

    // Outfit trim detail
    if (c.outfit === 'seifuku') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-7, -11, 14, 4);
      ctx.fillStyle = c.accentColor || '#ef4444';
      ctx.fillRect(-2, -8, 4, 6);
    } else if (c.outfit === 'yukata') {
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -10);
      ctx.lineTo(8, 2);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-10, -1, 20, 4);
    } else if (c.outfit === 'techwear') {
      ctx.fillStyle = c.accentColor || '#38bdf8';
      ctx.fillRect(-9, -6, 18, 3);
    } else if (c.outfit === 'cafe') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-7, -6, 14, 11);
    } else if (c.outfit === 'shrine') {
      ctx.fillStyle = '#f8fafc';
      drawRoundedRect(ctx, -9, -12, 18, 9, 4);
      ctx.fill();
    } else if (c.outfit === 'chef') {
      ctx.fillStyle = c.accentColor || '#fb7185';
      ctx.fillRect(-7, -5, 14, 10);
    }

    // Held vending machine drink badge
    if (c.itemBadge) {
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.itemBadge, 14, -4);
    }

    // Head
    ctx.fillStyle = '#fde2c8';
    ctx.beginPath();
    ctx.arc(0, -21, 11.5, 0, Math.PI * 2);
    ctx.fill();

    // Eyes based on facing direction
    if (c.dir !== 'up') {
      const eyeOffsetX = c.dir === 'left' ? -3.5 : c.dir === 'right' ? 3.5 : 0;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-4 + eyeOffsetX, -20, 1.7, 0, Math.PI * 2);
      ctx.arc(4 + eyeOffsetX, -20, 1.7, 0, Math.PI * 2);
      ctx.fill();

      // Subtle blush
      ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-6 + eyeOffsetX, -17, 2.3, 1.2, 0, 0, Math.PI * 2);
      ctx.ellipse(6 + eyeOffsetX, -17, 2.3, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hair
    ctx.fillStyle = c.hairColor || '#1e293b';
    if (c.hairStyle === 'long') {
      drawRoundedRect(ctx, -12.5, -33, 25, 22, 10);
      ctx.fill();
      if (c.dir !== 'up') {
        ctx.fillStyle = '#fde2c8';
        ctx.beginPath();
        ctx.arc(0, -20, 9.5, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        const ex = c.dir === 'left' ? -3 : c.dir === 'right' ? 3 : 0;
        ctx.beginPath();
        ctx.arc(-3.5 + ex, -19.5, 1.6, 0, Math.PI * 2);
        ctx.arc(3.5 + ex, -19.5, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (c.hairStyle === 'bob') {
      ctx.beginPath();
      ctx.arc(0, -24, 12.5, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      ctx.fillRect(-12, -25, 4, 11);
      ctx.fillRect(8, -25, 4, 11);
    } else if (c.hairStyle === 'spiky') {
      ctx.beginPath();
      ctx.arc(0, -24, 12, Math.PI, Math.PI * 2);
      ctx.lineTo(13, -29);
      ctx.lineTo(7, -34);
      ctx.lineTo(2, -31);
      ctx.lineTo(-2, -37);
      ctx.lineTo(-8, -32);
      ctx.lineTo(-14, -30);
      ctx.closePath();
      ctx.fill();
    } else if (c.hairStyle === 'ponytail') {
      ctx.beginPath();
      ctx.arc(0, -24, 12, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(c.dir === 'right' ? -11 : 11, -24, 5, 9, c.dir === 'right' ? 0.3 : -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // short
      ctx.beginPath();
      ctx.arc(0, -24, 12, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();
    }

    // Accessories
    if (c.accessory === 'headphones') {
      ctx.strokeStyle = c.accentColor || '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -22, 13, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-14, -25, 4, 8);
      ctx.fillRect(10, -25, 4, 8);
    } else if (c.accessory === 'glasses' && c.dir !== 'up') {
      const ex = c.dir === 'left' ? -3 : c.dir === 'right' ? 3 : 0;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-7.5 + ex, -22.5, 6, 4.5);
      ctx.strokeRect(1.5 + ex, -22.5, 6, 4.5);
      ctx.beginPath();
      ctx.moveTo(-1.5 + ex, -20.5);
      ctx.lineTo(1.5 + ex, -20.5);
      ctx.stroke();
    } else if (c.accessory === 'catears') {
      ctx.fillStyle = c.hairColor || '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-10, -29);
      ctx.lineTo(-12, -40);
      ctx.lineTo(-3, -33);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(10, -29);
      ctx.lineTo(12, -40);
      ctx.lineTo(3, -33);
      ctx.fill();
    } else if (c.accessory === 'kitsune') {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(8, -32, 6, 5, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(6, -33, 4, 1.5);
    } else if (c.accessory === 'headband') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-11.5, -28, 23, 3.5);
    } else if (c.accessory === 'ribbon') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -34, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nameplate below feet
    const displayName = c.isNpc ? `${c.name} [NPC]` : c.name;
    ctx.font = '600 11px "Segoe UI", sans-serif';
    const nameW = ctx.measureText(displayName).width + 12;
    ctx.fillStyle = isSelf ? 'rgba(244, 114, 182, 0.9)' : c.isNpc ? 'rgba(245, 158, 11, 0.85)' : 'rgba(15, 23, 42, 0.78)';
    drawRoundedRect(ctx, -nameW / 2, 18 - seatDrop + bob, nameW, 18, 9);
    ctx.fill();
    ctx.fillStyle = isSelf ? '#0f172a' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayName, 0, 27 - seatDrop + bob);

    // Optional status sub-badge
    if (c.status) {
      ctx.font = '500 9.5px "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.95)';
      ctx.fillText(c.status, 0, 42 - seatDrop + bob);
    }

    ctx.restore();
  }

  function drawSpeechAndEmotes(ctx, c, bubbles, activeEmote, nowMs) {
    let baseY = c.y - 48;

    // Typing indicator bubble
    if (c.typing) {
      ctx.save();
      ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
      drawRoundedRect(ctx, c.x - 20, baseY - 24, 40, 22, 11);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const pulse = Math.sin(nowMs / 160 - i * 0.9) * 2;
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(c.x - 8 + i * 8, baseY - 13 + pulse, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      baseY -= 28;
    }

    // Active floating emote
    if (activeEmote && nowMs - activeEmote.startedAt < 2400) {
      const t = (nowMs - activeEmote.startedAt) / 2400;
      const lift = t * 26;
      const alpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(EMOTE_ICONS[activeEmote.emote] || '✨', c.x, baseY - 8 - lift);
      ctx.restore();
    }

    // Stacked floating speech bubbles
    if (!bubbles || bubbles.length === 0) return;

    ctx.save();
    ctx.font = '500 12px "Segoe UI", "Yu Gothic", sans-serif';
    let offsetY = baseY;

    for (let idx = bubbles.length - 1; idx >= 0; idx--) {
      const b = bubbles[idx];
      const age = nowMs - b.createdAt;
      if (age > 7500) continue;
      const alpha = age > 6200 ? Math.max(0, 1 - (age - 6200) / 1300) : 1;

      const lines = wrapText(ctx, b.text, 175);
      const lineH = 16;
      const boxW = Math.min(200, Math.max(54, ...lines.map((l) => ctx.measureText(l).width)) + 20);
      const boxH = lines.length * lineH + 12;

      ctx.globalAlpha = alpha;
      const bx = c.x - boxW / 2;
      const by = offsetY - boxH;

      ctx.fillStyle = b.isWhisper ? 'rgba(109, 40, 217, 0.94)' : 'rgba(255, 255, 255, 0.96)';
      drawRoundedRect(ctx, bx, by, boxW, boxH, 10);
      ctx.fill();

      ctx.strokeStyle = b.isWhisper ? '#c4b5fd' : 'rgba(15, 23, 42, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Little speech tail on bottom-most bubble
      if (idx === bubbles.length - 1) {
        ctx.fillStyle = b.isWhisper ? 'rgba(109, 40, 217, 0.94)' : 'rgba(255, 255, 255, 0.96)';
        ctx.beginPath();
        ctx.moveTo(c.x - 5, offsetY);
        ctx.lineTo(c.x + 5, offsetY);
        ctx.lineTo(c.x, offsetY + 6);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = b.isWhisper ? '#f5f3ff' : '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let li = 0; li < lines.length; li++) {
        ctx.fillText(lines[li], c.x, by + 8 + li * lineH + lineH / 2 - 2);
      }

      offsetY = by - 6;
    }
    ctx.restore();
  }

  function wrapText(ctx, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let current = '';

    for (const word of words) {
      const test = current ? current + ' ' + word : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width > maxWidth) {
          // Break very long token cleanly
          let slice = '';
          for (const ch of word) {
            if (ctx.measureText(slice + ch).width > maxWidth) {
              lines.push(slice);
              slice = ch;
            } else {
              slice += ch;
            }
          }
          current = slice;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 4);
  }

  root.CharacterRenderer = {
    drawCharacter,
    drawSpeechAndEmotes,
    EMOTE_ICONS
  };
})(window);
