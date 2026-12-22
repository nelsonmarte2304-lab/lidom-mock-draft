import { TOTAL_ROUNDS, getTeamCounts } from '../../../shared/rules';
import { LIDOM_TEAMS, RoomState } from '../../../shared/types';
import { TEAM_LOGO_SRC } from '../components/TeamLogo';

export function formatDraftForWhatsApp(
  state: RoomState,
  view: 'rounds' | 'teams' = 'rounds',
): string {
  const lines: string[] = [];
  lines.push('⚾ *MOCK DRAFT DE REINGRESO LIDOM 2026-2027*');
  lines.push(`Sala: \`${state.code}\` · 6 Rondas (24 Selecciones)`);
  lines.push('');

  if (view === 'rounds') {
    for (let round = 1; round <= TOTAL_ROUNDS; round++) {
      lines.push(`*Ronda ${round}*`);
      const roundPicks = state.picks
        .filter((p) => p.round === round)
        .sort((a, b) => a.pickInRound - b.pickInRound);

      for (const pick of roundPicks) {
        const team = LIDOM_TEAMS[pick.teamId];
        if (pick.passed || !pick.player) {
          lines.push(`#${pick.overallPick} ${team.id} — _Turno pasado_`);
        } else {
          const tag = pick.player.estatus === 'Importado' ? 'IMP' : 'NAT';
          lines.push(
            `#${pick.overallPick} ${team.id} — ${pick.player.nombre} (${pick.player.posicion}, ${tag} · ${pick.player.equipo_origen})`,
          );
        }
      }
      lines.push('');
    }
  } else {
    for (const slot of state.teams) {
      const team = LIDOM_TEAMS[slot.teamId];
      const counts = getTeamCounts(state.picks, slot.teamId);
      lines.push(
        `*${slot.seed}° ${team.name} (${team.id})* · NAT: ${counts.natives} | IMP: ${counts.imports}/3`,
      );
      const teamPicks = state.picks
        .filter((p) => p.teamId === slot.teamId)
        .sort((a, b) => a.round - b.round);

      for (const pick of teamPicks) {
        if (pick.passed || !pick.player) {
          lines.push(`  R${pick.round} (#${pick.overallPick}): _Turno pasado_`);
        } else {
          const tag = pick.player.estatus === 'Importado' ? 'IMP' : 'NAT';
          lines.push(
            `  R${pick.round} (#${pick.overallPick}): ${pick.player.nombre} (${pick.player.posicion}, ${tag})`,
          );
        }
      }
      lines.push('');
    }
  }

  lines.push('*Resumen Nativos / Importados:*');
  for (const slot of state.teams) {
    const counts = getTeamCounts(state.picks, slot.teamId);
    lines.push(
      `• ${LIDOM_TEAMS[slot.teamId].id}: ${counts.natives} NAT / ${counts.imports} IMP`,
    );
  }

  return lines.join('\n');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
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

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 2 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function generateDraftImageBlob(state: RoomState): Promise<Blob> {
  const [lidomLogo, ...teamLogos] = await Promise.all([
    loadImage('/logos/LIDOM.jpg'),
    ...state.teams.map((slot) => loadImage(TEAM_LOGO_SRC[slot.teamId])),
  ]);
  const width = 1600;
  const height = 1140;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo.');
  }

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  ctx.fillText('MOCK DRAFT DE REINGRESO LIDOM · 2026-2027', 48, 66);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Sala ${state.code} · Tablero Oficial de 6 Rondas (24 Selecciones)`,
    48,
    100,
  );

  if (lidomLogo && lidomLogo.naturalWidth > 0 && lidomLogo.naturalHeight > 0) {
    const logoH = 68;
    const logoW = Math.round((lidomLogo.naturalWidth / lidomLogo.naturalHeight) * logoH);
    ctx.drawImage(lidomLogo, width - 48 - logoW, 34, logoW, logoH);
  }

  // Grid geometry: 4 team columns x 6 round rows
  const leftMargin = 140;
  const rightMargin = 48;
  const topHeaderY = 136;
  const headerH = 64;
  const colGap = 16;
  const colW = (width - leftMargin - rightMargin - colGap * 3) / 4;
  const rowGap = 14;
  const rowH = 122;
  const gridStartY = topHeaderY + headerH + 16;

  // Team column headers
  state.teams.forEach((slot, colIdx) => {
    const team = LIDOM_TEAMS[slot.teamId];
    const x = leftMargin + colIdx * (colW + colGap);
    drawRoundedRect(ctx, x, topHeaderY, colW, headerH, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = team.color;
    ctx.stroke();

    const logoImg = teamLogos[colIdx];
    if (logoImg) {
      if (slot.teamId === 'AC') {
        const aspect =
          logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0
            ? logoImg.naturalWidth / logoImg.naturalHeight
            : 1;
        const drawH = 44;
        const drawW = Math.min(44, Math.round(drawH * aspect));
        const drawX = x + 12 + Math.round((44 - drawW) / 2);
        ctx.drawImage(logoImg, drawX, topHeaderY + 10, drawW, drawH);
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x + 34, topHeaderY + 32, 22, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(logoImg, x + 12, topHeaderY + 10, 44, 44);
        ctx.restore();
      }
    } else {
      drawRoundedRect(ctx, x + 12, topHeaderY + 14, 6, 36, 3);
      ctx.fillStyle = team.color;
      ctx.fill();
    }

    const textOffsetX = logoImg ? x + 66 : x + 28;
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 19px Inter, system-ui, sans-serif';
    ctx.fillText(truncateText(ctx, `${slot.seed}° ${team.name}`, colW - (textOffsetX - x) - 10), textOffsetX, topHeaderY + 32);

    const counts = getTeamCounts(state.picks, slot.teamId);
    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillText(`NAT: ${counts.natives}/3+  ·  IMP: ${counts.imports}/3`, textOffsetX, topHeaderY + 52);
  });

  // Rows
  for (let round = 1; round <= TOTAL_ROUNDS; round++) {
    const y = gridStartY + (round - 1) * (rowH + rowGap);

    // Round label
    ctx.fillStyle = '#475569';
    ctx.font = '700 18px Inter, system-ui, sans-serif';
    ctx.fillText(`RONDA ${round}`, 48, y + rowH / 2 + 6);

    state.teams.forEach((slot, colIdx) => {
      const x = leftMargin + colIdx * (colW + colGap);
      const pick = state.picks.find(
        (p) => p.round === round && p.teamId === slot.teamId,
      );

      drawRoundedRect(ctx, x, y, colW, rowH, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      if (!pick) return;

      // Pick number pill
      ctx.fillStyle = '#F1F5F9';
      drawRoundedRect(ctx, x + 12, y + 12, 54, 24, 6);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(`#${pick.overallPick}`, x + 21, y + 29);

      if (pick.passed || !pick.player) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 17px Inter, system-ui, sans-serif';
        ctx.fillText('Turno pasado', x + 14, y + 72);
      } else {
        const isImp = pick.player.estatus === 'Importado';
        drawRoundedRect(ctx, x + colW - 64, y + 12, 50, 24, 6);
        ctx.fillStyle = isImp ? '#FEF3C7' : '#DCFCE7';
        ctx.fill();
        ctx.fillStyle = isImp ? '#B45309' : '#15803D';
        ctx.font = '700 12px Inter, system-ui, sans-serif';
        ctx.fillText(isImp ? 'IMP' : 'NAT', x + colW - 51, y + 28);

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 19px Inter, system-ui, sans-serif';
        const name = truncateText(ctx, pick.player.nombre, colW - 28);
        ctx.fillText(name, x + 14, y + 68);

        ctx.fillStyle = '#64748B';
        ctx.font = '500 14px Inter, system-ui, sans-serif';
        const sub = truncateText(
          ctx,
          `${pick.player.posicion} · ${pick.player.equipo_origen}`,
          colW - 28,
        );
        ctx.fillText(sub, x + 14, y + 96);
      }
    });
  }

  // Footer
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillText('Generado con Mock Draft Reingreso LIDOM 2026-2027', 48, height - 26);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Error generando la imagen PNG.'));
    }, 'image/png');
  });
}

export async function downloadDraftImage(state: RoomState): Promise<void> {
  const blob = await generateDraftImageBlob(state);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `LIDOM-Mock-Draft-${state.code}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function shareDraftImage(state: RoomState): Promise<'shared' | 'downloaded'> {
  const blob = await generateDraftImageBlob(state);
  const file = new File([blob], `LIDOM-Mock-Draft-${state.code}.png`, {
    type: 'image/png',
  });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: 'Mock Draft Reingreso LIDOM 2026-2027',
      text: `Resultados del Mock Draft LIDOM (Sala ${state.code})`,
      files: [file],
    });
    return 'shared';
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `LIDOM-Mock-Draft-${state.code}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return 'downloaded';
}
